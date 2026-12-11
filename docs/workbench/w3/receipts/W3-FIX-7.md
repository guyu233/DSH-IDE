# W3-FIX-7 回执

- 任务书：`docs/workbench/w3/tasks/W3-FIX-7.md`
- 工作目录：`D:\DSH-IDE`
- 结论：**通过**
- `git commit`：**未执行**
- 禁止范围：未改 `dsh/client/**`；未提交任何变更

## 1. 改动文件清单

### 新增

- `dsh-ide-plugin/scripts/probe-import-timing.test.mjs`

### 修改

- `dsh-ide-plugin/shared/host-package.mjs`
- `dsh-ide-plugin/README.md`

未改 `dsh-ide-plugin/scripts/probe-config-cold-start.test.mjs`（任务书第 2/4 节为不强制或无需改）；未改 `docs/workbench/w3/01-verification-checklist.md`（任务书指定由主智能体在回执后改判）。

## 2. `git diff --stat`

本次任务相关、工作树可见的未暂存差异：

```text
 dsh-ide-plugin/README.md               | 20 +++++++++++---------
 dsh-ide-plugin/shared/host-package.mjs | 34 +++++++++++++++++-
 2 files changed, 44 insertions(+), 10 deletions(-)
```

新增文件（未跟踪文件，用 `git diff --no-index --stat -- /dev/null <file>` 记录；该命令 exit 1 是正常的“有差异”信号）：

```text
 .../scripts/probe-import-timing.test.mjs | 24 ++++++++++++++++++++++
 1 file changed, 24 insertions(+)
```

说明：仓库存在大量与本任务无关的既有 staged/unstaged 改动；这里只列 W3-FIX-7 相关文件。

## 3. 4 条验收命令：exit + 最后一行

按顺序重跑并统一采集 stdout/stderr 的最后一个非空行：

| # | 命令 | exit | 最后一行 |
|---:|---|---:|---|
| 1 | `node dsh-ide-plugin/scripts/probe-import-timing.test.mjs` | 0 | `OK import timing: index.js cold import 23.1 ms (ceiling 2000 ms)` |
| 2 | `node dsh-ide-plugin/scripts/probe-config-cold-start.test.mjs` | 0 | `OK cold-profile config import: Desktop package fallback resolves schemastery before apply` |
| 3 | `pnpm run dsh:probe-plugin` | 0 | `80 offline probes passed` |
| 4 | `pnpm run dsh:quality` | 0 | `DSH quality gate passed` |

实测毫秒数：

- 单独执行 `probe-import-timing`：23.1 ms（上限 2000 ms，未调整）
- 首次开发验证：23.3 ms
- `pnpm run dsh:probe-plugin` 内的 `probe-import-timing`：21.7 ms
- `pnpm run dsh:quality` 内的 `probe-import-timing`：26.0 ms

四次均远低于 2000 ms，因此按任务书无需把上限调到 2× 实测值。

## 4. 探针数

基线为 FIX-6 后 79；本批新增 `probe-import-timing.test.mjs` 1 条，期望 80。`pnpm run dsh:probe-plugin` 与 `pnpm run dsh:quality` 均输出 `80 offline probes passed`，与期望一致。

## 5. 实现要点

- `installRoots()` 在 `LOCALAPPDATA` 之后追加 `DSH_PROFILE_DIR` 与 `DSH_HOME/profiles/desktop`（`DSH_HOME` 未设置时用 `USERPROFILE/.dsh`），保持“裸 import → Desktop 安装 → profile”顺序。
- `hostPackageDirs()` 对 profile root 使用直接 `<root>/node_modules/<pkg>` 布局；Desktop root 仍使用原有 `resources/app.asar[/unpacked]/dsh/node_modules` 相对路径，因此 Host 内优先级不变。
- `importHostPackage()` 仅对两类解析失败启用 fallback：裸包名未解析，以及解析结果指向 `app.asar` / `app.asar.unpacked` 而普通 Node 无法读取。可读包内部的真实 transitive 依赖缺失仍原样抛出。
- 新增 `probe-import-timing.test.mjs` 通过普通 Node 真正 `import('../index.js')`，并断言导出面与冷导入耗时。
- README 的 `shared/host-package.mjs` 段落补充了任务书指定的解析顺序说明。

## 6. 偏差与说明

1. **profile 目录布局**：任务书给出的 `installRoots()` 片段只 `push(profileDir)`，但 `hostPackageDirs()` 原本会给每个 root 追加 Desktop 专用的 `resources/app.asar[/unpacked]/dsh/node_modules` 路径；真实 profile 包位于 `<profile>/node_modules/@deepseek-ai/schemastery`。本回执在保持追加顺序的前提下，增加 `isProfileRoot()` 分支生成直接 `node_modules` 候选；否则新增探针无法完成 import。
2. **asar shim 解析失败**：本工作树 `dsh-ide-plugin/node_modules/@deepseek-ai/schemastery/index.js` 是指向 asar 内真实文件的 ESM shim。普通 Node 的失败是 `ERR_MODULE_NOT_FOUND`，但消息中只含 asar 文件路径、不含裸包名，原 fallback 条件不会触发。实现增加 `isAsarResolutionError()`，只把这一类 asar 阴影解析错误视为可回退，不吞掉其它依赖缺失。
3. **Config 类型断言**：任务书样例写 `assert.equal(typeof mod.Config, 'object')`，但真实 schemastery 的 `z.object(...)` 是可调用工厂，实测 `typeof mod.Config === 'function'`。为避免探针误报，新增探针按真实导出面断言 `function`，并在代码注释中记录原因。
4. 未改 `probe-config-cold-start.test.mjs`；该探针使用合成 Desktop fixture，新增 profile 回退不影响其优先级与结果。
5. 仓库有大量与本任务无关的既有改动；本批只触碰上述 3 个任务相关文件。
