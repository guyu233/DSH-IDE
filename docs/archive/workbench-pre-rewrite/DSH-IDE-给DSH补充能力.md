> **历史归档（只读）**
>
> 本文是 Workbench 模块全量重写前的旧真源快照，导出自提交 `629d32b6^`（原文件于 `629d32b6` 从工作树删除）。
> 本文仅用于追溯与逐条对账，**不是现行约束**。现行真源：
> - [`docs/方案/20-Workbench模块全量重写方案.md`](../../方案/20-Workbench模块全量重写方案.md)
> - [`docs/笔记/重写决策台账.md`](../../笔记/重写决策台账.md)
>
> 对账状态与检测登记见 20 号方案「检测与核对登记册」。文中相对链接按导出时点保留，可能指向已迁移文档。
# DSH-IDE → DSH 能力台账

> 索引：[`README.md`](./README.md)。边界：[`控制面契约`](./DSH-IDE-控制面契约.md)。程序：[`形态重构`](./DSH-IDE-形态重构-Cursor对齐.md)（**M4**）。缺口 G：[`编辑器耦合` §8](./DSH-IDE-编辑器耦合.md)。Runtime 缺陷：[`缺陷根因清单`](./DSH-IDE-缺陷根因清单.md)。  
> **唯一能力 SSOT：** 并集裁决 + 通道 + 模型 tool。改能力先改本文再改代码。  
> **文风：** 可验证技术术语与可判定条件；禁止隐喻与口语化表述。  
> 2026-12-10：原《能力并集与补强方案》并入本文后删除。  
> **2026-12-11 定案：** 取消 Host tool「IDE-only / Shared 过滤」；双方可用 → 给 DSH 的 tool；需 IDE 环境 → DSH-IDE 能力；编排/确认/子 Agent **不收**。

---

## 1. 并集裁决

产品能力 = **DSH ∪（壳剩余补强）**。禁止关 DSH 消冲突；禁止 IDE 第二 Agent。宿主兼容 / **产品底线**见契约 **§0.0**：装插件后 **Desktop、第三方插件、IDE 内 DSH** 三条面同时可用（**共用同一 Host / Agent 后端**）。**安装可移植（§0.0 P1–P4 · WI-042 包内携带）：** 干净机：Harness + **含 IDE app** 的本插件 tgz 即可用；**Harness 借用优先**压体积（细则 → 契约「安装可移植 · 产品定案」）。

| 规则 | 含义 |
|---|---|
| R1 | 并集，不靠禁用 DSH |
| R2 | 同语义优先 DSH；**若外部实现明显更好 → 仍可收**（抬 Host 或作 IDE 能力），禁止「有同名就丢」 |
| R3 | 壳只留 DSH 做不到或做不好的部分 |
| R4 | 无第二 harness（同一 Agent Host） |
| R5 | 先定通道，再谈 `tools.register` |
| R6 | 纯视图 / 授权不做 tool；两调用方共实现 |
| R7 | 能力注册不得拖垮 Host / 改写 sibling（契约 §0.0） |
| **R8（2026-12-11）** | **取消 tool 过滤机制**（无 presence 挂卸、无「仅 IDE 会话可见」的 Host tool）。需 IDE 环境才能发挥作用的 → **做进 DSH-IDE（IDE 能力）**；两边都能用的 → **提供给 DSH 的 Host tool** |

| 标签 | 定义 |
|---|---|
| **DSH-OWN** | Host 主路径 |
| **HOST-TOOL** | 插件（或 HOST-EXTEND）注册进 DSH、Desktop+IDE 共用 |
| **IDE-CAP** | DSH-IDE 能力（inbox / `dsh.ide.*` / handlers）；**不**进 Host `tools.register` |
| **HOST-EXTEND** | 改 harness 本体更合适时 |
| **DROP** | 明确不收（编排 / 确认 / 子 Agent 等） |

---

## 2. 通道总则（强制）

Desktop 与 IDE **接同一个 Agent Host**。因此：

| 通道 | 进 `tools.register`？ | 落点 |
|---|---|---|
| **HOST-TOOL** | **是** | `dsh-ide-plugin` 注册（或抬升进 DSH 核心）；**无** IDE-only 过滤器；无 IDE 窗口时也须可调用或即时失败（禁长时间 await IDE inbox） |
| **IDE-CAP** | **否** | 做进 DSH-IDE：CapabilityHandlers / inbox `ide.*` / 人机 `dsh.ide.*` / auto-context |
| **DROP** | 否 | 不实现、不对照抄 |

**废除：** presence→挂卸、`IDE-only` Host tool、session-scoped「过滤后挂 Host」设计。  
**共存（§0.0 / DEF-34）：** Host tool 不得依赖「IDE long-poll 才合法」；IDE 专属逻辑不得阻塞 Desktop 回合。

### 2.1 给 DSH 的 tool：必须符合 DSH 写法（强制）

**适用范围：** 仅 **HOST-TOOL**（§3.1 表 + 将来新增的「双方可用、进 `tools.register`」项）。  
**不适用：** **IDE-CAP**（§3.2）、人机 `dsh.ide.*`、auto-context、显式附加、编辑器 AI——这些**不是** Host tool，**不得**套 VS Code / Copilot `LanguageModelTool` 形状去 `tools.register`。

从 VS Code / Copilot 对照收来的能力，若裁决为 HOST-TOOL，**不得**原样搬 VS Code tool 定义；必须**改写成** DSH Host tool（`@deepseek-ai/dsh-tools` 的 `defineTool` + Cordis `tools.register`），并满足下表。HOST-EXTEND 抬进 DSH 核心时，同样服从 DSH 本体 tool 规范（以官方 `dsh-tools` 为准）。

| 要求 | 必须 | 禁止 |
|---|---|---|
| **API** | `defineTool({…})` → `tools.register`；`register` 返回可调用 disposer，unload 可逆 | 手搓非 DSH schema；静默注册无 disposer；绕过 `dsh-tools` |
| **字段** | `name`（稳定、中性、无 `ide_` 前缀除非语义确属 IDE）、`description`（短、可判定）、`parameters`（JSON Schema 对象，每参有 `type`）、`output.schema`、`output.render`、`async execute(args, exec)` | 缺参/缺 output；声明未使用的参数；把 VS Code tool JSON 原样塞进 register |
| **deferLoading** | **一律** `deferLoading: true`（减小默认请求面 / token） | 省略或 `false` 导致默认全量暴露 |
| **双方可用** | Desktop 无 IDE 窗时也可调用，或**即时**结构化失败；实现落 Host 侧（磁盘 / git / 索引等） | await IDE inbox / presence 闸；无 IDE 则挂死 |
| **边界** | L4 `agent/tools.js` 不 import `peer/` / `launch/`；不碰凭证 / EditorPeer 传输 | Host tool 内嵌 IDE UI / 人终端执行 |
| **通道一致** | 名字与行为以本台账 §3.1 为准；改能力先改本文 | 把 §3.2 IDE-CAP 名注册进 Host；平行抢 DSH-OWN（除非 §3.1 标明 HOST-EXTEND） |

**标尺实现：** `dsh-ide-plugin/agent/tools.js` 的 `scm_status`。  
**探针：** `probe-ide-tools-registration` / `probe-ide-tools-contract`（钉 HOST-TOOL 集合、`defineTool` 字段、`deferLoading`、无 IDE 闸、IDE-CAP 不进 register）。

---

## 3. VS Code Copilot 对照裁决（§0.1c · 用户定案）

来源：`vscode-copilot-chat` `ToolName`。编排 / 确认 / 子 Agent **整类 DROP**。其余按下表收。

### 3.0 整类丢弃（DROP）

| Copilot | 裁决 |
|---|---|
| `manage_todo_list` | **DROP**（DSH 已有 `todo_write`；不平行） |
| `runSubagent` / `search_subagent` / `execution_subagent` | **DROP** |
| `vscode_askQuestions` / `vscode_get_confirmation*` / 终端确认类 | **DROP**（确认/提问走 DSH Host UI） |
| `switch_agent` / `tool_search` | **DROP** |
| `memory` / `resolve_memory_file_uri` | **DROP**（非本插件职责） |

### 3.1 收为 HOST-TOOL（双方可用 · 给 DSH）

不依赖 IDE 窗口 / 编辑器 UI 也能服务 Desktop+IDE；实现可在插件注册或 HOST-EXTEND 抬核心。

| Copilot | 裁决 | 说明 |
|---|---|---|
| `replace_string_in_file` | **HOST-TOOL / HOST-EXTEND** | 精确替换常优于整文件 `edit`；优先抬 DSH 编辑工具，插件可先薄封装 |
| `multi_replace_string_in_file` | **HOST-TOOL / HOST-EXTEND** | 多处原子替换 |
| `insert_edit_into_file` | **HOST-TOOL / HOST-EXTEND** | 局部插入编辑 |
| `apply_patch` | **HOST-EXTEND（比测）** | DSH 已有；更好则改 Host，不平行第二名 |
| `read_file`（磁盘按行） | **HOST-EXTEND（比测）** | DSH 有 `read`；按行/大文件策略更好则抬 Host |
| `list_dir` / `file_search` | **HOST-EXTEND（比测）** | ≈ `glob`；exclude 规则更好则抬 Host |
| `grep_search`（磁盘 ripgrep） | **HOST-EXTEND（比测）** | ≈ `grep`；对齐 ignore 策略则抬 Host |
| `semantic_search` | **HOST-TOOL / HOST-EXTEND** | DSH 无对等；需索引后端（非薄 UI）；**不**做 IDE-CAP |
| `create_file` / `create_directory` | **HOST-EXTEND（弱）** | ≈ `write`/shell；无明显优势则不平行 |
| `fetch_webpage` | **DROP 平行** | DSH 已有 `web_fetch` |
| `github_repo` | **HOST-EXTEND / MCP（可选）** | 非 IDE 专属；插件非主责 |
| `get_changed_files` / SCM 短状态 | **HOST-TOOL · 已落 `scm_status`** | 可用 Host git，不强制 IDE UI；旧名 `ide_scm_status` **已改中性名为 `scm_status`**（`agent/tools.js`，Host `git status --porcelain`，无 inbox/无 presence） |
| `run_in_terminal`（Agent 执行） | **不收平行** | DSH `bash`/`pwsh`/PTY 主路径；**禁**抢人终端执行 |

**写法：** 凡本表落地项须服从 **§2.1**（DSH `defineTool`，非 VS Code tool 原样）。  
**现状：** `tools.js` 已落地 HOST-TOOL `scm_status`（Host git；无 IDE 闸；**WI-036 已关**）。其余 §3.1 项按波次注册；**不**加过滤。开放债见 [`known-issues`](./known-issues.md)（如 WI-003 HOST-EXTEND）。

### 3.2 收为 IDE-CAP（需 IDE 环境 · 做进 DSH-IDE）

| Copilot / 语义 | IDE 能力通道（目标） | 说明 |
|---|---|---|
| `get_errors` | `ide.diagnostics`（按需；耦合 §4.3） | Problems；**禁**写工具同回合回贴 |
| `get_search_view_results` | `ide.searchView` | 人已搜结果 |
| `search_workspace_symbols` | `ide.workspaceSymbols`（待建） | 工作区符号 |
| `test_failure` | `ide.testFailures` | Testing 失败 |
| `test_search` / `runTests` | `ide.testSearch` / `ide.runTests`（待建） | Testing API |
| Diff 审阅 | `ide.showDiff` / `dsh.ide.showDiff` | 人机审阅 |
| dirty 缓冲 | `ide.buffers` | 未保存内容 |
| 读打开缓冲 / 未保存 | `ide.readBuffer`（待建） | 与磁盘 `read` 切开 |
| `view_image`（编辑器资源） | `ide.viewImage`（待建） | 资源 URI |
| `read_project_structure`（Explorer） | `ide.projectStructure`（待建） | 资源管理器树 |
| `grep_search` 走 Search UI / 打开集 | 并入 Search 能力 | 与磁盘 grep（HOST）切开 |
| 人终端尾 / 选区 / 上次命令 | `ide.terminalTail` 等 / 原 `ide_terminal_tail` **改 IDE-CAP** | **不是** Host `bash`；只读人终端 |
| `run_task` / `create_and_run_task` / `get_task_output` | `ide.tasks.*`（待建） | VS Code Tasks |
| `run_vscode_command` | `dsh.ide.*` / `runCommand`（白名单） | 万能手；须收口 |
| `install_extension` | 可选 `ide.installExtension` | 慎权 |
| `create_new_workspace` / `get_project_setup_info` | 可选脚手架能力 | 低优先 |
| `get_vscode_api` | **可不做** | 写扩展场景 |
| Notebook 全家桶 | `ide.notebook.*`（有产品再做） | 场景能力 |
| `ide.openFile` / `ide.format` / `ide.context` | 已有 | 人机 / 内部钩；永不升 Host tool |

**原错误路径纠正：** `ide_terminal_tail` 依赖人终端 → 属 **IDE-CAP**，**不是**双方 Host tool。SCM 若纯 git、无 IDE UI → 可留 **HOST-TOOL**。

### 3.3 旧七项 `ide_*` Host 名处理

| 旧 Host tool 名 | 新通道 |
|---|---|
| `ide_diagnostics` / `ide_buffers` / `ide_open_diff` / `ide_test_failures` / `ide_search_view` | **IDE-CAP only**（删进 Host 的路径） |
| `ide_terminal_tail` | **改 IDE-CAP**（人终端） |
| `ide_scm_status` | **HOST-TOOL · 已落为 `scm_status`**（Host git；实测 `dshCapabilityHandlers.ts:540-561` 只读 `ISCMService` 的 repository/group 计数，无 editor/window 依赖 → 归属判定成立） |

`agent/tools.js`：删除 IDE-CAP 误注册；HOST-TOOL 无过滤直接注册（实现波次）；`attach.mjs` **禁止** presence 过滤挂载。

---

## 4. 通道与非 tool（非 Copilot 表）

| 通道 | Host tool？ | 要点 |
|---|---|---|
| 工作区身份 | 否 | `setWorkspace`；**G16/M1** |
| 自动上下文 | 否 | 短事实；写后 format 非阻塞；诊断不同回合回贴（§4.3） |
| 显式附加 | 否 | Chip/Quote；DEF-22/23/24… |
| IDE-CAP（§3.2） | 否 | inbox / `dsh.ide.*` |
| 编辑器 AI | 否 | `__DSH_IDE__.complete` 两槽 |
| 壳 | 否 | G14/G15/G8… |

---

## 5. 禁止

- 对 Host tool 做 IDE-only / presence **过滤**  
- 把需 IDE 环境的能力注册进共享 Host tools  
- **把 VS Code / Copilot tool 定义原样 `tools.register`**（须按 §2.1 改写成 DSH `defineTool`）  
- HOST-TOOL 省略 `deferLoading: true` / 缺 `parameters`·`output`·`execute`  
- 平行第二套 `read`/`bash`/`lsp` 抢 DSH-OWN（除非 §3.1 明确 HOST-EXTEND 抬升）  
- 收人终端**执行**进插件 tool  
- 收编排 / 确认 / 子 Agent（§3.0）  
- 第二 Chat/审批面；stock Chat DnD；Cursor Chat 视觉替换  

---

## 6. 代码地图

`dsh-ide-plugin/agent/{attach,tools,inbox,auto-context}` · `catalog/client.js` · `peer/editor-ai-*` · `contrib/dsh/browser/capabilities|commands|ai` · `services/dshEditorAi`
