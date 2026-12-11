# 任务书 W4-INSPECT-R6 — R6 改动后全项目巡检（R8 通道收敛）

## R6 改了什么（主智能体已实测确认）

| 文件 | 变化 |
|---|---|
| `agent/tools.js` | **7963 → 4036 B**：删 6 项 IDE-CAP（`ide_diagnostics`/`ide_buffers`/`ide_open_diff`/`ide_test_failures`/`ide_search_view`/`ide_terminal_tail`）+ `SHARED_TOOLS` + `askShared`；只留 `scm_status`（Host git，`rev-parse --is-inside-work-tree` 判仓 + `--porcelain` 取分组） |
| `agent/attach.mjs` | **200 → 40 行**：删 `tools.js` import、删 `ctx.inject(['tools'])`、删 `registerIdeTools` 引用；只留 `installIdeAutoContext` |
| `scripts/probe-ide-tools-registration.test.mjs` | `APPROVED = ['scm_status']`；IDE_CAPS 作为**负向集合**断言不存在 |
| `scripts/probe-ide-tools-contract.test.mjs` | 同步 |
| `scripts/probe-desktop-ide-coexistence.test.mjs` | 静态禁止 `registerIdeTools`/`tools.register`/presence；运行时允许 1 个 auto-context inject 并断言 `registered.length === 0` |
| `scripts/probe-inbox-backpressure.test.mjs` | 删 Shared fallback 段，只留 背压/dispose/timeout |
| `README.md` | `:3`/`:5`/`:13`/`:76`/`:296`/`:318` 改为「1 HOST-TOOL + 6 IDE-CAP 不进注册表」 |

**门禁基线**：`node scripts/dsh-probe-plugin.mjs` → **exit 0 · `87 offline probes passed`**（主智能体独立复跑两次一致）。

## 必须实测的 8 条

### 1. WI-035 复核：`scm_status` 真的可达吗（**最重要**）
- `registerIdeTools` 当前**零运行期调用方**（`git grep -n 'registerIdeTools(' -- dsh-ide-plugin ':!dsh-ide-plugin/scripts'` 只有定义）。
- 请**构造一个真实挂载点**（在 `%TEMP%` 写一个 harness，不强改仓库），验证：若按 R8「HOST-TOOL 无过滤直接注册」的方式在 `index.js` 或 `attach.mjs` 里补一个 `ctx.inject(['tools'])` → `registerIdeTools(tools, inbox, api)`，**能否真的注册成功且 execute 可用**（用 `git init` 临时仓验干净仓/脏仓/非仓三态）。
- 目的：证明「R8 只落半边」是**真的差一步**，还是**有别的挂载路径我没看到**。给出结论 + 若差一步，给出**最小补丁建议**（几行、放在哪）。

### 2. 死代码粘连（动态引用 + 字符串键 + 配置驱动）
- `git grep -n 'isLive' -- dsh-ide-plugin ':!dsh-ide-plugin/scripts'` → `isLive` 现在**零消费者**（只有 `inbox.mjs` 自己导出 + 内部用）。判定：删 or 留（给理由）。
- `snapshot` 同样零消费者。
- `IDE_TOOL_NAMES` 只被探针用 → 判定。
- 演练：构造「字符串形式引用」（`'scm_status'` 作为字符串键、配置里写工具名）确认没有配置驱动路径依赖被删项。

### 3. 契约漂移（文档 vs 实现逐条）
- `docs/DSH-IDE-给DSH补充能力.md` §3.3 说「`ide_scm_status` → HOST-TOOL（**若实现不依赖 IDE UI**）」——现在已实现为 Host git。**台账那一行是否需要去掉「若」？** 这是文档缺口，报给我。
- `docs/DSH-IDE-给DSH补充能力.md:85`「现状（实现债）：共享注册表暂未挂插件 tool（DEF-34）；`tools.js` 旧 IDE-only 符号待删」——**两句都过期了**（旧符号已删；但仍未挂）。报给我具体行号 + 建议改法。
- `LAYERS.md` 是否还有 `registerIdeTools`/`tools.js` 的旧描述？

### 4. **token / 上下文占用**（新增产品秉持，必须实测）
契约 §0.0 新增「token/上下文占用小」。请度量：
- `agent/auto-context.mjs` 注入 `systemPrompt.context` 的**最坏字符数**（构造 `formatContextSnapshot` 的极端输入：超长路径、12 个 openEditors、多个 folders、长 selection）。
- `scm_status` 的 `output.render` 与 schema 描述总字符数（进模型请求的部分）。
- 与 R6 之前对比：删 6 个 tool 定义后，**每次模型请求的 tools schema token 少了多少**（用 `JSON.stringify` 各定义后算字符数差）。

### 5. 依赖交互
- `@deepseek-ai/dsh-tools` 现在**零运行期 import**（只有 `api.defineTool` 参数契约）→ 复核 `tools.js` 是否真的没有 `import ... from '@deepseek-ai/dsh-tools'`。
- `agent/tools.js` 新增了 `import { execFile } from 'node:child_process'` —— 检查 L4 边界（`LAYERS.md` 是否禁止 L4 import child_process？）。**这条很关键**：如果 L4 原来「不 spawn 进程」是条硬边界，那 `scm_status` 用 `git` 就**破了边界**。

### 6. 错误路径
- `scm_status` 在以下输入下的行为：`path` 指向不存在目录、`path` 是文件不是目录、git 不在 PATH、超大 repo（100+ 变更）、`exec.signal` 已 aborted。
- 每条给实测输出。

### 7. 边界值
- `scm_status` 的 `groupCounts` 对**合并冲突**（`UU`/`AA`/`DD`）、**重命名**（`R `）、**子模块**（` M` with submodule）的状态行归类是否正确（现在的 `status.includes('D')` 会把 `DD` 归为 Deletion、`R ` 归为 Addition —— 是否符合 git porcelain v1 语义？）。

### 8. 区域指纹
重算 `agent` / `scripts` / `root-files` 三区，与 R3 值对比（`agent ccd0800e`、`scripts 850c976f`(94)、`root-files 1d650008`(7)），列出变化文件。

## 允许写入
`docs/workbench/w4/receipts/W4-INSPECT-R6.md` 与 `docs/workbench/w4/_probe/w4-r6-*.mjs`。
**严禁**：改 `dsh-ide-plugin/**`（含 `agent/`、`scripts/`、`dist/`）、`dsh/**`、`src/**`、`docs/known-issues.md`；任何 git 写操作；启动 Desktop/IDE/CU。所有 Node 探针设独立 `DSH_HOME`。

## 回执
`docs/workbench/w4/receipts/W4-INSPECT-R6.md`：8 条逐条（期望 / 实测 / 判定）+ 违规清单（含最小复现）+ 拟登记问题全字段 + 需裁决。

## 禁止
- 不得只读代码推断；每类必须构造用例实测
- 不得为了绿而弱化断言
- 报告里禁止「代码整洁/功能正常」这类语义结论
