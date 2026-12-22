# 04 · Workbench 模块契约基线（已确认 v1.0）

> 源流：2026-12-20 自 `docs/方案/21-Workbench契约基线.md` 提升至 `docs/architecture/04-Workbench契约基线.md`——Workbench 重写已完成，契约基线长期有效继续作为现行约束；正文保留「21 号 / 21 号契约」的历史称谓。
> 状态：**已确认 v1.0（2026-12-18，用户确认）**。依据：WB-Q29=A（契约工作包 4 项）、WB-Q22=A、WB-Q23=A、WB-Q25=A、WB-Q28=A，[`20-Workbench模块全量重写方案.md`](../archive/workbench-rewrite/20-Workbench模块全量重写方案.md) §2/§4/§5，以及 2026-12-18 用户确认的 Q1–Q8 最终口径（见 §6）。
> 施工状态：**阶段 0、波 0–波 5 全部完成、自动化门禁全绿（2026-12-20）；波 3/4 已提交 `e3947393`，波 5 收口已提交 `174cb2fb`；真机人工验收 open（用户手动）。** 波 3 执行记录见 [`22-Workbench模块全量重写记录.md`](../archive/workbench-rewrite/22-Workbench模块全量重写记录.md)「波 3 · Surface 拆分、装配生命周期与 M5 跨模块归属搬迁」；行为变化见 §4.3（波 3）与 §4.4（波 4）；波 5 收口见 22 号波 5 节。前置收口记录仍保留在 22 号。
> **布局重构已落地（2026-12-21，提交 `bbd6a432`；[`../笔记/重写决策台账.md`](../笔记/重写决策台账.md) §12 LY-1–LY-11；[`../archive/layout-refactor/25-布局重构方案.md`](../archive/layout-refactor/25-布局重构方案.md)；记录 [`../方案/26-布局重构记录.md`](../方案/26-布局重构记录.md)）**：§3.1 `rightbar` 默认 `installed+enabled`（`editorTab`）、§3.5 默认布局映射（AuxBar 内 DSH 壳两列 = 对话 + 右列主侧栏，无内联右侧栏列）、§4.5「布局重构行为变化登记」已按实测回填；§5 门禁清单已补布局重构探针/审计。真机手动验收仍 open（用户手动，不代签）。
> **工具面融合已落地（2026-12-21，提交 `5b6003d6`，记录 [`../方案/28-工具面融合记录.md`](../方案/28-工具面融合记录.md)）**：决策 [`../笔记/重写决策台账.md`](../笔记/重写决策台账.md) §13 **TF-1–TF-29**；方案（已归档）[`../archive/tool-surface-fusion/27-工具面融合方案.md`](../archive/tool-surface-fusion/27-工具面融合方案.md)；施工提示词 [`../archive/tool-surface-fusion/开工提示词-工具面融合.md`](../archive/tool-surface-fusion/开工提示词-工具面融合.md)。行为变化已在 **§4.6 落地登记**（W-TF-1…，已回填实测/提交号）并同步 §3.1/§3.4/§3.5/§5。
> 外部参照：默认对照 VS Code / deepseek-harness 默认分支最新代码与文档、Cursor 最新版本；2026-12-18 按用户要求补充对照 WorkBuddy Code 5.0 的界面布局机制。外部方案只作机制参考，结论以本文件为准。
> 术语：产品包 / Host 模块 / Workbench 模块 / C1 EditorPeer 契约 / C2 IDE 命令总线 / C3 DSH 连接面按 [`02-目标架构范式.md`](./02-目标架构范式.md) §7（N1–N6）。本文中 **surface（表面）** = 在 IDE 宿主边界上可独立启停、可挂到某个 Workbench 区域的顶层界面单元；**slot（挂载位置）** = Workbench 提供的区域槽位。

## 1. 适用范围与不变量

- 适用：`packages/workbench`（含新增 `src/vs/dsh/` 产品层）与 `dsh/client` 分叉区的重写；跨模块边界涉及 `packages/host` 的既有 C1/C2/C3/C4 契约。
- 不变量（不得在本轮重写中改变）：
  - **产品形态铁律（台账 Q59，2026-12-22 用户定死，不可谈判）**：DSH-IDE 是、且永远是 DSH 桌面端的一个插件（`dsh-ide` tgz 内带 `app/`、装进 DSH profile、借本机 DSH Electron/Node、DSH Host 唯一 Agent 运行时、一棵进程树/插件 fiber 生命周期权威、Q23 零残留、B1/B2/B3 + P1–P4）；不做独立 IDE 产品/安装包/独立运行时/常驻守护/云端 agent。任何契约或行为变化不得改变此形态；冲突默认拒绝（fail-closed），只有用户显式重新拍板才可修订。
  - 一个 DSH-IDE 产品包（含 `app/`）+ Host / Workbench 两个模块 + 既有跨模块通道 C1/C2/C3，以及分阶段登记的 C4 既有门面；不新增包/模块、不引入微服务/sidecar/独立守护/云端 agent/遥测。
  - Host 内核与 C1/C2/C3 的对外形状（路由表、HTTP 状态码、字段、C2 九码闭集、凭证 `DshEditor`、五步梯预算、进程上报 op 形状）按 18/19 冻结；C4 既有门面按 WB-Q30 分阶段登记，Workbench 重写不得改 Host。
  - `vs/dsh/` 只允许单向依赖：`vs/dsh → vs/workbench / vs/platform / vs/base / vs/editor`（`vs/code` 装配根按入口 HOOK 允许 import `vs/dsh` 入口）；stock `workbench/platform/editor/base` 绝不反向 import `vs/dsh`。
  - 跨模块互不 import 内部代码；只走 C1/C2/C3 或已登记 C4 既有门面。跨模块只能通过契约中列出的接口面。
  - 除《行为变化评审表》登记项外，保持外部可观察行为等价；未登记的行为变化视为回归。
  - 配置/契约违规 **fail-closed**：明确报错并指出条目，不静默忽略、不静默退路。
  - 不 `git commit`（用户明确要求除外）；不伪造用户手动真机 UI 验收。

---

## 2. 跨模块契约（WB-Q29 第 1 项）

### 2.1 C1 / C2 / C3 现状接口面（冻结）

| 契约 | 入口 / 单一真源 | 允许面 | 归属与门禁 |
|---|---|---|---|
| **C1 EditorPeer 契约**（控制面） | `/dsh-ide/*`，路径单一真源 [`dshProtocol.ts`](../../packages/workbench/src/vs/platform/dsh/common/dshProtocol.ts) `DSH_SESSION`（hello / render / routes / apps / launch / startup / editorAi / inbox / result / notify / process / bus） | GET/POST 控制面；结果/通知信封；`DshEditor` 凭证只在 IDE main 进程持有 | Host 路径由 `scripts/gen-peer-paths.mjs` 生成 `packages/host/src/adapters/dsh-channel/paths.ts`；`gen-peer-paths.mjs --check` 守漂移；Host 侧 `probe-behavior-baseline.test.mjs` 守对外形状 |
| **C2 IDE 命令总线** | `POST /dsh-ide/ide/bus` | `clientRequestSchema` / `serverResponseSchema` 信封；经 inbox capability `ide.bus` 交 Workbench 执行；9 码错误闭集 | Workbench 侧 `contrib/dsh/.../dshIdeBus.ts`；Host 侧 `adapters/bridge/command-bus.ts`；不得改信封、错误码闭集、超时/取消语义 |
| **C3 DSH 连接面** | Host 原生 `/api`、`/api/remote.mux`（由 Workbench main `DshOrigin` 转发；资产/路由表由 Host 发布） | Workbench 只做同源转发与本地 origin 包装；`DSH_RPC` 中账号 RPC 固定 | 会话 CRUD/消息流归官方 DSH client，IDE 不自建 ChatService、不冒充 C3 数据面 |
| **C4 Host → Workbench 桥接门面**（分阶段补全，2026-12-20 确认） | 窗口侧 `__DSH_IDE__` 既有桥接 DTO/门面 | 波 3 只登记现状：提供方、消费方、已有字段/方法、调用点；冻结现状，不新增字段/方法/通道 | 不混入 C1 EditorPeer、C2 命令总线或 C3 连接面；类型签名、错误态、生命周期与调用权限留波 4 补全；无消费方后的移除评估留波 5 |

**Main ↔ Renderer 内部通道（Workbench 模块内，不是第四契约）**：

| 通道 | 方向 | 用途 / 约束 |
|---|---|---|
| `dsh` | renderer ↔ main | `IDshMainService`：status / request / launch / pollCapability / reportCapabilityResult / notifyIde；credential 不下发 renderer |
| `dsh-ide:boot` | renderer ↔ main | 可重放启动注入表（`IDshBootPayload`，含 `shell`、routes；无凭证） |
| `dsh-ide:launch` | renderer → main | 请求拉起/聚焦 IDE 窗口 |
| `dsh-ide:endpoint` | main → renderer | 仅广播 endpoint 可达性 `{reachable}`，不带 credential |

### 2.2 允许 / 禁止与变更规则

- **允许**：Workbench/DSH 表面只通过上表 HTTP 路由、`IDshMainService` 通道、inbox capability/result、C2 信封、C4 既有桥接门面交互；通过 `platform/dsh/common/dshProtocol.ts` 中的 DTO/枚举消费。
- **固定闭集**：`DshIdeCapabilityName` 列出的能力名（`ide.diagnostics`、`ide.openFile`、`ide.showDiff`、`ide.buffers`、`ide.context`、`ide.format`、`ide.testFailures`、`ide.searchView`、`ide.scmStatus`、`ide.terminalTail`、`ide.bus`）、C2 九码闭集、`DSH_RPC` 账号方法。新增/改名/删除均须先改本契约（21 号方案）+ 台账 + Host/Workbench 探针，不得只在单侧改。
- **禁止**：
  - Workbench `import` Host `src/` 内部模块（含 `kernel/`、`adapters/` 内部实现）；反过来 Host 也不得 import Workbench 内部源码。
  - 在 renderer/日志/URL 中暴露 EditorPeer credential；renderer 直接访问 Host 端口（必须经 main 的 `DshOrigin`/`dshLink`）。
  - 无契约登记就新增路由、通道、错误码、capability 名；改 C1 路径字面量或 C2 信封字段。
  - 波 3 扩 C4 字段/方法/事件；发现桥接缺口时先停下上报，允许用 Workbench 适配层隔离旧调用，C4 本身不现场修改。
  - 让 IDE 侧另起 ChatService/会话真相源或替代 DSH connection 数据面。

### 2.3 跨模块归属审计（WB-Q16 / M5，波 0 输入）

- 波 0 只读审计 `packages/host/catalog/src`（7 个 TS 文件）与 Workbench DSH 层的逐文件归属，输出「文件 → 归属建议（Host / Workbench / DROP）→ 接口影响 → 搬迁波次」表。
- 归属判据：涉及 Host 生命周期/进程/配置/Node 侧能力的留在 Host；纯浏览器 UI/画布/DOM、Workbench 侧 DTO/路由转发归 Workbench；无法判定的默认留在 Host 并单独请用户确认。
- **波 0 不搬家**；后续搬迁只能走 C1/C2/C3 或已登记的 C4 既有门面，不得顺手新建跨模块通道。

### 2.4 C4 `__DSH_IDE__` 现状登记（WB-Q30，波 3 前置只登记）

- **归类**：C4 Host → Workbench 桥接门面/桥接 DTO，不混入 C1 EditorPeer、C2 命令总线或 C3 连接面。波 3 前置只登记现状；类型签名、返回值、错误态、生命周期与调用权限留波 4 补全；无消费方后的移除评估留波 5。**不得新增字段、方法、事件。**
- **提供方**：`packages/host/catalog/src/50-face-dnd.ts:85-132` `installWorkspaceFace()` 在脚本求值时即装早装脸（6 成员 `focus / setWorkspace / getWorkspace / request / runCommand / hasCommand`，无 `DOMContentLoaded`/`readyState` 等待，顶层调用见 `60-bridge-apply.ts:292-294`）；`60-bridge-apply.ts:1-290` `installBridge()` 在 Cordis `apply` effect 中装全量桥（20 成员，`api` `:14-272`，赋值 `:273`，`Object.freeze(api)`；`llm` 嵌套 inject 懒加载 `:308-322`）。全量 20 成员名单见 22 号记录「波 3 前置收口执行记录 §6」。
- **构建链**：`packages/host/scripts/build-catalog-client.mjs` PARTS 固定顺序含 `50-face-dnd.ts`、`60-bridge-apply.ts`（`:28-29`），拼单文件 IIFE（`:38-39`），写 `packages/host/catalog/client.js`（`:61`）；包出口 `packages/host/package.json:12` `./client` → `./catalog/client.js`，`files` 排除 `catalog/src/**`（`:18-21`）；loader 注入见 `packages/host/LAYERS.md:87`。生成物 `catalog/client.js` 不入 git（`.gitignore`）。
- **生命周期**：dispose `60-bridge-apply.ts:275-289` 重置模块状态、卸载 DnD 监听、清定时器；若全局仍指向本 api 则 delete `window.__DSH_IDE__`，随后立即重装早装脸保留 workspace 身份。Workbench 隐藏/重开只走 `mountSurfaceHost/parkSurfaceHost`，未直接重建/删除 `__DSH_IDE__`；是否触发 Cordis 重新 apply 进而重装全量桥【待确认，留波 4】。
- **消费方（Workbench）**：`services/dshSurface/common/dshClientBridge.ts:151-166` 的 `getDshClientBridge()`/`requireDshClientBridge()`（每次读全局并做能力探测，缺 `compose` 抛用户态错误）；经 accessor 消费 `dshSurfaceService`（`setWorkspace/getWorkspace/ensureAttachReady`，`:539-559,802-807`）、`dshEditorAiService`（`complete`，`dshEditorAiService.ts:13-42`）、`dshCompose`（attach/quote/queue/blocker，`dshCompose.ts:105-244`）、`dshToggleChat`（`focus`，`:28,61,98`）。
- **消费方（DSH client live）**：`ui-primitives/src/client/ideBridge.ts:3,44,51-116` 读 `request` 并包装 `runIdeCommand/runIdeCommandAwaitAck/openIdeFile/showIdeDiff/openIdeTerminal`；`ui-sidebar-right/.../StartLauncherButton.tsx:61-67`、`ui-conversation/.../ConversationMainPanel.tsx:12`、`ConversationContent.tsx:48,57,64-65`、`ui-workspace/src/client/shortcuts.ts:73`、`navigation.ts:34`、`rows/WorkspaceBrowser.tsx:979,988,995-996`；经 `ideBridge` 间接消费 `QuotePreview.tsx:108`、`ui-reference/src/client/index.ts:90,213`、`ui-chat/src/client/apply.ts:299`。7 个直接相关 overlay 源文件与 live SHA-256 完全一致。
- **消费方（Host catalog 自消费）**：`20-workspace-launch.ts:86`、`30-catalog-ui.ts:102-108`、`50-face-dnd.ts:86,131,234-241,445-455`、`60-bridge-apply.ts:273,283-288,344,347,365`；生成物 `catalog/client.js` 为同一批引用。`packages/host/src` 无直接 `__DSH_IDE__` 全局引用，只有 bus 服务端支撑（`adapters/bridge/command-bus.ts:148-195`、`adapters/dsh-channel/session.ts:410-419`、`kernel/bridge/bus.ts:9`、`kernel/bridge/command-registry.ts:6`）。
- **事件**：对象本身无 `subscribe`/事件成员；现状只有 `setWorkspace()` 派发 `window` 级 `dsh-ide:workspace` CustomEvent（`60-bridge-apply.ts:244,250`）。`request/runCommand` 走 `POST /dsh-ide/ide/bus`。
- **返回值/错误态现状**：bus 结果 `{ok:true,value}` / `{ok:false,error:{code,message,details}}`，`busRequest()` 自身不抛；错误码现状 `invalid-payload/cancelled/timeout/surface-unavailable/internal`（`50-face-dnd.ts:13-79`），Workbench bus executor 另有 `unknown-command/handler-threw`（`dshIdeBus.ts:42-107`）；布尔 API 多数只返回 `false`，`attachSelection` 将错误码放 `getAttachBlocker()`；`complete()` 抛 `Error` 无 typed code；`getEditorContext()` 将 bus 失败折成 `null`；无统一超时策略/重试退避/取消语义/版本协商/错误码枚举【待确认】。
- **波 3 禁止事项**：不加字段、不加方法、不加事件；发现 C4 缺口先停下上报，允许 Workbench 适配层隔离旧调用，C4 本身不现场扩口；不改 C1/C2/C3 既有信封、错误码闭集、超时/取消语义，不新增第四类运行时通道；默认不改 `packages/host/src/**`（确属 Host 问题经用户批准才最小修复，否则 Workbench 适配层隔离）；不调旧 `send*`、Inline Edit、终端 Cmd+K（留波 4）；不大规模删 stock Chat 残留（只补依赖清单）。
- **完整清单**：22 号记录「波 3 前置收口执行记录 §6」逐项列出提供方、消费方、20+6 成员、调用点、生命周期与未决边界；原始只读报告 `.build/wave3-pre/c4-inventory.md`（证据不入 git）。
- **波 4 补全（W4-5，2026-12-20；不新增 C4 成员）**：
  - **错误码**：`complete()` 抛出的 Error 带 `code` 属性，取值固定为 `llm-unavailable`（`ctx.llm` 未就绪/无 `stream`）、`no-model`（设置槽为空且目录无默认）、`empty-prompt`（缺 `user` 文本）、`stream-error`（模型流 `finish.kind=error`）、`aborted`（`finish.kind=aborted` 且无可用部分文本）、`slots-unavailable`（GET `/dsh-ide/editor-ai` 失败；**不回退目录默认、不 lazy POST 覆盖**）。Workbench 侧 `DshEditorAiError.code` 同集合（另含内部 `bridge-unavailable` / `cancelled` / `complete-failed`），UI 以 `code` 判定而非消息文本。bus 自身错误码闭集仍为 `invalid-payload/cancelled/timeout/surface-unavailable/internal` + Workbench executor 的 `unknown-command/handler-threw`，不变。
  - **超时**：`ensureAttachReady` 5s（Workbench `waitForAttachReady` 同为 5s）；bus 默认 5s（`runIdeCommand`），`runIdeCommandAwaitAck` 本地 5s、`request` 显式 `timeoutMs` 可覆盖；Host bridge `bus` 默认 15s（`IDE_CAPABILITY_REGISTRY.ide.bus`）；`ide.context/ide.format/ide.diagnostics` 20s；`queueAttach` 最长 120s；launch 20s。新调用必须复用这些既有预算，不新增第四类通道。
  - **取消**：`complete()` 的 `signal`（AbortSignal）由 Workbench `CancellationToken` 桥接并在结束时 `dispose`；`aborted` 且已有部分文本且 `acceptPartialOnAbort` 时返回部分结果（Tab 早 settle 依赖此语义）。bus 取消走 `cancelled`。
  - **生命周期**：`__DSH_FILE_UPLOAD__` 由 `dshNativeShell` 安装，保存原属性描述符，在 **dispose 与 boot 失败两条路径** 恢复原值（原本不存在则 `delete`）；`__DSH_TRANSPORT__`/`__DSH_BOOT__`/`__DSH_BOOT_READY__`/`dshDesktopBoot` 原有恢复逻辑不变。`__DSH_HOST_PATHS__` 仍由 preload 的 `contextBridge` 安装（`webUtils.getPathForFile`），三手势（+→文件 / OS 落盘 / 粘贴文件）共用。Tab provider 的 per-editor content 监听随 `editor.onDidDispose` 释放；设置页目录轮询改为有界退避（250/500/1000/2000ms，最多 4 次）且只重试目录、不重复 GET 槽。

---

## 3. 表面装配契约（WB-Q29 第 2 项；对齐 WB-Q22/Q28）

### 3.1 surface 定义与第一版清单（WB-Q28=A，已确认）

surface = 独立目录 + `surface.json` 描述 + 独立入口的 Workbench 内部逻辑插件（**不是新 npm 包**，遵守 WB-Q2 不新增包）。DSH 盒内部列/小组件（workspace picker、附件、审批卡片、模型选择等）归所属 surface 内部，不单独算 surface。

| id | 显示名 | 职责 / 内部范围 | 默认状态 | 默认位置 | `allowedSlots` |
|---|---|---|---|---|---|
| `conversation` | 会话 | DSH 会话主界面：输入框、消息流、模型选择、会话列表（都在同一 DSH 宿主盒内部，由 DSH 自己管内部列） | installed + enabled | `auxiliaryBar` | `auxiliaryBar`、`editorTab` |
| `settings` | DSH 设置 | DSH SettingsRoot / 设置内容（编辑器页） | installed + enabled（按需打开，不自动弹出） | `editorTab` | `editorTab` |
| `rightbar` | 右侧工具面板 | 官方 DSH rightbar 的 per-tool dock tabs（每个 kind 一个编辑器标签页 `dsh-sidebar://rightbar/<kind>`，唯一宿主画布跟随激活标签页） | installed + enabled（2026-12-21 布局重构 LY-8；旧「默认 disabled」已取消） | `editorTab` | `editorTab`、`auxiliaryBar` |
| `plugin-manager` | 插件管理 | DSH Plugins 管理面板 | installed + disabled | 启用时默认 `editorTab` | `editorTab`、`auxiliaryBar` |

> **已落地（2026-12-21，LY-8，提交 `bbd6a432`）**：`rightbar` 默认 `installed + enabled`、默认位置 `editorTab`（取消「默认不单独开启、靠清单开关」的旧默认；`surfaces.json` 覆盖规则按 §3.3 不变）；`scripts/workbench-surfaces/validate.mjs`、装配探针与本表已同步。
> **已落地（2026-12-21，TF-4，提交 `5b6003d6`）**：IDE 壳内 `rightbar` 的 kind 集合收口为 `guide`、`compaction-summary` 及审阅类等，`files`/`terminal`/`browser`/`text` 四个 kind 的类型与 UI 在 `isDshIdeShell()` 下不注册（独立 Desktop DSH 保留全部）；`rightbar` surface 的默认状态/位置不变，详见 §4.6 W-TF-1/W-TF-2。

**slot 枚举 v1（已确认）**：只保留语义槽位 `auxiliaryBar` 与 `editorTab`。

- `auxiliaryBar`：对应 Workbench 唯一的 AuxiliaryBarPart。它显示在主侧栏相反一侧并随 Workbench 布局切换，因此 surface 不写 `left/right`，不绑定左右位置。
- `editorTab`：编辑器标签页区域，允许多个 enabled surface 各自占一个页签共槽。
- 取消草案里的 `auxiliaryBar.right`、`auxiliaryBar.left` 与暂未使用的 `panel.bottom`；第一版不允许 surface 直接占用 stock Activity Bar / 左侧 Explorer Side Bar（那是 IDE 原生表面）；需要新增槽位时先改本契约并同步探针。
- **同槽规则（已确认）**：
  - `editorTab`：允许多个 enabled surface 共槽（各自页签）。
  - `auxiliaryBar`：最多允许一个 enabled surface；用户清单校验发现多个时 fail-closed，并明确列出冲突 id。
  - 多会话并行（若做）属于 `conversation` surface 内部能力（DSH 内部页签/分屏等），不是通过挂载多个 `conversation` surface 实现。

### 3.2 `surface.json` 描述字段

目录约定：`packages/workbench/src/vs/dsh/surfaces/<id>/surface.json` + 入口模块（入口由构建解析进 workbench 产物）。

```jsonc
{
  "schema": 1,
  "id": "conversation",
  "displayName": "会话",
  "entry": "./index",
  "allowedSlots": ["auxiliaryBar", "editorTab"],
  "defaultSlot": "auxiliaryBar",
  "requires": ["dshSurface", "dshConnection"],
  "surfaceDependencies": []
}
```

- 所有内置 surface 的 `surface.json` 在构建期收集成内置目录；运行时装配根只按目录 id 组装，**用户清单不能引入安装包外的新代码**。
- `entry` 为相对目录的入口模块；`requires` 为 Workbench 核心服务名（闭集，由装配根校验）；`surfaceDependencies` 引用其他 surface id，须无环且被依赖方已 installed。
- 未知字段报错（schema v1 严格校验）；后续新增字段需提升 schema 版本或扩 current schema 并更新探针。

### 3.3 用户覆盖清单 `surfaces.json`（已确认）

- 路径：`<用户数据目录>/dsh-ide/surfaces.json`（JSONC，允许注释）；文件可选，缺失=全部使用内置默认。
- 合并语义：按 `surfaces.<id>` 逐项覆盖；未写字段继承内置默认。示例：

```jsonc
{
  "schema": 1,
  "surfaces": {
    "conversation": { "enabled": true, "slot": "auxiliaryBar" },
    "rightbar": { "installed": true, "enabled": false }
  }
}
```

- **三态（已确认）**：
  - **不装**：`installed: false` → 不加载该 surface 入口，不注册其视图/编辑器/命令；依赖它的 surface 校验失败（fail-closed）。
  - **装上但关闭**：`installed: true, enabled: false` → 只登记在内置/用户目录，不创建容器、不恢复页签/状态、不开放可执行入口；旧命令/入口被调用时明确提示「该 surface 已在清单中禁用」，不静默成功、不自动启用。
  - **启用**：`installed: true, enabled: true`，且 `slot` 属于该 surface `allowedSlots` → 允许使用。**不新增 `openOnStartup` 字段**：`editorTab` 一律按需打开（命令或恢复页签，首次启动不自动弹出）；`auxiliaryBar` 在默认布局中显示当前 enabled surface，之后跟随布局持久化。
- **校验与失败策略（fail-closed，已确认）**：非法 JSONC、未知 `id`、未知 `slot`、`slot` 不在该 surface `allowedSlots`、`enabled:true` 但 `installed:false`、缺失/禁用依赖、依赖成环、schema 版本不符、`auxiliaryBar` 存在多个 enabled surface → 启动时**Workbench/IDE 正常打开（Explorer/Editor/Terminal 可用），但所有 DSH surface 一律不装配**，弹阻塞式错误提示写明「文件路径 + 出错条目 + 原因」（可提供“打开清单”操作）；不静默回退内置默认、不半装配；修正后重启恢复。文件缺失或合法空覆盖沿用内置默认。
- 改清单**重启生效**；第一版不做热重载、不做设置 UI。
- 打开清单命令：**`dsh.surfaces.openManifest`（已定稿）**。已有用户数据目录下的 `surfaces.json`（无论合法还是当前非法）直接在编辑器页签打开；文件不存在则创建最小覆盖文件再打开：

```jsonc
{
  // DSH-IDE surface 清单（按需覆盖内置默认；保存后重启窗口生效）
  "schema": 1,
  "surfaces": {}
}
```

  不把全部内置默认快照进去；保存后重启窗口生效；v1 不热重载、不自动重启。

### 3.4 生命周期、错误隔离与状态保存（已确认）

- **启动顺序（懒启动）**：加载内置目录 → 读取/合并/校验用户清单（非法按 §3.3 的“零 DSH surface”处理）→ 依赖拓扑排序 → 只有当第一个 enabled DSH surface 真正挂载时，才按需初始化 `DshSurfaceService` 与 DSH 前端 runtime。**清单没有任何启用 surface 时，DSH-IDE 是正常纯 IDE（Explorer/Editor/Terminal 可用），`DshSurfaceService` 与 DSH 前端 runtime 完全不启动**。`conversation` 因启动可见而随窗口启动；`settings` / `rightbar` / `plugin-manager` 只在用户打开时启动。
- surface 状态：`registered → mounting → active ↔ parked → disposed`；禁用/不装只在启动装配时生效，不在会话中途卸载。
- 保留现有窗口级画布语义：`conversation`（main + sidebar canvases）在布局变化/重挂时**park 而不销毁 DSH React 子树**，重新挂载不触发 remount（沿用 `DshSurfaceService` 的 `mount*Canvas/park*Canvas` 契约）；其他 surface 采用同样“宿主容器可重建、surface 运行时按需保持”的原则。
- 错误隔离：单个 surface 挂载/初始化失败只让该 surface 显示错误态（可重试），不得拖垮 Workbench 或其他 surface；DSH 整体 boot 失败保持 `DshSurfaceService` 的 `Error` 状态 + 重试/打开入口，不退回 stock Chat 界面、不静默空白。
- 布局根：Workbench 拥有整窗外壳/Part 几何；surface 容器是真正布局根（container query / ResizeObserver / CSS 变量）；DSH 盒内部列/栏由 DSH 管；禁止把 DSH 树 portal 到隐藏宿主；浮层只走窗口级 floating portal root。
- 持久化：**保留既有 persisted view/editor id 不变**，避免已有布局/编辑器状态失效：`workbench.panel.chat.view.copilot`、`workbench.panel.chat`、`workbench.editor.dshSettings`、`workbench.editor.dshSidebar`、`dsh-sidebar://rightbar/<kind>`、`dsh-settings://**`。新增 surface 自有存储键统一前缀 `dsh.surface.<id>.`；禁止把 manifest 解析结果写回用户清单。
- 命令/贡献点：surface 的视图/编辑器注册仍走 Workbench 既有注册表；禁用/不装时不得留下半注册的命令/视图，旧入口调用按 §3.3 给出明确提示；所有命令/设置/键位变化进 §4 评审表。
- **已落地（2026-12-21，TF-4/TF-5/TF-10，提交 `5b6003d6`）**：新增浏览器编辑器资源 `dsh-browser://<uuid>`（`DshBrowserEditorInput`，序列化 `{url,title}`，每个标签独立资源 id；同 URL 复用由 `workbench.action.browser.open` 的 `browserUrlKey` 规则完成，`matches` 不按 URL 合并）；新增文档预览输入 `workbench.input.dshDocPreview`（`workbench.editor.dshDocPreview`，序列化 `{resource, kind: 'pdf'|'office'|'excel'|'html'}`，按资源扩展名推导 kind）；既有 `workbench.editor.dshSidebar`、`dsh-sidebar://rightbar/<kind>`、`dsh-sidebar://**` 不改名；IDE 壳内被移除 kind（`files`/`terminal`/`browser`/`text`）的旧持久化页签恢复为 `guide`（`getOrCreate()`），不打开空宿主。

### 3.5 默认产品布局映射（WB-Q23=A，已确认）

| Workbench 区域 | 默认内容 | 说明 |
|---|---|---|
| Activity Bar + 左 Side Bar | stock Activity Bar + Explorer | 左侧归 IDE 原生；DSH 盒不占左栏 |
| Editor | 编辑器组（欢迎页/文件编辑器/按需打开的 Settings/rightbar 等） | Settings 按需作为编辑器页打开，不自动弹出 |
| 底部 Panel | Terminal（默认收起） | 入口保留，点开即用 |
| 右侧 Auxiliary Bar（全高） | `conversation`（enabled，slot `auxiliaryBar`） | Conversation 常驻；DSH 壳（AppFrame）只有两列：左「对话」+ 右「主侧栏（`ui-sidebar`：会话列表 / 新会话 / 插件 / 自动化任务 / 代码评审 / SSH / 更多）」；主侧栏折叠为 56px rail（只品牌标），自动折叠 1024 / 抽屉 768（从右进出）/ 宽度拖拽镜像 / `dsh.layout.widths` 保留 |
| `rightbar` | installed + enabled（`editorTab`） | 右侧栏离开 AuxBar，只活在 Workbench 编辑器标签页：每 kind 一个 `dsh-sidebar://rightbar/<kind>`（单例/reveal/关闭=收起 kind/并排分屏/重启恢复）；未开任何页签时画布挂在零盒停放容器（不销毁）。入口：页头 utilities 的罗盘 `StartLauncherButton` 打开引导页；F1 `DSH: Open Rightbar` 保留 |
| `plugin-manager` | installed + disabled | 默认不额外开启，避免重复界面；用户改清单并重启后可启用（启用时默认 slot `editorTab`） |
| 其他持久化 | 沿用 Workbench 布局持久化与 `dsh-window-restore` 语义 | 首次启动/重置时用此预设 |

> **已落地（2026-12-21，LY-1/LY-2/LY-3/LY-4/LY-5/LY-7/LY-8，提交 `bbd6a432`；记录 [`../方案/26-布局重构记录.md`](../方案/26-布局重构记录.md)）**：`conversation` surface 的 DSH 壳（AppFrame）已是**两列：对话 ｜ 右列主侧栏（`ui-sidebar`，in-tree 第 15 分叉包）**，无右侧栏内联列/右侧把手/内联回退；右侧栏（`ui-sidebar-right`）离开 AuxBar，只作为 Workbench 编辑器标签页存在；`rightbar` 默认 `installed+enabled`（`editorTab`）；页头角落按钮（`conversation.session.header.corner`，`data-main-sidebar-expand`）改绑主侧栏开合，罗盘 `StartLauncherButton`（`conversation.session.header.utilities`）打开引导页标签页。主侧栏入口只留角落按钮（logo 行 ◧ 与 rail 展开按钮已删；`Ctrl+B`/`sidebar.left.toggle`/`dsh.toggleSidebar` 保留）。
> **已落地（2026-12-21，TF-1–TF-12，提交 `5b6003d6`，记录 [`../方案/28-工具面融合记录.md`](../方案/28-工具面融合记录.md)）**：`conversation` 两列布局与右列主侧栏不变；罗盘直接打开/激活 `guide`「开始」标签页（不再弹卡片）；「开始」页「工作区文件」「新建终端」「浏览器」按钮分别改接 IDE Explorer / IDE 终端 / IDE 浏览器；IDE 壳内删除 `files`/`terminal`/`browser`/`text` 右栏页；DSH 浏览器与文件查看器重写进 Workbench 原生编辑器（详见 §4.6）。

---

## 4. 行为变化评审表（WB-Q29 第 3 项；WB-Q14/Q6/Q24/Q22，已确认 v1.0）

> 规则：任何会改变用户可见行为、命令 id、菜单/快捷键、设置键、视图 id 或持久化格式的改动，必须先在本表登记一行（含替代/迁移与波次），再实施。下表为 **v1.0 已确认已知行**；完整机器清单（stock AI 贡献点全集 + DSH 命令/设置/键位）在契约落地/波 0 用 diff 工具生成并追加，不得漏项。

| # | 领域 / 现有行为 | 目标行为 | 影响的外部契约 | 替代 / 迁移 | 波次 |
|---|---|---|---|---|---|
| 1 | stock Chat/AI 栈：Chat、Chat Sessions、Inline Chat、Agent Host Connections、Chat Entitlement、自带 AI provider、Copilot 内建入口/扩展/命令/菜单/设置 | 全部剥离，不留死代码、不留第二套 AI 界面 | 被删的 stock 命令、视图、设置、键位、菜单项（波 1 机器清单逐条列） | 统一由 DSH surfaces（`conversation` 等）承接；「加入当前 DSH 会话」承接编辑器/终端/诊断入口；stock AI 命令直接删除 | 波 1 删除；波 4 收尾复核 |
| 2 | 编辑器 Tab 幽灵补全（inline completions 通用承载机制 + 当前薄管线） | 保留通用承载机制（显示/接受/取消/撤销重做语义），**大改特改现有实现、不推倒重写**；若无需额外薄管线层直接去掉，让现有机制直接接 DSH Tab 调用 | `dsh.editor.tabCompletion.enabled`、`dsh.editor.tabCompletion.allowMultiline` 保留；stock provider 入口删掉 | DSH Tab 模型槽走单次 `ctx.llm`；渲染/接受/取消不变 | 波 4 |
| 3 | 独立 Inline Edit 浮窗（`dsh.inlineEdit` 命令、`DshInlineEditWidget`、选区 "Inline Edit" 按钮） | 退场；删除旧命令/菜单/按钮/组件，**不保留旧别名**；选区统一接入「加入当前 DSH 会话」 | `dsh.inlineEdit`、`DshInlineEditWidget` 相关命令/菜单/选区按钮全部删除 | 由新增统一「加入当前 DSH 会话」命令承接（命令 id 于波 4 定稿并登记）；不保留旧别名 | 波 4 |
| 4 | 终端 Cmd+K 提示条（`dsh.terminalGenerate`） | 退场；删除旧命令/菜单/提示条，**不保留旧别名**；终端内容统一接入「加入当前 DSH 会话」 | `dsh.terminalGenerate` 及其菜单/命令全部删除 | 由统一「加入当前 DSH 会话」命令承接（如仍保留单次生成语义则无独立浮窗并单独登记） | 波 4 |
| 5 | 添加到对话/选区附加：`dsh.sendSelection` / `sendFile` / `sendFolder` / `sendDiagnostics` / `sendDiff` / `sendTerminal` / `sendSelectionFromSearch`；选区当前为文件 Chip + Quote 双胶囊 | 新增统一「加入当前 DSH 会话」命令承接编辑器/终端/诊断/选区等入口；原 `send*` 命令 id 保留（行为按统一交互调整）；选区附加改为**一个带行号的引用**（DEF-24），不再双胶囊 | 新增统一命令（id 波 4 定稿）；上述 `send*` 命令行为调整；选区形态变化 | 沿用 `dshCompose` 发送链；只改选区组合与呈现；统一命令 id 与旧 `inlineEdit`/`terminalGenerate` 不保留别名一并登记 | 波 4（与 #3/#4 一起） |
| 6 | 单次生成：Fix（`dsh.fixWithSession`）/ 提交信息等当前带独立浮窗 | 仍走 `ctx.llm` 单次生成但无独立浮窗；入口归并到统一交互。`dsh.fixWithSession` 若仍保留单次修复语义则**保留 id，仅去掉独立浮窗**；若改由统一入口替代，先改本契约再实现 | `dsh.fixWithSession` 保留 id（单次修复语义下）；独立浮窗退场 | 无独立浮窗；结果通过统一入口/通知/会话承接 | 波 4 |
| 7 | surface 与布局相关命令：`dsh.toggleChat`、`dsh.openSettings`、`dsh.openSidebar`、`dsh.launchHarness`、`dsh.focusHarness`、`dsh.connection.reconnect`、`dsh.acceptProposedDiff` / `dsh.rejectProposedDiff` / `dsh.listProposedDiffs` | 命令 id 保留；默认可见性/位置随 WB-Q22/Q23 清单与默认布局变化（如 Settings 不再默认弹出、rightbar 默认不单独开）；新增 `dsh.surfaces.openManifest`（已定稿） | 命令 id/键位保留；默认布局变化写入评审表；新命令已登记 | 装配根 + surface 清单；`dsh.surfaces.openManifest` 按 §3.3 打开已有清单或创建最小覆盖文件后打开；保存后重启生效，v1 无热重载 | 波 1–2 |
| 8 | 设置键：`dsh.hostBaseUrl`、`dsh.editor.tabCompletion.*` | 保留；stock AI 相关设置随 #1 删除（波 1 机器 diff 逐条列出） | 设置键保留/删除清单 | 无（保留项不改键名/default 语义） | 波 1/4 |
| 9 | 快捷键 / `when` 键：现有 `dshProductKeybindings.ts` 与 stock AI 键位 | DSH 映射继续注册为 Workbench 命令；stock AI 键位随 #1 删除；冲突按 WB-Q15（输入框局部 scope 优先） | 完整 keybinding 表波 1 机器生成并对照评审 | Workbench `IKeybindingService` 唯一全局派发 | 波 1/4 |
| 10 | 持久化 view/editor id（§3.4 列出的 chat/chat container/dshSettings/dshSidebar/rightbar kind/settings scheme） | **不改名、不改格式**；已有用户布局不失效 | 所有 persisted id | 既有 id 全量保留；新 surface 用新前缀 | 全波次 |

### 4.1 波 1 行为变化登记（2026-12-19，实现落地）

| # | 领域 / 现有行为 | 目标行为 | 影响的外部契约 | 替代 / 迁移 | 波次 |
|---|---|---|---|---|---|
| W1-1 | stock Chat / Chat Sessions / Inline Chat / Agent Host Connections / Chat Entitlement / Copilot 状态栏入口 | 从 Workbench 入口清单移除：`workbench.common.main.ts` 注释 `chatEntitlementService`、`agentHostConnectionsService`、`chat.shared.contribution`、`chat.contribution`、`chatSessions.contribution`、`chatContext.contribution`；`workbench.desktop.main.ts:188` 注释 chat electron contribution；`extensionHost.contribution.ts` 注释 14 个 stock AI mainThread 参与者（languageModels/chatAgents2/chatCodeMapper/languageModelTools/aiRelatedInformation/aiEmbeddingVector/aiSettingsSearch/chatContext/chatDebug/chatStatus/chatInputNotification/chatOutputRenderer/chatSessions）；`desktop.main.ts` 注释 agentHostService/remoteAgentHostService | stock AI 的 Chat 视图、命令（`workbench.action.chat.*`、`chatEditing.*`）、菜单、设置键（`chat.*`、`chat.editing.*`、`chat.checkpoints.*` 等）、键位、扩展点（`chatSessions`/`chatContext` 注册与处理）不再随入口加载；DSH 入口与 C1/C2/C3 不变 | DSH surfaces（`conversation`/`settings`/`rightbar`/`plugin-manager`）承接；DSH `conversation` 保留 `workbench.panel.chat` / `workbench.panel.chat.view.copilot` persisted id；stock 类型/常量文件保留为 dormant 代码，后续波清理 | 波 1 删除入口；波 4 收尾 |
| W1-2 | 编辑器 Tab 幽灵补全的 Copilot 语言状态栏 | 只移除 `inlineCompletionLanguageStatusBarContribution` 的 import 与注册；`InlineCompletionSchemaContribution` 与通用 inline completions 承载机制保留 | Copilot `$(copilot)` 状态栏项消失；`dsh.editor.tabCompletion.*` 设置与通用补全 API 不变 | 波 4 重接 DSH Tab 模型槽；本波不改渲染/接受/取消机制 | 波 1 移除状态栏；波 4 重接 |
| W1-3 | stock AI 单例 provider 仍被非 chat 贡献/API 注入 | 新增 DSH 所有 `contrib/dsh/browser/stubs/stockAiNullServices.ts`，注册 30 个 inert null/compat DI token（chatEntitlement、chatWidget、IChatService、chatAgent、languageModels、languageModelTools、contextPick、agentHostConnections、chatSessions、chatContext、chatEditing、codeMapper、responseFileChanges、outputRenderer、statusItem、pluginGit、agentHostEnablement/Resource/Service、agentPlugin、chatCodeBlockContextProvider、chatDebug、chatInputNotification、chatSpeechToText、chatUtilityModel、customizationHarness、IPromptsService、languageModelIgnoredFiles、pluginInstall、remoteAgentHost）；全部 `InstantiationType.Lazy`，`createDecorator` id 与上游一致 | 非 chat 贡献（preferences/settings、extensions、accessibility、terminal hints、SCM、notebook、tasks、issueReporter、developerActions 等）注入这些 token 不再抛 DI 错；这些 token 不执行任何 AI 逻辑 | 后续波按实际消费者逐个清理并删除对应 stub | 波 1 临时兼容；后续波收口 |
| W1-4 | DSH 四个 surface 的注册时机 | 新增 `vs/dsh/assembly`（surfaceCatalog/surfaceManifest/surfaceAssembly/surfaceAssemblyService/surfaceManifestAction/entry）；`workbench.desktop.main.ts` 末尾唯一已登记 HOOK `import '../dsh/assembly/entry.js'`；`dsh.contribution.ts` 移除 hosts/views/layout/statusbar 的静态 import，由 surface 入口动态加载；`dshSurface.contribution.ts` 注册从 `Eager` 改为 `Lazy` | 新增用户清单 `<userData>/dsh-ide/surfaces.json`（schema 1；overrides `installed`/`enabled`/`slot`）；新增命令 `dsh.surfaces.openManifest`（打开已有或创建最小覆盖后打开）；`dsh.toggleChat`/`dsh.toggleSidebar` 动作由 conversation surface 入口注册（命令 id 不变） | 装配根 fail-closed：非法清单弹阻塞错误（文件/条目/原因）且全部 DSH surface 不装配；零启用 surface 不实例化 DSH runtime；slot v1 仅 `auxiliaryBar`（最多 1 enabled，冲突列出 id）/`editorTab`（多 enabled） | 波 1 起；波 2 布局根再调 |
| W1-5 | stock 渲染入口对 vs/dsh 的引用 | 边界扫描器新增 `ENTRY_HOOK_ALLOWLIST`（精确 file+specifier，仅 `workbench.desktop.main.ts` → `../dsh/assembly/entry.js`）；`scripts/probe-workbench-boundary.test.mjs` 增 2 个 HOOK 用例（共 13）；`scripts/gen-ledgers.mjs` 记录 `entryHookAllowlist` | 所有其它 stock 文件（含 `contrib/dsh`）对 `vs/dsh` 的 import 仍违规；`CODE_HOOK_ALLOWLIST` 保持空 | 新增 `probe-workbench-surface-assembly.test.mjs`、`probe-dsh-shell-assets.test.mjs`、`probe-workbench-authority.test.mjs` 均入 `dsh:quality` 与 `probe-groups`/ledgers | 波 1 |

| 11 | surface 装配与用户清单（新增 v1 契约） | 4 个默认 surface 按 §3.1/§3.5 映射；非法清单时 IDE 正常打开但所有 DSH surface 不装配并阻塞报错；零启用 surface 不启动 DSH 前端 runtime；`auxiliaryBar` 单槽互斥；三态与按需打开规则按 §3.3 | 新增 `surfaces.json` schema v1 与 `dsh.surfaces.openManifest`（#7） | 内置默认 + `<用户数据目录>/dsh-ide/surfaces.json` 覆盖；重启生效 | 波 1–2 |

### 4.2 波 2 行为变化登记（2026-12-20，实现落地）

| # | 领域 / 现有行为 | 目标行为 | 影响的外部契约 | 替代 / 迁移 | 波次 |
|---|---|---|---|---|---|
| W2-1 | DSH 表面挂载根（旧：AuxBar ViewPane 内自建 main/sidebar 画布 + 1024×768 停车宿主 + 一次加宽） | AuxBar ViewPane 只承载单一 `.dsh-surface-host`；AppFrame 恢复上游 grid 并用自身 ResizeObserver 量宿主盒真实宽高（`setViewportWidth`）；`parkSurfaceHost` 零盒隐藏；`main/sidebar` 画布 API 删除；block 名由宿主子树 + rightbar 画布 MutationObserver 发布 | `IDshSurfaceService` 删 `getMainCanvas/getSidebarCanvas/mountMainCanvas/parkMainCanvas/mountSidebarCanvas/parkSidebarCanvas`，新增 `getSurfaceHost/mountSurfaceHost/parkSurfaceHost`；`onDidChangeCanvases` 语义收窄 | 仅 rightbar 经 `createPortal` 进入 IDE 编辑器页签画布（`data-dsh-canvas-slot="rightbar"`）；无假视口/无停车尺寸 | 波 2 |
| W2-2 | AuxBar 内分栏 / Sash / 布局调度（旧 `DshChatViewPane` 自建 split、`dshViewLayoutContribution` 调度 resize、`dshToggleSidebar` resizePart 加宽） | ViewPane 变薄（只 mount/park）；`dshSidebarLayout` 只保留 360/120 下限；`dshToggleSidebar` 打开 Chat 视图并转发官方 `sidebar.left.toggle`；`dsh.toggleChat` 不变 | 无设置键/命令 id 改名；`DSH_CHAT_MIN_WIDTH/HEIGHT` 常量保留 | 布局由 DSH AppFrame 在宿主盒内负责；G14 orientation 下限保留 | 波 2 |
| W2-3 | 默认布局（WB-Q23） | AuxBar 默认 `visibleInWorkspace`；Terminal panel 默认折叠；conversation=installed+enabled(auxiliaryBar)；settings=installed+enabled(editorTab)；rightbar/plugin-manager=installed+disabled(editorTab) | 新增默认设置值 `workbench.secondarySideBar.defaultVisibility=visibleInWorkspace`；surface 清单 schema 1 不变 | 用户可在清单显式启用 rightbar；旧工作区已保存的布局状态仍优先 | 波 2 |
| W2-4 | 右侧栏面板在 IDE 编辑器页签中的 chrome | SidebarRight 在 IDE 壳内给 `DockLayout` 传 `hideStrip={isDshIdeShell()}`；空 pane 的 `TabPanel` 同样不再渲染嵌套 dockkit strip；`dsh-ide:rightbar-dispose` 折叠官方 rightbar；官方自行展开时 AppFrame 派发 `dsh-ide:rightbar-open` | 新增内部事件 `dsh-ide:rightbar-open` / `dsh-ide:rightbar-dispose`（窗口 CustomEvent，无协议变化） | IDE 编辑器页签是唯一 tab chrome；`ui-sidebar-right`/`ui-dockkit` 各增 1 个 overlay patch | 波 2 |
| W2-5 | Settings 编辑器隐藏（DEF-29） | 隐藏时 `stopHosting(true)` 释放宿主/监听/循环并向 Host 请求关闭；重新可见时重置 `closingFromEditor` 并重新 startHosting | 无外部契约变化 | 与 DSH 官方 Settings 面板关闭事件对齐 | 波 2 |
| W2-6 | Session panel 探针强制零宽（DEF-18） | 撤回 `[data-session-panel-probe] { width: 0 !important }`，不再人为压零宽；只保留 rightbar 画布与 floating portal 规则 | 无 | 由 DSH 自身布局/可见性决定 | 波 2 |
| W2-7 | 主题 token 覆盖 | ui-layout ThemePresenter 新增 `mirrorRoots()`：DSH 主题 inline `--*`、`data-ds-dark-theme`、theme-source/colorScheme 镜像到 `__DSH_IDE_THEME__.getRoots()`（宿主盒 + rightbar 画布 + floating/adopted/orphans） | 无外部契约变化；主题仍只经 `__DSH_IDE_THEME__` 根写入 | 浮动/body portal 主题路径保留（DEF-04/06/20） | 波 2 |
| W2-8 | 本地 `vscode-file:` 资产经 DSH fetch 桥 | 仅 workbench 文档路径（`extractWorkbenchPath` 命中）转发到 Host；普通本地文件（如 in-tree `lib-manifest.json`）保持由 Electron vscode-file 处理器读取 | 无协议变化；`rewriteDshFetchTarget` 行为收窄 | 修复 Host `fallback:true` 下本地资产 404 导致 boot 中止 | 波 2 |

### 4.3 波 3 行为变化登记（2026-12-20，实现落地）

| # | 领域 / 现有行为 | 目标行为 | 影响的外部契约 | 替代 / 迁移 | 波次 |
|---|---|---|---|---|---|
| W3-1 | M5 `30-catalog-ui.ts` 的设置页 React/DOM 组件（`DshIdeSettingsSection` / `DshStartupWindowRow` / `DshEditorAiSettingsRow` / `EditorHeroOption` / `DshIdeSettingsIcon`）内联在 Host catalog | 纯 React/DOM 组件迁入 Workbench `settings` surface（`vs/dsh/surfaces/settings/browser/settingsSectionUi.ts`，canonical 源）；Host catalog 的 `30-catalog-ui.ts` 只保留 `EditorMenuIcon` 注册壳 | 无命令 id / 设置键 / 路由 / C4 变化；`settings.section`、`settings.section.icon`、`conversation.hero.options` 注册与文案键不变 | `build-catalog-client.mjs` 构建期把 canonical 源嵌入 catalog 单文件 IIFE（单副本，Desktop 与 IDE 共用一份源）；Workbench 侧新增 `settings/browser/dshIdeNls.ts` 文案镜像（与 Host `10-i18n.ts` 键集一致） | 波 3 |
| W3-2 | M5 `40-composer.ts` 的 composer DOM 辅助（`COMPOSER_SELECTOR`/`visibleComposer`/`writeComposer`/`withMentionLineFragment`/`formatFileMention`/`pathBasename`/`normalizeFsPath`/`resolveMentionPath`）内联在 Host catalog | 纯 DOM 辅助迁入 Workbench `conversation` surface（`vs/dsh/surfaces/conversation/browser/composerDom.ts`，canonical 源）；Host `40-composer.ts` 只保留 `sleep`、`resolveComposerBinding`/`resolveSessionInput` 与桥接壳 | 无 C1/C2/C3/C4 变化；`@mention` / `#L` 格式不变 | 同一 canonical 源在 catalog 构建期嵌入（单副本）；`60-bridge-apply.ts` 组合根不搬（留波 5 条件评估） | 波 3 |
| W3-3 | M5 `50-face-dnd.ts` 的 IDE MIME DnD adapter 由 Host catalog 的 `installBridge` 安装 | adapter 迁入 Workbench `conversation` surface（`vs/dsh/surfaces/conversation/browser/ideMimeDnd.ts` + `dshConversationDndContribution.ts`，`AfterRestored` 注册）；IDE 内由 conversation surface 安装并在卸载时 dispose；Desktop DSH 仍由 catalog 安装嵌入的同一份源 | 无 MIME 名称 / 投递语义 / C4 字段变化；`dsh.ide.statPath` 在 IDE 内走 `ICommandService` 模块内调用（不经 C2），Desktop 仍经既有 C2 | `60-bridge-apply.ts` 仅在 `!isEmbeddedInDshIde()` 时安装 catalog adapter（防双监听）；`dsh.ide.statPath` 结果形状与 `dsh.ide.bus` 一致 | 波 3 |
| W3-4 | 四个 surface 入口 `activate()` 返回 `void`，装配服务只记录加载失败 | 每个入口 `activate()` 返回 disposer；`IDshSurfaceAssemblyService.disposeSurface(id)` 可单独释放（幂等）且 `dispose()` 释放全部；conversation 释放 actions + DnD adapter，settings/rightbar 释放 pane/serializer/action 注册，plugin-manager 释放 action | 新增内部服务方法 `disposeSurface`（非 C1–C4 通道）；命令 id / persisted id / manifest schema 1 不变 | 既有入口与清单不变；`scripts/probe-workbench-wave3-migration.test.mjs` 覆盖入口契约与 DnD 实测 | 波 3 |
| W3-5 | 路由常量（`LAUNCH_ROUTE`/`STARTUP_ROUTE`/`EDITOR_AI_ROUTE`/`DSH_IDE_BUS_ROUTE`）在 catalog 源手写，无构建期对账 | 保持运行时 C1 表 `dshProtocol.ts` 为唯一真源；`build-catalog-client.mjs` 在每次构建时把 catalog 源的四个路由字面量与 `DSH_SESSION` 逐项比对（fail-closed），漂移即构建失败 | 无运行时路由变化 | 仅构建期校验，不新增运行时表/生成物 | 波 3 |
| W3-6 | 设置页/rightbar 面在 surface 禁用后仍可能保留已注册的 editor pane/serializer/action | 入口 disposer 释放这些注册；默认 disabled 的 rightbar/plugin-manager 行为不变 | 无外部契约变化 | `dshSettings.contribution.ts` / `dshSidebar.contribution.ts` 导出 `disposeDshSettingsSurface()` / `disposeDshRightbarSurface()` | 波 3 |

---

### 4.4 波 4 行为变化登记（2026-12-20，开工登记；实现后已回填：W4-1…W4-6 与 §2.4 波 4 补全一致）

| # | 领域 / 现有行为 | 目标行为 | 影响的外部契约 | 替代 / 迁移 | 波次 |
|---|---|---|---|---|---|
| W4-1 | 独立 Inline Edit 浮窗（dsh.inlineEdit、DshInlineEditWidget、选区 Inline Edit 按钮、dshInlineEdit.css）与终端 Cmd+K 提示条（dsh.terminalGenerate 命令/菜单/QuickInput 提示） | 全部退场：删除命令、菜单、选区按钮、组件与 CSS；不保留旧别名；dsh.fixWithSession 保留 id 但改为单次 ctx.llm + 通知承接（无独立浮窗）；dsh.suggestAtCursor 保留 | dsh.inlineEdit、dsh.terminalGenerate 不再注册；DshInlineEditWidget 删除；dsh.fixWithSession id 与单次修复语义保留；Ctrl/Cmd+Shift+K 从旧 Inline Edit 改为统一命令 | 新增统一命令 dsh.addToSession（「加入当前 DSH 会话」）承接；原 send* id 保留并按统一交互调整；dsh.sendSelectionFromSearch 的匹配附加改为单引用 | 波 4 |
| W4-2 | 选区附加 = 文件 Chip + Quote 双胶囊（attachSelection 带 text/summary） | 选区附加改为一个带行号的引用：addFileReference({path,lineStart,lineEnd}) → @path#Lx-Ly + label `base (x-y)`，不插 Quote；dsh.sendSelection、dsh.sendSelectionFromSearch、dsh.toggleChat 选区路径、选区浮条按钮共用 | attachSelection C4 保留（原子 Chip+Quote 供 Diagnostics/Diff/Terminal 等有文本的 named quote）；选区不再产生 QuoteNode；send* id 保留 | attachSelectionIntoDsh 改走 tryAtomicAttachSelection 的 chip-only 请求（busy 重试/排队保持）；Diagnostics/Diff/Terminal 形态不变 | 波 4 |
| W4-3 | 编辑器 AI 设置两槽：Tab 补全 / Inline Edit；文案称 Fix 与终端生成复用 Inline Edit | 第二个槽改为通用「单次生成」槽（Fix 等单次 ctx.llm 生成复用）；文案/标签/提示更新；持久化与 wire 键 inlineEdit 保留以兼容既有设置文件 | dsh.editor.tabCompletion.enabled/allowMultiline 保留；/dsh-ide/editor-ai 两槽形状与 inlineEdit 键不变（不迁移、不改名） | dshIdeNls.ts 与 Host 10-i18n.ts 同步改文案；设置行 data-dsh-ide-editor-ai-slot 仍为 tab/inlineEdit | 波 4 |
| W4-4 | 编辑器 AI 可用性只看 __DSH_IDE__.complete 存在（DEF-30）；GET 设置失败被当作未设置并写回默认（DEF-27）；complete() 裸 Error 无 typed code | complete 走 typed 错误码（llm-unavailable / no-model / empty-prompt / stream-error / aborted / slots-unavailable）；GET 设置失败直接报 slots-unavailable，不回退默认、不 POST 覆盖；只有 GET 成功且槽为空才用目录默认并 lazy 持久化；Workbench 以 DshEditorAiError.code 判定，Tab 不再以假就绪门控静默吞错，Fix 显示真实原因 | 无新增 C4 字段/方法/事件；complete 错误对象增加 code 属性（同一 window 内 Error 透传）；IDshEditorAiService 为 Workbench 内部接口，可改 | 40-composer.ts 区分 slots-unavailable；dshEditorAiService.ts 包装 DshEditorAiError；Tab/Fix 改按错误码处理 | 波 4 |
| W4-5 | C4 错误态/超时/生命周期只有零散约定（ensureAttachReady 5s/8s、bus 5s、capability 15s、queueAttach 2min、__DSH_FILE_UPLOAD__ 安装后不恢复） | 在 21 §2.4 记录统一错误码/超时/取消/生命周期口径；dshNativeShell 保存并恢复 __DSH_FILE_UPLOAD__ 原值（dispose/failure 均恢复）；不新增 C4 成员 | 无 C1/C2/C3 变化；__DSH_FILE_UPLOAD__ 全局在 shell dispose 后恢复原状 | 新探针覆盖三手势（+→文件 / OS 落盘 / 粘贴文件）与上传钩恢复 | 波 4 |
| W4-6 | 性能/体积热点：Tab provider 为每个编辑器挂 content 监听且不移除；设置页无模型时 40×250ms 轮询；Inline Edit 组件/CSS 仍在 bundle | 单变量优化并记录前后数据：编辑器监听随编辑器 dispose 释放；设置页目录轮询改为有界退避（只重试目录、不重复 GET 设置）；删除 Inline Edit 组件/CSS 后的 bundle 字节对比 | 无用户可见契约变化；设置页行为仍会自动刷新目录 | 新探针钉生命周期；性能用同一脚本 3 轮中位数（不 --record） | 波 4 |

### 4.5 布局重构行为变化登记（2026-12-21 已落地并回填实测与提交号 `bbd6a432`）

> 来源：台账 §12 LY-1–LY-11；[`../archive/layout-refactor/25-布局重构方案.md`](../archive/layout-refactor/25-布局重构方案.md)；实测记录 [`../方案/26-布局重构记录.md`](../方案/26-布局重构记录.md)。以下各行均为**已实现**；自动化证据见 26 号与 `.build/opt/gates/layout-r4/`、`.build/opt/cdp/`；真机手动验收 open。

| # | 领域 / 现有行为 | 目标行为 | 影响的外部契约 | 替代 / 迁移 | 波次 |
|---|---|---|---|---|---|
| W-LY-1 | AppFrame 三列 grid（主侧栏 ｜ 对话 ｜ 右侧栏，右侧栏未开标签页时内联回退） | **已落地**：两列 grid（`minmax(0,1fr) cols.sidebar`），对话在左、右列主侧栏（`ui-sidebar` 分叉镜像到右侧）；删 rightbar 轨道/右侧把手/内联回退/`dsh-ide:rightbar-open` 派发；`sidebar` slot / `ILayout` / `layoutInfo.sidebar` 名称与语义不变，新增只读 `ILayout.sidebarCollapsed`；拖拽镜像 `setSidebar(base - dx)`、抽屉从右 `translateX(100%)`、自动折叠 1024 / 抽屉 768 / `narrowExpanded` / `centeredSidebar` / `dsh.layout.widths` 保留 | DSH client `ui-layout` 分叉文件：`AppFrame.tsx`、`AppFrame.module.css`、`columns.ts`、`service.ts`、`index.ts`；`ui-sidebar` 5 文件（`SidebarRoot.tsx/.module.css`、`HeaderLeadingControls.tsx`、`locales.ts`、`contract/slots.ts`） | 分叉登记 + 重封 client 基线（`client-overlays.json` 15 包 / 67 文件 = 56 patch + 7 fork + 4 delete）；`ui-sidebar` 由借用转 in-tree 分叉（14→15 包，`lib-manifest.json` 15 in-tree） | 布局重构（`bbd6a432`） |
| W-LY-2 | 主侧栏入口按钮：`SidebarRoot` logo 行 ◧（`data-sidebar-toggle`）与 rail 展开按钮 | **已落地**：移除 logo 行 ◧ 与 rail 展开按钮，折叠 rail 只留 `aria-hidden` 品牌标；主侧栏入口只保留 `conversation.session.header.corner` 按钮（原 `ExpandButton`，`data-main-sidebar-expand`，`hooks.sidebarCollapsed` + `toggleSidebar()`，tooltip/aria 用 `chrome.expandMain` / `chrome.expandMainAria` 8 语言）；`Ctrl+B`（2026-12-22 起归 `dsh.toggleSidebar` → DSH 原生 `sidebar.left.toggle`，stock `workbench.action.toggleSidebarVisibility` 的 Ctrl+B 默认由 `getDshKeyRemovals` 释放；见 LY-25）/`sidebar.left.toggle`/`dsh.toggleSidebar`；`HeaderLeadingControls` 去 macOS 展开按钮只留 Desktop 新建会话控件 | `data-sidebar-toggle` 不再渲染（源码/测试/新 overlay 0 残留）；角落按钮数据属性 `data-sidebar-right-expand` → `data-main-sidebar-expand` | `ILayout.sidebarCollapsed`（ui-layout `index.ts` 由 `resolveSidebarCollapsed(layoutInfo, sidebarOccupied)` 派生）；ExpandButton 不再依赖 sidebar-right per-session store | 布局重构（`bbd6a432`） |
| W-LY-3 | 右侧栏作为 `rightbar` surface，默认 disabled；旧 `dshSidebar` 编辑器/事件/画布桥（未开标签页时内联在 AuxBar） | **已落地**：`rightbar` 默认 installed+enabled（`editorTab`，`surfaceCatalog.ts` BUILTIN_DEFAULTS + `validate.mjs` + 装配探针同步）；每 kind 一个编辑器标签页 `dsh-sidebar://rightbar/<kind>`（单例/reveal、标题图标按 kind `getIcon()` + kind→codicon 兜底、可并排/拖分屏、关闭=收起 kind、重启恢复）；全窗口唯一宿主画布（`.dsh-rightbar-canvas`）常驻不注销，由当前激活 rightbar 页签承载，未开时挂零盒停放容器 `[data-dsh-rightbar-park]`；`IDshRightbarTabs`（kinds/open/close/park/subscribe）桥发布 kinds、镜像页签、防回环；~~`dshViewLayoutContribution` 820/880 窄窗滞回~~（2026-12-22 用户确认只保留 DSH 原生折叠，该滞回规则已整体删除，见台账 LY-25） | 保留 `workbench.editor.dshSidebar`、`dsh-sidebar://rightbar/<kind>`、`dsh-sidebar://**` 持久化 id（§3.4）；旧 `dsh-ide:rightbar-open/reveal/close/dispose` 事件链删除（新桥为 `__DSH_IDE_CANVAS__.rightbarTabs`） | `dshSidebar.contribution.ts`/`dshSidebarEditor*.ts`/`dshSidebarIds.ts`/`dshSurfaceService` rightbar 桥/`dshCanvasHost.css` 按新模型重写；新探针 `scripts/probe-dsh-rightbar-tabs.test.mjs`（5/5）；CDP `rightbar` 审计按新模型重写 | 布局重构（`bbd6a432`） |
| W-LY-4 | 右侧栏面板头两个按钮（全屏 `data-sidebar-right-mode`、折叠 `data-sidebar-right-toggle`）与 `autoFullscreen`（画布 <768 触发整幅全屏） | **已落地**：PanelChrome 两按钮与 `FullscreenGlyph`/`ExitFullscreenGlyph` 删除，只能经编辑器标签页自身 ✕ 关闭；`autoFullscreen`（viewportWidth < 768）与 fullscreen 语义取消（IDE 壳不调 `layout.openRightbar/closeRightbar`，host.autoFullscreen 恒 false）；`hideStrip={isDshIdeShell()}` 与空 pane 不渲染嵌套 strip 保留；service/stores 的 fullscreen 内部 API 保留仅为 Desktop 兼容 | `data-sidebar-right-mode` / `data-sidebar-right-toggle` 不再渲染（CDP rightbar 审计断言 = 0）；`syncPresentation/openRightbar(track, fullscreen)` 在 IDE 壳不再对外生效 | CDP `scripts/dsh-rightbar-audit.mjs` 按新模型重写（open/singleton/multi-kind/switch/close/park/reopen + chrome 断言 + 几何） | 布局重构（`bbd6a432`） |
| W-LY-5 | 对话页头罗盘入口（`StartLauncherButton` 分叉文件未注册）；F1 `DSH: Open Rightbar` | **已落地**：`StartLauncherButton` 注册到 `conversation.session.header.utilities`（id `sidebar-right-start-launcher`，order 0）→ 打开 `guide` kind 右侧栏标签页（卡片照旧：工作区文件/新建终端/搜索动态/浏览器/时间线/更多工具；点卡片开对应 kind 标签页；浏览器走 `__DSH_IDE__` `workbench.action.browser.open`）；F1 `DSH: Open Rightbar`（`DSH_OPEN_SIDEBAR_COMMAND_ID`）保留 | 新增对话页头 utilities 按钮（`StartLauncherButton`）；`DSH_OPEN_SIDEBAR_COMMAND_ID` 保留 | 罗盘只管右侧栏，角落按钮只管主侧栏 | 布局重构（`bbd6a432`） |

### 4.6 工具面融合行为变化登记（2026-12-21 拍板；已落地，提交 `5b6003d6`）

> 来源：台账 [`../笔记/重写决策台账.md`](../笔记/重写决策台账.md) **§13 TF-1–TF-29**；方案（已归档）[`../archive/tool-surface-fusion/27-工具面融合方案.md`](../archive/tool-surface-fusion/27-工具面融合方案.md)；施工提示词 [`../archive/tool-surface-fusion/开工提示词-工具面融合.md`](../archive/tool-surface-fusion/开工提示词-工具面融合.md)。以下各行为**已落地（2026-12-21，提交 `5b6003d6`）**；所有删除/改道仅限 IDE 壳内（`isDshIdeShell()`/IDE 桥门控），独立 Desktop DSH 保留原功能（§0.0 B1）。实测证据：`scripts/probe-tool-surface-{compass,browser,docpreview}.test.mjs`、`node scripts/dsh-opt-gates.mjs tf-final2` 18/18、CDP 六审计（`.build/opt/cdp/run-2026-12-21T10-39-43-729Z/raw/summary.json` ok=true）；记录 [`../方案/28-工具面融合记录.md`](../方案/28-工具面融合记录.md)。

| # | 领域 / 现有行为 | 目标行为 | 影响的外部契约 | 替代 / 迁移 | 波次 |
|---|---|---|---|---|---|
| W-TF-1 | 罗盘 `StartLauncherButton` 弹 `GuideLauncher` 卡片；`FIXED_GUIDE_KIND='files'` 固定置顶；`dsh-ide:open-start-launcher` 事件 | **已落地**：点罗盘直接打开/激活 `dsh-sidebar://rightbar/guide`「开始」标签页；删卡片态与事件；`FIXED_GUIDE_KIND` 随 `files` 收口调整/删除；「开始」页为唯一入口页 | DSH overlay（`ui-sidebar-right` 的 `StartLauncherButton`/`GuideLauncher`/`SidebarRight`/index）；不再派发 `dsh-ide:open-start-launcher` | 直接 `openTab('guide')`/激活已有；Desktop 保留原交互 | 工具面融合（已落地 5b6003d6） |
| W-TF-2 | IDE 壳右栏 `files`/`terminal` 页与按钮、快捷键；「开始」页「工作区文件」「新建终端」跳右栏 kind | **已落地**：IDE 壳内停用 DSH 右栏 `files`/`terminal` 类型与 UI；「开始」页两按钮分别落 IDE `workbench.view.explorer` 与 `dsh.ide.newTerminal`（`openIdeTerminal()`）；DSH Ctrl+P（`workspace.files`）/Ctrl+`（`terminal.new`）归还 IDE；删 `sidebar.right.tab.files.actions` 等 slot 与 `TerminalGuideEntry` 定制；Desktop 保留 | overlay `ui-sidebar-files`、`ui-sidebar-terminal`、`ui-sidebar-right`（guide）；键位 `workspace.files`/`terminal.new` 在 IDE 壳内不拦截；slot 声明与消费者清理登记 | TODO：`openIdeTerminal` 接到 Workbench `dsh.ide.newTerminal`；旧持久化 `files`/`terminal` 页签安全处理 | 工具面融合（已落地 5b6003d6） |
| W-TF-3 | IDE simple-browser（`simpleBrowser.view` webview 页面/`SimpleBrowserManager`/`SimpleBrowserView`）；`workbench.action.browser.open` 当前不可用（探针断言 false）；`debug-server-ready` 调用失败；死键位 `browserFocused` cluster | **已落地**：新增 Workbench 原生浏览器编辑器 `BrowserEditorInput`/`BrowserEditorPane`（`dsh-browser://<id>`，每标签独立原生 `<webview>`+工具栏，多标签/拖拽/分屏/关闭销毁 guest/标题同步）；注册 `workbench.action.browser.open` 统一入口（URL 或 `{ url, openToSide, reuseUrlFilter }` 风格参数；同 URL 激活/无 URL 标签选择或空白页；`viewColumn` 分屏）；`simpleBrowser.show`/`simpleBrowser.api.open`/externalUriOpener `simpleBrowser.open` 改薄转发壳；恢复 `debug-server-ready` `openIntegratedBrowser`；删除 simple-browser webview 页面/打包；死键位绑新命令；`probe-client-runtime` 断言更新 | 新增编辑器资源/命令/键位/打开规则；`simpleBrowser.*` 与 `simpleBrowser.open` externalUriOpener 兼容保留；slots/扩展打包清理；`probe-client-runtime.test.mjs:215-216` 更新；editorResolver 关联按施工登记 | TODO：Workbench 主进程/preload 浏览器桥与安全探针；`*.html` agentsWindow 默认关联复核 | 工具面融合（已落地 5b6003d6） |
| W-TF-4 | DSH 浏览器：IDE 壳走 iframe / Desktop 走 `dshDesktop.browser`；右栏 `browser` kind；聊天外链默认 `linkOpening='sidebar'`；开始页/URL 右键开右栏 browser | **已落地**：IDE 壳内移除 DSH `browser` kind/UI（Desktop 保留）；DSH 聊天外链（`ui-chat/apply.ts:310-316`）、开始页「浏览器」、URL 右键「在侧边栏打开」（`ui-open-in-app:187-196`）改走 `openIdeBrowser(url)` → `dsh.ide.openBrowser` → `workbench.action.browser.open`；IDE 壳内 `browser.new` 不拦截；无 iframe 残留/双入口 | 新增 `DSH_IDE_OPEN_BROWSER='dsh.ide.openBrowser'` 与 `openIdeBrowser`（`ui-primitives/ideBridge.ts`）；Workbench `dshCapabilities`/`dshCapabilityHandlers` 新增处理器（C4 既有 `__DSH_IDE__.request` 信封，不加第四通道）；overlay `ui-chat`/`ui-open-in-app`/`ui-sidebar-browser`/`ui-sidebar-right`；专用渲染端桥计划 `__DSH_IDE_BROWSER__`（不暴露 `dshDesktop`，具体名称/IPC 施工登记） | TODO：把 DSH Desktop `browser-guests.ts`/`preload-browser.ts` 机制移植进 Workbench 主进程/preload；`webviewTag: primary`；每工作区 partition、lease、权限/下载/导航限制、`window.open` 转新标签、owner 销毁 releaseAll；Desktop B1 保留 | 工具面融合（已落地 5b6003d6） |
| W-TF-5 | DSH 文件查看器 `ui-sidebar-documentpreview`（pdf/office/excel/html/markdown/image/source/code/text）依赖 DSH `workspaceFiles` 与 sessionId；IDE 仅有 Monaco/Markdown/图片预览 | **已落地**：把 PDF、Office、Excel、HTML 四类渲染器重写进 Workbench 原生编辑器（EditorPane 直接挂 DOM React 子树、非 iframe；重库懒加载；HTML 预览内部 `sandbox="allow-scripts"` iframe）；不移植 markdown/image/source/code/text；数据走 Workbench `IFileService`；Office 转换继续借 DSH Host `officeKit.render` 并新增 IDE→DSH Host 转换调用桥（不把 LibreOffice 打入 IDE 包）；editorResolver 关联 `.pdf`、`.doc/.docx/.ppt/.pptx`、`.xls/.xlsx`、可选 `.csv/.tsv`、`.html/.htm`；CSV/TSV 默认文本编辑器 +「用表格预览打开」；HTML 预览与文本编辑器共存 | 新增文档预览编辑器 id/序列化与关联（施工登记）；Workbench 依赖引入 pdfjs-dist/fortune-sheet/exceljs/xlsx/papaparse 等；新增 IDE→DSH Host Office 转换调用（按 04 §2 契约登记，不改 C1/C2 既有信封/闭集）；`IFileService` 数据访问 | TODO：跨模块 Office 转换桥的契约/错误码/取消/缓存；editorResolver 默认冲突逐项登记；懒加载体积/启动/内存实测 | 工具面融合（已落地 5b6003d6） |
| W-TF-6 | DSH 右栏 `text` 文件预览页；DSH 文件打开散落（`ui-skill:205-220`、`ui-deliverables/ReviewTab.tsx:152-156`、`ui-open-in-app` 文件/浮窗/目录菜单、`PreviewFrame` 内部链接等） | **已落地**：IDE 壳内 `ui-sidebar-documentpreview` 不注册 `text` kind/预览（overlay `isDshIdeShell()` 门控；Desktop 保留）；`compaction-summary` 摘要页与 `changes-review` 审阅页保留；DSH 文件打开统一 `openIdeFile`（IDE 壳内 → Workbench 编辑器；文件右键改「在 IDE 中打开」）；保留 `changes-review`/`plan`/`sidechat`/`subagent`/`schedule`/`timeline`/`free-search-activity` | overlay `ui-sidebar-documentpreview`、`ui-skill`、`ui-deliverables`、`ui-open-in-app`、`ui-primitives`（既有 `openIdeFile`）；`openIdeFile` C4 既有方法复用；`TextPreview`/`FILES_PAGE_KIND` 跳转在 IDE 壳内移除 | TODO：DSH 技能/ReviewTab/右键菜单等所有文件打开路径覆盖与探针；被移除 `text` 旧持久化页签安全处理；Desktop B1 保留 | 工具面融合（已落地 5b6003d6） |
| W-TF-7 | DSH 客户端分叉现状 15 包 / 67 文件（56 patch + 7 fork + 4 delete）；Workbench `webPreferences` 无 `webviewTag`；`packages/host/app/out/main.js` 无 `webviewTag` | **已落地**：按实际落地新增/变更 overlay（预计涉及 `ui-sidebar-right`、`ui-sidebar-files`、`ui-sidebar-terminal`、`ui-sidebar-browser`、`ui-sidebar-documentpreview`、`ui-chat`、`ui-skill`、`ui-deliverables`、`ui-open-in-app`、`ui-primitives` 等）；`gen-client-overlays` 重生成 `client-overlays.json` 与 `docs/前端分叉登记.md`（计数落地后改）；Workbench 主窗口 `webviewTag: primary` 与构建/打包同步；重置 client 基线/stamp | 分叉登记与门禁（`verify-client-overlays`、`probe-client-lib-freshness`、`audit-borrow`）；`packages/host/app/main.js` 打包产物；新增 IPC/资源/能力/行为变化按 §4 登记 | TODO：施工落地后逐包登记；`dsh/client` 基线重封；Desktop 借 Host bundle 不受影响 | 工具面融合（已落地 5b6003d6） |
| W-TF-8 | 现有自动门禁 18/18 + CDP 四审计；真机手动验收 open | **已落地**：新增/重写单测与探针（入口/右栏收口/键位/浏览器编辑器与安全桥/文档预览与 Office 桥/editorResolver/openIdeFile 门控）；CDP `rightbar` 审计重写 + 新增浏览器审计、文档预览审计；`dsh-opt-gates` 18/18 + `gen-ledgers`；重打 tgz/重装 profile/freshness；真机手动验收用户执行、不代签；施工记录 `28-工具面融合记录.md`；文档回写与收口归档 | 新探针入 `dsh:quality`/registry；CDP 审计脚本扩展；`03-补丁台账.md`、`前端分叉登记.md`、架构/索引/AGENTS 回写 | 验收清单见 27 方案 §5；门禁绿即 commit + push `origin/main` | 工具面融合（已落地 5b6003d6） |
| W-TF-9 | 桥接订阅（`ide-rightbar-bridge`）与「开始」页入口路由 | **已落地（TF-27/TF-28，真机复验发现并修复）**：bridge 同时跟随 Session 与 store identity（store 晚 adopt 必须补订阅，否则关闭「开始」后罗盘不再重开）；「开始」页入口按 entry id（`ide/files`/`ide/terminal`/`ide/browser`）路由（registry 用注册项 kind 覆盖每张卡，单个 `guide-entry` 注册项不能承载三个目标 kind），`guide-entry` 永不拥有编辑器（`forKind()` 回退 guide）。 | `__DSH_IDE_CANVAS__.rightbarTabs` 订阅语义不变；新增 `scripts/dsh-startdoors-audit.mjs` 入 CDP 审计（七项）。 | `probe-dsh-rightbar-tabs` 6 组断言；`dsh-startdoors-audit` 真机 DOM 点三扇门 + 关闭/重开回归。 | CDP |
| W-TF-10 | 文档预览 runtime 打包（TF-29，真机复验发现并修复） | **已落地**：四个懒加载 runtime bundle 顶部加 `banner: { js: 'var define;' }`（模块级变量遮蔽工作台全局 AMD loader）——先前一旦打开终端，`excel.js` 里的 UMD 依赖（papaparse/ExcelJS/lodash/numeral/dayjs）走 AMD 分支、`module.exports` 为空，CSV/XLSX 预览报「This spreadsheet could not be read」。 | 仅 docpreview runtime 打包配置（`build/next/docPreview.ts`），不改变运行时 API 与 `IDocRuntimeHost`。 | `probe-tool-surface-docpreview` 断言 banner；隔离 CDP `docpreview` 审计（先 `startdoors` 开终端再跑）全绿。 | CDP |

---

### 4.7 AO 伴随修复行为变化登记（2026-12-22；AO-14 / AO-15 已落地）

> 来源：台账 [`../笔记/重写决策台账.md`](../笔记/重写决策台账.md) §15 **AO-14 / AO-15**；方案 [`../方案/31-整体架构优化方案.md`](../方案/31-整体架构优化方案.md) §12/§13；记录 [`../方案/32-整体架构优化记录.md`](../方案/32-整体架构优化记录.md) §6/§7/§10；会话纪要见笔记目录。以下行为**已落地并提交**；真机手动验收 open（用户手动，不代签）。AO-16（语言统一）/ AO-17（多窗口与无窗口，33 号方案）/ AO-18（上游常青换轨，35 号方案）尚未施工，落地后在本节续行。

| # | 领域 / 现有行为 | 目标行为 | 影响的外部契约 | 替代 / 迁移 | 波次 |
|---|---|---|---|---|---|
| W-AO-14 | IDE 壳无 `dshDesktop` → `ui-settings-account` 走 web 分支：`callbackOrigin = window.location.origin`（`vscode-file://vscode-app`）被 Host `loginOrigin()` 拒（`PlatformAuthError('protocol')`，点登录必失败）；about:blank 预开辅助窗在 Workbench 变空白窗 | **已落地**：fork `ui-settings-account` 2 patch——① callbackOrigin 一律优先 `new URL(__DSH_TRANSPORT__.streamBaseUrl).origin`（Host loopback）；② IDE 壳 `BrowserLogin` external 模式：不预开 about:blank，`window.open(url,'_blank','noopener,noreferrer')` → Workbench `setWindowOpenHandler` → `nativeHostMainService.openExternal` 开系统浏览器 | DSH client overlay 账 23 包 / 78 文件（67 patch + 7 fork + 4 delete）；`lib-manifest` 23 in-tree / 35 host；凭据仍只在 main / Host；独立 Desktop DSH 行为不变（B1） | `desktop && !ideShell` 才走无浏览器分支；BC-4 完整壳身份对齐（挂 `dshDesktop` + `dshOnboarding`）仍待用户拍板 | AO-14（已提交 `3d2f846f`） |
| W-AO-15 | 「谁是 DSH 主题宿主」两份手工清单（`dshSurfaceService.collectThemeRoots()` 与 `DSH_THEME_HOST_SELECTOR`）不一致 → 浮层 portal 拿不到 `body` 的 `--dsw-*` 调色板与排版规则，菜单卡片背景透明 | **已落地**：唯一标记 `DSH_THEME_HOST_ATTR = 'data-dsh-theme-host'` + 唯一登记入口 `markThemeHost(el)` / `unmarkThemeHost(el)`（含 settings host）；`DSH_THEME_HOST_SELECTOR` 与 `collectThemeRoots()` 只认 marker；其它语义属性保留但 CSS 不再引用；`ui-layout mirrorRoots` 不动 | `dshSurface` / `dshShell` 主题契约；`__DSH_IDE_THEME__` 写入口不变（含 `getFloatingPortalRoot()`） | 单测 11/11、client tsc、`dsh:quality` 绿；CDP 浅/深浮层复验（`--dsw-menu-surface-fill` 非空、菜单 `.material`/`.backing` 背景非透明）待补 | AO-15（已提交 `5999d83f`） |

## 5. 机械门禁契约（WB-Q29 第 4 项；对齐 WB-Q20/Q21/Q25/Q9）

### 5.1 `vs/dsh` 依赖方向规则（机械守门）

- **允许**：`src/vs/dsh/**` → `src/vs/workbench/**`、`src/vs/platform/**`、`src/vs/base/**`、`src/vs/editor/**`、`src/vs/dsh/**`；`src/vs/code/**` 装配根按已登记的 HOOK 允许 import `src/vs/dsh` 入口。
- **禁止**：stock `src/vs/workbench/**`、`src/vs/platform/**`、`src/vs/editor/**`、`src/vs/base/**` 反向 import `src/vs/dsh/**`（任何 `import`/`export from`/动态 import）；`src/vs/dsh/**` import `packages/host/src/**` 内部实现或 `dsh/client/**/src` 源码（只经服务接口/C1/C2/C3/C4 既有门面或构建后的 client 资产访问）。
- **既有例外**：所有对 stock 文件的 HOOK/PEEL 改动继续登记在 [`03-补丁台账.md`](../方案/03-补丁台账.md)，不得新增未登记的反向 import。
- **执法**：新增机械探针 **`probe-workbench-boundary`（已定稿）**，在契约落地阶段/波 0 落地并接入 `dsh:quality` / `probe-groups` / `gen-ledgers`，做静态 import 扫描；`probe-kernel-boundary` 继续守 Host 边界，两者互不替代。

### 5.2 overlay / 混合借用 / 改动识别门禁（WB-Q3/Q20/Q21）

- 开发期检测器：逐文件比对 live `dsh/client/**/src` 与 `dsh/client/client-baseline.json`（sha256 基线 + `SOURCE.md` 固定 commit），输出 `.build/dsh-client-change-report.json`（gitignored；支持 M/A/D 文件与受影响包）；检测、overlay、stamp 不一致即失败（fail-closed）。
- 对齐门禁：`client-overlays.json`（schema 2）、overlay 副本、`lib-stamp.json` 必须与检测报告一致；改动超出已登记集合即失败。
- 构建/stage：`app/dsh/client` 只含 in-tree 改动包；host 包禁入；staged 极简 `lib-manifest.json` 由 stage 现场生成，**只允许 `schema`、`packages`、`baseline`**（`baseline` 只含 `dshTag` / `dshCommit` / `dshVersion` / `acceptedReleaseBuildIds` 版本指针；`stagedAt` / `stagedMethod` 不写入）。**不得把开发检测资料带入 `app/`、asar、tgz**：`client-baseline.json`（哈希/文件检测基线）、`client-overlays.json`、change report、`lib-stamp.json`、`SOURCE.md` 等。此处的极简 `baseline` 是 WB-Q21 运行时版本门禁所需的版本指针，不是开发期检测基线。**2026-12-18 D1 裁决（用户确认，Q1–Q6 推荐口径）**：`dshCommit` 仍是上游源码 40-hex commit，只用于源码基线；`acceptedReleaseBuildIds` 是官方发布构建标识白名单（字符串数组，当前只登记 rc.4 的 `63fc956`），由 stage 从开发期已核验来源记录（`dsh/client/RELEASE-PROVENANCE.json`，每条绑定 version、通道、tarball/安装包 sha512/sha1、与 tag 源码 sha256 比对结果、核验日期）生成并写入 `baseline`；运行时代码不硬编码白名单。
- Host 前端版本门禁（WB-Q21，D1 口径）：Workbench 启动时比对 Host DSH 前端 `release{version,commit}` 与 `lib-manifest.json` 的 `baseline`。**身份拆两命名空间**：(1) 源码 commit——仅当 Host 发布值与基线 `dshCommit` 都是源码 commit 时按 ≥7 位前缀/全等匹配（不跨命名空间）；(2) 发布构建标识——Host 发布值命中 `acceptedReleaseBuildIds` **且** Host `version` 与 baseline `dshVersion` 完全一致才放行。命中白名单但版本不一致仍拒绝；未知构建标识、空清单、非法格式、重复项按门禁失败处理。保留既有「Host 未发布 commit 时按版本 fallback」行为，但已带构建标识的官方发布不能绕过 ID/源码匹配。不一致 fail-closed（不静默混用不同版本）。白名单只承担「避免官方发布构建被误判为版本不匹配」的兼容判断，不证明 Host 前端字节未被篡改，不新增签名校验。
- 复用既有探针/脚本：`verify-client-overlays`、`probe-client-lib-freshness`、`audit-borrow`、`probe-packaged-boot-assets`；新检测器/门禁脚本在契约落地阶段/波 0 命名并登记到 20 §4.5 与 22 号记录。
- 只在“开发/构建/stage/打包”链使用检测资料；运行时只读 `lib-manifest.json` 的 `packages` 选路与 `baseline` 做版本门禁，不读取其他字段。

### 5.3 Workbench 探针与测试门禁（WB-Q9）

- 18 个 Workbench 探针（清单见 20 §4.2）波 0 基线 ×2 全绿；每波出口同样 ×2。探针不得静默删除/弱化；因架构变更需改写/替换时，必须在 22 号记录登记「原断言语义 → 新断言/替代探针 + 原因」，并同步 `gen-ledgers --check` / `probe-groups --check`。
- 门禁命令清单随波执行并保存原始输出：`workbench tsc`（0 error）、受影响 VS Code 单测、`dsh:quality`（含 Host 离线探针，Host 契约不得破坏）、打包/隔离真 Host smoke、CDP 审计（`dsh:audit-adaptive`、`dsh:audit-settings`、`dsh:perf-resize`，需 `--remote-debugging-port=9229`）。
- 新增 `probe-workbench-boundary` 与任何新增契约探针同步进入探针台账/分组；不绕过 registry 私加测试。
- **布局重构（2026-12-21，LY-10）新增/重写**：`scripts/probe-dsh-rightbar-tabs.test.mjs`（rightbar 页签模型纯逻辑：URI/图标/单例/kinds 镜像/防回环；已入 `dsh:quality`，5/5）；`packages/workbench/test/dsh-probes/probe-dsh-layout-root.test.mjs` 第 1/6/7 组按两列 + 新桥重写；`scripts/probe-workbench-packaging-gates.test.mjs` 改为 15 包分叉集（含 `ui-sidebar`）；`scripts/dsh-adaptive-audit.mjs` 增加右列主侧栏几何断言（sidebar 在 center 右侧、rail 56px）；`scripts/dsh-rightbar-audit.mjs` 按新页签模型重写（open/singleton/multi-kind/switch/close/park/reopen + chrome 断言 = 0 按钮/无嵌套 strip + 几何/高度轴）；`scripts/dsh-quality.mjs` 接入新探针。`dsh-client` 三包 vitest：ui-layout 8 files/131、ui-sidebar 9 files/132、ui-sidebar-right 20 files/310（共 37 files / 572 tests 绿）。
- **工具面融合（2026-12-21 已落地，TF-12，提交 `5b6003d6`）新增/重写**：`scripts/probe-tool-surface-compass.test.mjs`、`scripts/probe-tool-surface-browser.test.mjs`、`scripts/probe-tool-surface-docpreview.test.mjs`（入 `dsh:quality`）；`probe-client-runtime` 更新 `workbench.action.browser.open` 断言；`probe-behavior-baseline` 的 `SESSION_PATHS` 键集合加 `office`；`dsh-rightbar-audit.mjs` 按新 kind 集合（`guide`+`compaction-summary`，四 removed kind 不存在/不可开）+ 罗盘检查重写；新增 `scripts/dsh-browser-audit.mjs`、`scripts/dsh-docpreview-audit.mjs`；`dsh-opt-cdp-audits.mjs` 审计数 4→6；`dsh-opt-gates.mjs tf-final2` 18/18；证据见 28 记录。
- 行为变化评审表变更（§4）必须在同一波完成对应探针/单测更新。

### 5.4 性能 / 体积 / 资源门禁与持续优化（WB-Q25=A + 持续极致优化）

- 波 0 用统一测量入口（脚本名/机器指纹/命令在契约落地阶段/波 0 登记，保存原始输出）记录 3 次中位数基线：冷启动到窗口 ready、冷启动到 DSH 表面可用；开窗稳态进程数/内存/句柄数；空闲 CPU/内存；staged app 总体积、asar 体积、in-tree 包数量与总字节、内置扩展体积。
- 门禁分两类：
  - **确定性指标严格不增**：稳态进程数、in-tree 包数量、staged app 总大小、asar 大小（持平或变小；变大即失败，需用户明确批准并记录原因）。
  - **有噪声指标**：启动耗时、内存、句柄、空闲 CPU 用 3 次中位数对比基线，允许范围按波 0 实测波动校准（不预写未实测固定毫秒/内存常量）；超限失败并留原始输出。
- 仅显式 `--record` 才刷新基线，刷新必须记录原因、机器指纹、命令与原始输出；禁止静默改基线数值。
- **持续极致优化（长期制度）**：性能/体积/资源优化是本插件持续事项，不是“过门禁即停”。每波必须附「改动前 vs 改动后」同方法实测数据，主动定位并做单变量优化（启动路径、实例化、内存/句柄、空闲成本、包体/asar、in-tree 包字节）；有改善则记录收益，受架构/上游约束无改善则记录证据与下一杠杆；不得以放宽门禁、写死假数据或破坏正确性换指标。

### 5.5 契约落地与完成判定（开工前）

- [x] 用户确认本 21 号契约基线 v1.0（2026-12-18；含 §3.1–§3.3 的 schema/默认映射/槽位枚举/同槽规则/三态/非法清单表现、§4 已知行为变化行、§6 Q1–Q8）。
- [x] 阶段 0 前置阻断裁决（2026-12-18 用户确认）：Q1=A 既有 Workbench 改动纳入阶段 0 前基线并补登记/测试/ledger；Q2=A §5.2 允许 staged manifest 最小 `baseline` 版本指针；B4（报告名、asar 扫描门禁）在阶段 0 补齐。
- [x] 跨模块契约面（§2）与 M5 审计输入已与 Host 18/19 现状对齐，Host 侧不改。（阶段 0：只读核对 `dshProtocol.ts` 的 `DshIdeCapabilityName` 闭集、`DSH_RPC`、`DSH_SESSION` 单一真源与 Host `probe-behavior-baseline`/`probe-command-bus`/`probe-kernel-boundary` 在最终 `dsh:quality` 全绿；Host 源码零改动；M5 审计输入表仍按 WB-Q16 在波 0 产出。）
- [x] 机械门禁清单（§5.1–§5.4）有明确入口、通过条件与失败策略；只允许新增/修改契约文档、类型/校验、探针与低风险门禁脚本，不改 Workbench 产品运行时源码。（入口：`scripts/dsh-quality.mjs`（含 4 个 stage-0 探针）、`scripts/workbench-boundary-scan.mjs`、`scripts/workbench-surfaces/validate.mjs`、`scripts/dsh-client-delta.mjs`、`scripts/dsh-stage-client-runtime.mjs`、`packages/host/scripts/build-plugin.mjs`、`scripts/dsh-scan-packaged-artifacts.mjs`；记录见 22 号 §0。）
- [x] 完成「契约落地小包」五项（见 §6 Q8）并全绿：最终契约文档、surface 清单 schema/校验单测、`probe-workbench-boundary`、改动检测器/打包禁入/Host 版本门禁入口与 fixture、契约落地记录。（最终 `pnpm run dsh:quality` exit 0：`DSH quality gate passed`，原始输出 `.build/contract-landing/raw/dsh-quality-stage0-final.log`；22 号记录首节已落盘。）
- [x] 完成后**停下上报**，由用户明确放行下一阶段；之后任何契约变更都必须先改 21 号契约 + 台账 + 探针，再改实现；不得在施工中静默变更边界。（阶段 0、波 0/1/2 已全绿；波 3 前置收口决策已冻结，等待前置执行完成后再放行波 3。）
- [x] 波 0（基线冻结与对账）完成（2026-12-18，D1 裁决后）：§5.2 `acceptedReleaseBuildIds` 命名空间落地（`dshHostRelease.ts` 纯函数 + 单测 18 / 探针 19；`RELEASE-PROVENANCE.json` → stage 脚本写入 staged baseline；运行时不硬编码）；rc.4 同步（tag `22a53e17…`）+ overlay 48 文件重放 + 14 包重建；staging/真实打包/隔离真 Host 验收；性能体积实测（含未测项如实记录）；旧真源对账与 M5 审计只读交付；最终 `dsh:quality` exit 0（109+18）、typecheck 0 error、18 探针×2、全部 ledger/overlay/delta/freshness/borrow 门禁通过。记录 22 号 §1.4。
- [x] 波 1（产品层骨架/装配根/stock AI 剥离）与波 2（布局根/默认布局/布局 DEF 收口）完成并全绿；波 2 后分叉账本为 13 包 / 47 文件（41 patch + 6 fork）；2026-12-20 删除 Preview Notice 后为 14 包 / 54 文件（44 patch + 6 fork + 4 delete）。记录 22 号波 1、波 2 节。
- [x] **布局重构（2026-12-21，台账 §12 LY-1–LY-11，提交 `bbd6a432`）**：DSH 壳两列（对话｜右列主侧栏）、右侧栏重做为 Workbench 编辑器页签（每 kind 一个、单例/reveal/关闭=收起 kind/重启恢复、唯一宿主画布常驻+零盒停放）、面板头去全屏/折叠、角落按钮改绑主侧栏、罗盘注册、`rightbar` 默认 enabled+editorTab；`ui-sidebar` 转 in-tree（15 包/67 文件）；18/18 gates green（`.build/opt/gates/layout-r4/`）、三包 vitest 572 tests 绿、CDP 四审计与真机手动验收见 26 号记录（真机 open）。
- [x] 波 3 产品搬迁与波 4 编辑器 AI 收敛已完成并提交 `e3947393`（记录见 22 号波 3/波 4 节）；波 5 收口完成（2026-12-20，18/18 门禁 ×2、tgz 37,520,763 B / 2849 files / sha256 `bc356ab8…`、B1/B2/B3 共存探针全绿、C4 组合根按评估保留；记录见 22 号波 5 节）；真机手动验收 open。
- [x] **波 3 前置收口（2026-12-20 自动化门禁全绿；基线 commit `fe6422ac`；停在用户手动验收与放行前）**：基线 commit 清单与门禁复核（16/16 exit 0）；真实连接态 3 轮性能基线（`dshUsableMs` 中位数 10009 ms、ready 2935 ms、IDE 7 进程/1,176,031,232 B/3601 句柄/空闲 0.25%、Host 4 进程/515,022,848 B/944 句柄/空闲 1.77%）；5 项运行时回归探针接入 `dsh:quality`（5/5 green）与 ledger（workbench-boundary 5→6、probe-groups 142→143）；旧 persisted 布局/状态恢复只读核验（id 未改名，会话盒/设置页成立，rightbar 默认 disabled 下 persisted 页签恢复【待确认】）；C4 现状清单与禁止事项登记（§2.4）。波 3 产品搬迁、surface 拆分、M5 拆搬、编辑器 AI 入口调整未开工。

---

## 6. 契约确认记录与后续动作（2026-12-18）

用户已确认以下 Q1–Q8 最终口径；后续实现与本文件冲突时，先回到本节与本文件更新契约，不得静默改口。

1. **Q1 槽位与默认映射**：slot 枚举 v1 只保留 `auxiliaryBar` 与 `editorTab`；`auxiliaryBar` 是唯一 AuxiliaryBarPart 的语义槽（左右随 Workbench 布局切换，surface 不写 left/right）；删除 `auxiliaryBar.right`、`auxiliaryBar.left`、`panel.bottom`。`allowedSlots` / 默认：`conversation` = `auxiliaryBar`（默认）/ `editorTab`；`settings` = 仅 `editorTab`；`rightbar` = `editorTab`（默认）/ `auxiliaryBar`；`plugin-manager` = `editorTab`（默认）/ `auxiliaryBar`。不占 stock Activity Bar / 左侧 Explorer。
2. **Q2 同槽多表面**：`editorTab` 允许多个 surface 共槽（各自页签）；`auxiliaryBar` 最多一个 enabled surface，冲突清单校验 fail-closed 并指出冲突 id；多会话并行（若做）是 `conversation` surface 内部能力，不是多个 `conversation` surface。
3. **Q3 三态与启动打开**：`installed:false` 不加载入口、不注册视图/编辑器/命令，依赖它的 surface 校验失败；`installed:true, enabled:false` 只登记在目录，不创建容器/不恢复/不开放可执行入口，旧入口调用提示「已在清单中禁用」；`installed:true, enabled:true` 允许使用。不新增 `openOnStartup`：`editorTab` 一律按需打开（命令或恢复页签，首次启动不自动弹出），`auxiliaryBar` 按默认布局显示当前 enabled surface，之后跟随布局持久化。
4. **Q4 非法清单启动表现（选 B）**：Workbench/IDE 正常打开（Explorer/Editor/Terminal 可用），但**所有 DSH surface 一律不装配**，弹阻塞式错误提示写明文件路径 + 出错条目 + 原因（可配“打开清单”操作）；不静默回退内置默认、不半装配；修正后重启恢复。文件缺失或合法空覆盖沿用默认。
5. **Q5 零 surface 与懒启动**：允许清单把所有表面设为不装/关闭，此时为正常纯 IDE，`DshSurfaceService` 与 DSH 前端 runtime 完全不启动；有启用 surface 时也只在第一个 DSH surface 真正挂载时按需初始化（`conversation` 启动可见所以随窗口启动，`settings`/`rightbar`/`plugin-manager` 用户打开时才启动）。
6. **Q6 `dsh.surfaces.openManifest`（已定稿）**：见 §3.3——已有清单（无论合法/非法）直接在编辑器页签打开；不存在则创建最小覆盖文件后打开，不快照全部内置默认；保存后重启窗口生效；v1 不热重载、不自动重启。
7. **Q7 旧命令退场（已确认，默认不保留旧别名）**：删除 `dsh.inlineEdit`、`dsh.terminalGenerate` 的旧命令/菜单/按钮/浮窗，不保留旧别名；新增统一「加入当前 DSH 会话」命令（具体 id 于波 4 定稿并登记）承接编辑器/终端/诊断/选区入口；`dsh.fixWithSession` 若仍保留单次修复语义则保留 id，仅去掉独立浮窗；stock AI 命令直接删除；所有删除/替代逐条写入 §4《行为变化评审表》。若以后确需旧键位兼容，再单独加弃用别名。
8. **Q8 契约落地小包（正式放行波 0 前，不改 Workbench 产品运行时源码）**：
   1. 本 21 号契约完成最终版（不再保留“草案 v0.1/待确认”表述）；
   2. `surface.json` / `surfaces.json` 的 JSON Schema 或等价校验 + 单测；
   3. 落地 `probe-workbench-boundary` 静态扫描探针并接入门禁登记；
   4. 核验/补齐改动检测器、打包禁入、Host 版本门禁入口与测试 fixture；
   5. 全绿后停下，写契约落地记录（`docs/方案/22-Workbench模块全量重写记录.md` 首节），等待用户明确放行波 0。

**阶段 0 前置阻断裁决（2026-12-18，用户已确认）**：
- **Q1=A（既有改动处理 + ledger）**：承认阶段 0 前已落盘的三处 WB-Q20/Q21 既有改动（新增 `dshHostRelease.ts`、`dshNativeShell.ts` 的 combo 整批加载/本地失败不回退/版本门禁、`dshProtocol.ts` 注释更正）为阶段 0 前基线，不计作阶段 0 新写产品代码；阶段 0 补 `checkDshHostRelease` 测试/fixture、在 22 号记录与方案/台账登记，并授权运行 `gen-ledgers` 刷新 `stock-changes`/`runtime-mounts`（仅吸收 `dshHostRelease.ts`）。若测试暴露产品代码缺陷，停下上报，不擅自改运行时。
- **Q2=A（manifest 口径）**：§5.2 已修正为 staged `lib-manifest.json` 仅允许 `schema`、`packages`、`baseline{dshTag,dshCommit,dshVersion}`；stage 脚本不再写 `stagedAt`/`stagedMethod`；`build-plugin.mjs` 门禁只认这三键并校验 `baseline.dshCommit`；禁止的是 `client-baseline.json`（哈希检测基线）、overlay registry、change report、`lib-stamp.json`、`SOURCE.md` 等开发检测资料，不是运行时版本门禁需要的极简 `baseline`。
- **B4**：`dsh-client-delta.mjs` 输出统一为 `.build/dsh-client-change-report.json`；补 asar 内部开发资料扫描门禁与 fixture。

**外部参照记录（2026-12-18 契约讨论输入）**：
- Cursor：经典 IDE 与 Agents Window 双形态、Agent Tabs、Agents Window 平铺/分栏与全屏 tab——[Cursor 3.0 changelog](https://cursor.com/changelog/04-02-26)、[Cursor 3.1](https://cursor.com/changelog/3-1)、[Cursor 3.4](https://cursor.com/changelog/3-4)。
- WorkBuddy Code 5.0（原 CodeBuddy，2026-12 更名）：IDE 与工作台双形态、启动默认界面可选、右侧详情面板标签页（文件/改动/产物/预览/终端/会话轨迹）——[WorkBuddy Code 发布说明](https://www.workbuddy.cn/docs/ide/release-notes/release-notes)、[安装/启动设置](https://www.codebuddy.ai/docs/zh/ide/Getting-Started/Installation)、[Agent Mode 概览](https://www.codebuddy.ai/docs/ide/User-guide/Agent-Mode/Overview)、[右侧边栏说明](https://www.workbuddy.cn/docs/workbuddy/From-Beginner-to-Expert-Guide/Function-Description/Right-Sidebar)、[CLI 插件管理与 Errors 标签](https://www.codebuddy.ai/docs/zh/cli/plugin-marketplaces)。

**边界补充**：沿用已确认的单窗口 Workbench + DSH 表面，不新增独立 Agents Window；沿用 WB-Q1–WB-Q31 全部既定约束。

**波 3 前置收口裁决（2026-12-20，用户确认）**：
- **C4 归类（选 B1 分阶段）**：`__DSH_IDE__` 单列为 C4 Host → Workbench 桥接门面/桥接 DTO；波 3 只做正式归类、现状冻结与调用清单，类型签名、返回值、错误态、生命周期与调用权限留波 4 补全，移除评估留波 5。
- **C4 波 3 禁止扩口**：不加字段、不加方法、不加事件；发现桥接缺口先停下上报；可用 Workbench 适配层隔离旧调用，C4 本身不现场改。
- **前置收口顺序**：基线 commit 清单 → 完整门禁复核 → 真实连接态性能基线 → 5 项运行时回归探针 → 旧 persisted 布局/状态恢复核验 → C4 现状登记；全绿后停上等放行波 3。
- **波 3 搬迁边界**：M5 `30/40/50` 按职责拆搬，纯浏览器 UI/DOM/IDE DnD 适配进 Workbench；Desktop 菜单壳、Catalog 注册、launch/startup、组合根与卸载契约留 Host；路由常量先做构建期单一真源校验，不改运行时协议；旧 `send*`、Inline Edit、终端 Cmd+K 不在波 3 调整。
- **禁用态核验**：`rightbar`、`plugin-manager` 默认 `installed + disabled` 时，不建容器、不注册命令/视图、不自动启用；旧入口明确提示已禁用。
