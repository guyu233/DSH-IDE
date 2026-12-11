# W3-FIX-5 回执（写操作）

- 执行日期：2026-12-11
- 工作目录：`D:\DSH-IDE`
- 任务书：`docs/workbench/w3/tasks/W3-FIX-5.md`
- 结论：**任务 A、B 全部完成；9 条验收命令全部 exit 0**。未执行 `git commit`。

## 1. 改动文件清单

### 仓库内（13 个 tracked 文件 + 1 个生成 artifact）

| 文件 | 改动摘要 |
|---|---|
| `dsh-ide-plugin/package.json` | `version` 从 `0.2.3-alpha.5` 改为 `1.0.0-dev.1`；`engines.dsh` 保持 `^0.2.3-alpha.4` |
| `dsh-ide-plugin/README.md` | 新增 `## Versioning`；配置表删除 `autoLaunch` 行；删除旧的 row legacy 说明；保留 hello wire 别名说明 |
| `dsh-ide-plugin/config.mjs` | 删除 `autoLaunch` 字段与 `Legacy...` 描述，`Config` 仅保留 `appDir` |
| `dsh-ide-plugin/index.js` | `createLaunchController` 只传 `pluginRoot/appDir`；删除 raw flag 注释 |
| `dsh-ide-plugin/launch/controller.mjs` | 删除 `autoLaunch` 参数、`migrateLegacyAutoLaunch` import/迁移块；`getStartup()` 与 `startupPolicy()` 的 `resolveStartupLaunch({ ...stored })` 不再传 `autoLaunch` |
| `dsh-ide-plugin/launch/startup-window.mjs` | 删除 `migrateLegacyAutoLaunch` 整个函数与导出；`resolveStartupLaunch` 删除 `autoLaunch` 入参、`input.autoLaunch === true` 分支及相关 JSDoc |
| `dsh-ide-plugin/peer/session.mjs` | **保留**响应体 `autoLaunch: launchIde` hello 协议别名；只删除 JSDoc 的参数别名与注释中的 raw/row flag 引用 |
| `dsh-ide-plugin/scripts/probe-config-schema.test.mjs` | 删除 autoLaunch 两条断言；改为断言配置无 `autoLaunch`、无 `z.any()/z.unknown()` |
| `dsh-ide-plugin/scripts/probe-config-exec.test.mjs` | 改为 `Config({}) → {}`、`Config({appDir:'D:/app'}) → {appDir:'D:/app'}`、`Config({appDir:123}) throws`；新增 `Config({autoLaunch:true})` 实测分支 |
| `dsh-ide-plugin/scripts/probe-startup-window.test.mjs` | 删除 legacy autoLaunch decides / migration 两段；保留 target=ide/desktop/last、lastSurface、restore、持久化用例 |
| `dsh-ide-plugin/scripts/probe-hello-startup.test.mjs` | 删除“leftover row flag must not leak”构造与源码 raw-option 断言；保留并验证 `hello.autoLaunch === launchIde` 与 startup block |
| `dsh-ide-plugin/LAYERS.md` | `validated row Config (appDir / autoLaunch)` → `(appDir)` |
| `docs/DSH-IDE-重构台账.md` | C4 改为「**已删（Wave-3）**」；R6 同步标记已删 |
| `docs/workbench/w3/04-patch-ledger.md` | C4 改为「**已删（Wave-3）**」；W3-C1/C2 同步标记已删 |
| `dsh-ide-plugin/dist/dsh-ide-1.0.0-dev.1.tgz` | `pnpm run dsh:build-plugin` 重新生成（99505 bytes；sha256 `91bb2019f6cf5633dd7d87f80091ccec680bbc42bf4b41c6e9a8251bb9a153f3`；57 files） |

生成 artifact 所在目录另有 `SHA256SUMS.txt`，为 build 脚本同批产物，未手工编辑。

### 仓库外 profile

- `C:\Users\xiaow\.dsh\profiles\desktop\cordis.patch.yml`：删除 `id: dsh-ide` 行下 `autoLaunch: false`（原第 702 行，默认值）；其余行未动。
- 改前已备份为：`C:\Users\xiaow\.dsh\profiles\desktop\cordis.patch.yml.bak-w3fix5`（19973 bytes）。
- YAML 解析验证：`node -e` + `js-yaml.load` 成功，`rows=37`，解析结果中无 `autoLaunch`。

### 明确未改

- 未改 `dsh/client/**`
- 未删除 `peer/session.mjs` 的 hello wire 别名（`autoLaunch: launchIde`）
- 未修改历史回执（`docs/workbench/**` 仅按要求同步 `04-patch-ledger.md` 活台账 C4/W3-C1/W3-C2）
- 未 `git commit`

## 2. 验收命令记录

| # | 命令 | exit | 最后一行 |
|---:|---|---:|---|
| 1 | `node dsh-ide-plugin/scripts/probe-config-schema.test.mjs` | 0 | `OK config schema + insert-only patch contract` |
| 2 | `node dsh-ide-plugin/scripts/probe-config-exec.test.mjs` | 0 | `OK config execution: appDir validated; deleted autoLaunch cannot be set (throws)` |
| 3 | `node dsh-ide-plugin/scripts/probe-startup-window.test.mjs` | 0 | `OK startup-window policy: 3 targets, last-used resolution, restore intent, single decision point` |
| 4 | `node dsh-ide-plugin/scripts/probe-hello-startup.test.mjs` | 0 | `OK hello startup: autoLaunch aliases launchIde; policy block present` |
| 5 | `git grep -n "autoLaunch" -- dsh-ide-plugin/launch dsh-ide-plugin/config.mjs dsh-ide-plugin/index.js` | 1（shell 约定：0 行输出） | 无输出；脚本打印 `SCOPED_GREP_EXIT=1` |
| 6 | `node -e "const p=require('./dsh-ide-plugin/package.json');console.log(p.version,p.engines.dsh)"` | 0 | `1.0.0-dev.1 ^0.2.3-alpha.4` |
| 7 | `pnpm run dsh:probe-plugin` | 0 | `83 offline probes passed` |
| 8 | `pnpm run dsh:quality` | 0 | `DSH quality gate passed` |
| 9 | `pnpm run dsh:build-plugin` | 0 | `build OK` （artifact 行：`artifact: dsh-ide-plugin\dist\dsh-ide-1.0.0-dev.1.tgz (99505 bytes)`） |

第 5 条任务书写“→ 0 行”指输出行数为 0；Git grep 未匹配时返回码为 1，这是预期结果。探针脚本第 2 条实际执行文件内会打印 `EXIT=0` 作为包装行；上表“最后一行”记录的是被测脚本自身最后输出行。

## 3. `Config({autoLaunch:true})` 实测行为

实测 schemastery **抛出错误**，不是静默剥离未知键：

- 命令：`node dsh-ide-plugin/scripts/probe-config-exec.test.mjs`（exit 0）
- 输出：`OK config execution: appDir validated; deleted autoLaunch cannot be set (throws)`
- 探针断言：错误 message 必须包含 `autoLaunch`；该用例通过。
- 依据任务书要求，“若实测 throw，则改为断言 throw 并在回执记录”——已按 throw 分支落地。

## 4. 证据与核对

- `git diff --stat -- <改动文件>`（13 个 tracked 文件）：
  - `docs/DSH-IDE-重构台账.md` 2+/2-
  - `docs/workbench/w3/04-patch-ledger.md` 3+/3-
  - `dsh-ide-plugin/LAYERS.md` 1+/1-
  - `dsh-ide-plugin/README.md` 8+/6-
  - `dsh-ide-plugin/config.mjs` 0+/3-
  - `dsh-ide-plugin/index.js` 0+/2-
  - `dsh-ide-plugin/launch/controller.mjs` 3+/14-
  - `dsh-ide-plugin/launch/startup-window.mjs` 3+/31-
  - `dsh-ide-plugin/package.json` 1+/1-
  - `dsh-ide-plugin/peer/session.mjs` 1+/2-
  - `dsh-ide-plugin/scripts/probe-config-exec.test.mjs` 23+/18-
  - `dsh-ide-plugin/scripts/probe-config-schema.test.mjs` 1+/2-
  - `dsh-ide-plugin/scripts/probe-hello-startup.test.mjs` 3+/11-
  - `dsh-ide-plugin/scripts/probe-startup-window.test.mjs` 13+/37-
  - 合计：`14 files changed, 62 insertions(+), 133 deletions(-)`（此处 14 含 `04-patch-ledger.md`；13 文件计数不含 build artifact）
- `git diff --check` on the same paths：exit 0。
- 版本引用扫描：`git grep -n "0\.2\.3-alpha\.5" -- README.md docs dsh-ide-plugin package.json ':!docs/workbench/**'` → 无输出（exit 1）。
- `dsh-ide-plugin/scripts` 内剩余 `autoLaunch` 仅为：删除后负向断言、probe-config-exec 的实测用例、hello 协议别名断言；无行配置字段残留。
- profile 备份存在且 YAML 可解析；解析结果无 `autoLaunch`。

## 5. 偏差

1. 验收 #5 `git grep` 返回码为 1（无匹配），任务书“exit 0”的语义按“0 行输出”理解并记录为预期行为；实际包命令 `EXIT=1` 不是失败。
2. `dsh-ide-plugin/dist/dsh-ide-1.0.0-dev.1.tgz` 与同目录 `SHA256SUMS.txt` 由 build 命令生成；未手工编辑，但属于本次任务产生的文件。
3. `Config({autoLaunch:true})` 实测为 throw；与任务书的“可能 strip，若 throw 则记录”分支一致。
