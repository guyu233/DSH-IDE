# 2026-12-15 Electron B 模型会话收口

> **归档位置（2026-12-18）**：已迁入 `docs/archive/notes-history/`，只读追溯；正文相对链接按原位置保留，不再维护。当前真源见 [`../../README.md`](../../README.md) 与 [`../../笔记/重写决策台账.md`](../../笔记/重写决策台账.md)。

> ⚠️ **历史留档（已被决策台账取代）**：本文的「工作区后端常驻 / 关窗保活 / 租约 worker / 守护进程」等 B 模型结论，已被台账 Q8、Q13、Q19–Q23 推翻——最终口径是 **DSH 自足、进程生命周期 = 插件生命周期、无 detached 守护、host 退出整树回收**。本文仅保留源码事实与调研过程，**不作施工依据**。当前真源：[`重写决策台账.md`](./重写决策台账.md)、[`../architecture/02-目标架构范式.md`](../architecture/02-目标架构范式.md)、[`../architecture/01-现状架构.md`](../architecture/01-现状架构.md)。

> 状态：**会话终止前的收口笔记**。本文件只记录本阶段已经讨论到的决策、源码依据和重开后必须复核的未决项；它还不是正式架构 ADR。
> 上一轮 Tauri + Deno 讨论留档见 [`2026-12-15-Tauri-Deno地基转向讨论记录.md`](./2026-12-15-Tauri-Deno地基转向讨论记录.md)。旧 v2 架构草案、Tauri+Deno M0 方案和 Deno 实验报告在当前工作树中处于删除状态；本笔记仅摘要其已被回退/修正的结论，不把那些文件作为当前基线。

## 1. 会话结论边界

本会话终止，后续重新开会话再继续。以下内容按三种状态记录：

- **已确认**：用户在本轮明确回复过的方向。
- **源码/实验事实**：本轮在本地仓库或公开文档中核实到的事实。
- **待重开复核**：助手给出了推荐方案，但用户尚未在终止前逐条拍板；正式架构文档不能把这些写成冻结约束。

## 2. 已确认的产品边界

### 2.1 DSH 仍是唯一 Agent 运行时

保持既有边界不变：

- DSH Desktop / Host 是唯一 Agent 会话、模型路由、工具注册、审批、子代理和规划循环的运行时。
- DSH-IDE 不新建第二套 LLM、Agent 工具市场、审批系统或子代理循环。
- IDE 侧只承担 Workbench、Monaco、编辑器、工作区能力、扩展宿主、终端、LSP/DAP、调试和多窗口交互。
- Keel 是 `dsh-ide` 插件内部负责 VS Code 生命周期、服务装配、连接、存储、进程和退出的组合根/架构代号；`dsh-ide` 才是完整插件包。
- 继续保留 VS Code 扩展生态、Open VSX 和 VSIX 侧载能力。

### 2.2 运行时路线：回到 Electron/Node，Deno 彻底下线

**Q108 已确认：Deno 从产品地基、运行时依赖、打包方案和 M0 计划中彻底下线。**

口径：

- 不再把 Deno 作为 Keel Server、Extension Host、构建产物或可选 sidecar 主方向。
- 本轮已清理 Agent scratch 中生成的 Deno/Bun 二进制和可复现探针目录。
- 旧 Deno 实验结论只在本笔记摘要中作为“已否决技术预研”留档，用于记录为什么没有走 Deno，不作为当前施工依据。
- 当前基线回到 DSH/Electron 与 Node 兼容链路；但 Electron 44 内置 Node ABI、真实 VSIX、原生模块和长稳仍未完成验证。

参考本地事实：

- 根 `package.json`：`runtime=electron`，Electron `44.11.5`，包管理器 pnpm。
- `.nvmrc`：`24.22.1`；旧 Deno 实验时命令行 Node 为 `v22.23.2`。
- Electron 44 内置 Node 版本本轮未通过运行进程核实，不能等同于系统 Node 22 或 `.nvmrc` 的 Node 24。

### 2.3 进程模型：Electron Node 工作区后端 + 多窗口 attach

**Q109 已确认：采用 B 模型。**

目标形态：

- 一个 Electron Node 工作区后端承载工作区能力；
- 多个 IDE 窗口作为客户端 attach 到该后端；
- 不是 A：每窗口独立的普通桌面 IDE 进程；
- 不是 C：把 Workbench 嵌入 DSH Desktop 主窗口或维护 DSH Desktop fork 开窗 API。

本模型要解决的核心问题是：IDE 窗口可以关闭，但工作区后端在有租约时仍可服务 DSH 会话；无租约并完成 drain 后释放 EH、LSP、PTY、DAP、watcher 等重进程。

### 2.4 语言与原生边界：Rust 只做窄热点

**Q110 已确认：Rust/原生能力只在实测热点、DSH/Node 能力缺口、清晰边界和可接受分发成本下引入。**

- M0 不做全量 Rust 重写 VS Code 服务容器、Extension Host、Keel 业务编排或监督器。
- 先复用 DSH `ctx.subprocess`、Windows Job/进程管理、`node-pty` 和现有原生模块。
- Rust/N-API/sidecar 只用于后续基准驱动的文件索引、大日志搜索、watcher/IO、安装校验或 Windows 系统边界等窄组件。
- Q96-B 的方向仍保留：Host 插件后续进入 TypeScript + 构建产物模式，但本轮尚未实施迁移。

### 2.5 Q111：A 的能力方向，B 的裁剪/组装方式

用户在 Q111 的口径是：**“走 A，但是以 B 的形势走 A，只拿我要的，然后修改成我想要的样子。”**

落地解释：

- 方向上对齐 VS Code Server/Remote Agent 中我们需要的工作区后端、Remote Extension Host、连接重连和工作区服务能力；
- 实现上不整体恢复完整 VS Code Server 产品，而是按依赖闭包抽取必要模块；
- 外层由 Keel 自己的 WorkspaceHostManager、租约、鉴权、DSH 会话映射和生命周期适配接管；
- 不孤立复制几个看似相关的文件再大量改写自定义协议，避免后续不断补 import、改 RPC、破坏扩展 API。

### 2.6 Q112：共享基础层 + 每工作区重进程隔离

已确认推荐粒度：

- 一个 DSH Profile/版本内共享 Keel/Remote 基础连接、扩展扫描、gallery、凭据、日志、版本协商和连接路由；
- 每个活跃工作区隔离一个 Extension Host，以及该工作区的 LSP、PTY、DAP、watcher 等子进程；
- 不做所有工作区共用一个 EH，避免单个扩展崩溃/泄漏影响全部工作区；
- 也不为每个工作区复制整套 Server 基础服务。

## 3. 本轮核实到的关键源码事实

### 3.1 当前裁剪树缺少完整 VS Code Server 入口

本地核查结果：

- 不存在 `D:\DSH-IDE\packages\ide\src\vs\server`。
- 不存在 `D:\DSH-IDE\out\vs\server`。
- `packages/ide/product.json` 仍保留继承自 Code-OSS 的字段：
  - `serverApplicationName=dsh-ide-server`
  - `serverDataFolderName=.dsh-ide-server`
  - `tunnelApplicationName=dsh-ide-tunnel`
- 根 `package.json` 中 `web` 脚本只提示由 `code-server` / `code-web` 替代，但本地未找到对应 `scripts/code-server*` 入口。

含义：如果最终选择官方 Remote/Server 链路，必须先补齐同版本上游 server/remote 源码子集、构建目标和连接层；不能假设当前 fork 已经自带可启动的 Server 产物。

### 3.2 现有桌面 EH 与窗口连接是强耦合的

本地源码：

- `packages/ide/src/vs/workbench/api/node/extensionHostProcess.ts`
- `packages/ide/src/vs/workbench/services/extensions/electron-browser/localProcessExtensionHost.ts`
- `packages/ide/src/vs/workbench/services/extensions/common/extensionHostKind.ts`
- `packages/ide/src/vs/workbench/services/extensions/common/extensionRunningLocationTracker.ts`

已看到的耦合点：

- EH 通过 MessagePort 或 socket 与 renderer 建立 `PersistentProtocol`。
- MessagePort 关闭时调用终止路径。
- Socket 断开后有重连宽限定时器；超过宽限未重连则终止 EH。
- `initData.parentPid` 存在父进程死亡自检；父进程不存在时 EH 会退出。
- 本地 `LocalProcess` EH、WebWorker EH、Remote EH 三类运行位置由 `ExtensionHostKind` 和 affinity 分配。

因此，B 模型不能只在插件层“开一个后台进程”：必须把工作区 EH 从窗口 renderer 的生命周期中解耦，或对齐 Remote Agent/重连模型，使窗口断开后后端可以在租约期内存活、重 attach 后重连。

### 3.3 DSH 自己的进程/终端属于 DSH 平面

本地源码：

- `.build/dsh-source/packages/terminal/terminal/src/index.ts`
- `.build/dsh-source/packages/terminal/terminal/src/types.ts`
- `.build/dsh-source/packages/terminal/terminal-bash/src/index.ts`
- `.build/dsh-source/packages/subprocess/subprocess/src/types.ts`

事实：

- DSH `TerminalSessionService` 按 `owner: Agent` 发布 PTY 会话。
- Agent 创建终端时通过 `owner.ctx.effect(...)` 注册 owner cleanup；Agent 不再 live 时执行 `disposeOwned(owner)`。
- 终端服务 dispose 时执行 `disposeAll()`，关闭归属会话并清理后端。
- `SubprocessHandle` 有 `terminate()`、`waitForExit()`；终端句柄可观察前台进程组和活动状态，并支持 `release()` 把终端交给用户。

含义：DSH Agent 启动的 shell、命令、Job 和 DSH PTY 由 DSH owner/取消信号/effect 清理；它们不依赖 IDE 窗口是否打开。

### 3.4 DSH 可提供活动状态，但不天然理解 VS Code 语义生命周期

本地源码：

- `.build/dsh-source/packages/core/agent/src/index.ts`
- `.build/dsh-source/packages/core/agent/src/archive-admission.ts`
- `.build/dsh-source/packages/api/session-controller/src/types.ts`
- `.build/dsh-source/packages/api/session-controller/src/client/contract/sessions.ts`
- `.build/dsh-source/packages/core/tools/src/contracts.ts`

事实：

- DSH 有 `workspace/session-activity`，`turn` 表示 Agent 在一个 turn 内；等待审批或用户回答时也可能算 active。
- `api-session/status(sessionId, running)` 报告 Agent running/idle。
- `workspace/session-stop` 会取消运行中的 Agent。
- 工具执行输入包含 `agent` 和 `signal: AbortSignal`。
- Client/API 层有 `retain()` / `using()` / 引用计数 / facet 模型，可作为 Keel 租约计数器的设计参考；Host 插件最终能直接注入哪个 DSH 服务，必须按当前 DSH 版本导出和插件清单重新核实。

限制：DSH 不知道 VS Code LSP Server、DAP、IDE watcher、集成终端持久化和扩展自有子进程的语义状态。这些仍需 Keel/VS Code 工作区平面管理。

### 3.5 VS Code 集成终端与 PTY Host 属于 IDE 平面

本地源码：

- `packages/ide/src/vs/platform/terminal/node/ptyHost.ts`
- `packages/ide/src/vs/platform/terminal/node/ptyHostService.ts`
- `packages/ide/src/vs/workbench/contrib/terminal/electron-browser/localTerminalBackend.ts`
- `packages/ide/src/vs/workbench/contrib/terminal/browser/remoteTerminalBackend.ts`

事实：

- 本地终端后端通过 MessagePort/channel 连接 PTY Host。
- 部分终端有 `persistentProcessId`、detach/reattach 能力；不能笼统说所有 IDE 终端都会随窗口立即消失。
- 但 IDE 终端、PTY Host、LSP、DAP、扩展子进程默认不是 DSH `ctx.subprocess` 的 owner 表项。

### 3.6 Cursor 公开材料的可参考边界

公开资料：

- Cursor Cloud Agent 跑在独立云 VM/Worker 上，适合远程后台任务，不是本地插件进程模型。
- Cursor Shadow Workspace 当前实现是隐藏 Electron 窗口；AI 编辑经普通窗口 EH → EH 间独立 IPC → 隐藏窗口 EH/Renderer，再回传 lint；隐藏窗口在请求间复用。
- Cursor 自己把早期 MessagePort IPC 方案维护成本视为负担，并采用了受沙箱限制的独立 EH-to-EH 连接；公开材料还提到未来希望走向内核级文件夹代理，而不是把隐藏窗口视为理想终局。

可参考点：工作区后端在请求间复用，避免每次冷启动。

不照搬点：隐藏 Electron Renderer/Workbench 不能作为最终无窗口后端；它仍有 Renderer DOM、定时器和扩展状态同步成本。

## 4. 两平面职责划分（待重开最终确认）

> 以下是本轮调查后形成的推荐模型，属于 **待重开复核**，不是用户在终止前逐条冻结的 ADR。

### 4.1 DSH 平面

由 DSH 拥有和清理：

- Agent turn、会话状态、模型路由；
- DSH 工具注册、审批、子代理；
- DSH `ctx.subprocess` 普通进程和 Job；
- DSH 自己的 PTY/终端；
- 工具调用 `AbortSignal`、owner 归属、Agent dispose 清理；
- 会话持久化与历史恢复。

### 4.2 IDE Workspace 平面

由 Keel Workspace Runtime 拥有和清理：

- VS Code Extension Host；
- VSIX 扩展；
- LSP Server；
- Debug Adapter 与被调试程序；
- VS Code 集成终端/PTY Host；
- 文件 watcher、搜索、索引；
- workspaceStorage、SQLite、扩展目录和工作区配置；
- 窗口 attach/detach、重连和 drain 屏障。

### 4.3 桥接关系

- DSH 工具每次调用 IDE 能力时，通过 `tool-call` 租约保证对应 Workspace Runtime 存活。
- Keel 把 DSH 会话、工作区路径、IDE 窗口和 Workspace Runtime 映射起来。
- Workspace Runtime 的外层启动器/进程树可以交给 DSH Job、Windows Job 或等价 OS 句柄做崩溃兜底；但 LSP、DAP、终端和扩展子进程的语义生命周期仍由 Keel/VS Code 服务决定。
- DSH 普通命令在跑，不自动保活 IDE EH；只有 IDE 调用、调试、IDE 终端、显式 pin 等租约存在时才保活。

## 5. 待重开的未决前沿

### 5.1 Q113：租约模型最终确认

推荐待复核方案：**硬租约 + 软热度 + 宽限 drain**。

候选租约来源：

- `window:<windowId>`：IDE 窗口 attach；
- `tool-call:<callId>`：DSH 工具正在调用文件、诊断、终端、LSP、调试等 IDE 能力；
- `ide-terminal:<terminalId>`：IDE 终端有前台命令或未结束 PTY；
- `debug:<sessionId>`：活跃 DAP 调试；
- `task:<taskId>`：构建、测试、端口转发等显式任务；
- `pin`：用户或会话显式保活；
- `drain-barrier`：未应用编辑、未保存状态、存储写入、EH 尚未确认退出。

原则：

- 聊天记录、模型思考、等待审批本身只是软热度，不永久保住 EH/LSP。
- 等待用户审批但没有 IDE 操作时，不形成硬租约。
- 宽限时间、内存水位、最大工作区数和 drain 阈值必须等基准测试后冻结，不在本阶段写死。
- M0 可先实现 `window`、`tool-call`、`ide-terminal/debug`、`drain-barrier`；`pin`、自适应宽限和内存压力策略后续补。

### 5.2 Q115：上游抽取边界

需要重开时确认：

- 固定 Code-OSS `1.148.0` 上游参考；
- 建立上游同步清单和实际依赖闭包，不靠人工挑文件；
- 尽量保留 VS Code 原始 RPC channel、protocol DTO、workspace URI 和目录层级；
- 外层 Keel 适配 DSH 会话、租约、鉴权和生命周期；
- M0 spike 先证明：可构建最小闭包、启动 EH、激活一个真实 VSIX、attach 一个窗口；再扩终端、调试和多窗口。

### 5.3 Q116：IDE 窗口由谁创建

推荐待复核方案：**DSH-IDE 自己的 Electron Main/launcher 创建窗口，Workspace Host 可独立运行；DSH Host 插件通过本地鉴权控制面请求打开/聚焦窗口。**

原因：

- DSH 插件运行在 DSH Host Node 子进程；普通 Host 插件不能假定自己能直接 `new BrowserWindow()`。
- 现有 `launch/`、endpoint、credential 和 `Start-Process` 方案已经在处理从 DSH Host 嵌套启动 Electron 的问题。
- Fork DSH Desktop 开窗 API 会把 DSH-IDE 与 DSH 版本、升级和私有窗口策略深度绑定；嵌入 WebView 又会限制完整 IDE 能力。

### 5.4 进程所有权与崩溃兜底

必须重开讨论：

- DSH Host 退出、插件禁用、HMR、自动升级时，Workspace Runtime、EH、LSP、PTY、DAP 如何优雅 drain；
- IDE 窗口崩溃、EH 崩溃、PTY Host 崩溃后的重启、重连和孤儿句柄清理；
- Windows Job 对象、breakaway 进程、父死检测、PID 复用误杀；
- DSH Host 崩溃时，已启动的 Workspace Runtime 是否分离、如何登记归属、如何回收；
- 现有 `packages/host/launch/lifecycle.mjs` / `controller.mjs` 中插件 teardown 全量 `taskkill /T /F` 的旧逻辑，与 B 模型租约释放冲突，需要重构，不能直接沿用。

### 5.5 打包、分发与 ABI

待重开确认：

- 继续沿用插件 `app/**` + 硬链接/借用 DSH Electron，还是改为版本化 runtime 归档/独立安装目录；
- DSH 自动升级与 Electron/Node ABI 漂移、ready stamp 失效、Windows 文件锁、旧 runtime 清理；
- 离线干净机器安装、缺失原生模块、VSIX 原生模块编译/分发；
- `packages/host/scripts/build-plugin.mjs` 当前仍强校验旧 Electron 完整包产物，后续需要拆分 DSH 插件 JS、IDE runtime 制品和开发态覆盖路径；
- Host 插件 TypeScript/`tsdown` 入口迁移与旧 `.js/.mjs` 绞杀过渡。

### 5.6 Rust/原生第一候选尚未选定

当前不提前写死 supervisor.exe 或 Rust 核心。第一阶段先核对：

- DSH `ctx.subprocess` 现有 Job/进程树能力；
- DSH `win32-process` / Koffi 绑定；
- 现有 `node-pty`、watchdog、mutex、SQLite、watcher 等原生模块在 Electron 44 ABI 下的状态。

只有出现明确能力缺口或基准热点，再选一个窄 Rust/N-API 边界。

### 5.7 兼容性闸门

后续必须用真实环境验证，不能用 Deno/Node 22 探针代替：

- 真实 VSIX activate；
- LSP 启动、诊断、跳转、重命名；
- DAP 调试会话；
- 交互桌面 ConPTY/终端；
- watcher、SQLite、原生模块；
- 多窗口 attach/detach/reconnect；
- 关窗后租约 drain；
- DSH 退出/崩溃回收；
- 扩展自有子进程与文件句柄清理。

## 6. 旧文档处理状态

- 旧 `architecture/DSH-IDE-v2-地基与底层架构.md`：Tauri + Deno 草案，活跃施工假设已失效；当前工作树中文件已删除，待正式重写为 Electron B 模型架构文档。
- 旧 `方案/2026-12-15-M0-Tauri-Deno地基垂直切片方案.md`：前提已被放弃，不能直接作为 M0 任务清单；当前工作树中文件已删除，后续应新建 Electron Workspace Backend M0 方案。
- 旧 `architecture/Deno接替Node可行性实验报告-2026-12-15.md`：历史实验事实仅在本笔记摘要中保留；当前工作树中文件已删除，产品方向已否决。
- [`2026-12-15-Tauri-Deno地基转向讨论记录.md`](./2026-12-15-Tauri-Deno地基转向讨论记录.md)：历史讨论留档，其中 Tauri/Deno-first 结论以本笔记为准。

## 7. 参考资料

本地源码：

- `packages/ide/src/vs/workbench/api/node/extensionHostProcess.ts`
- `packages/ide/src/vs/workbench/services/extensions/electron-browser/localProcessExtensionHost.ts`
- `packages/ide/src/vs/workbench/services/extensions/common/extensionHostKind.ts`
- `packages/ide/src/vs/workbench/contrib/terminal/electron-browser/localTerminalBackend.ts`
- `.build/dsh-source/packages/terminal/terminal/src/index.ts`
- `.build/dsh-source/packages/terminal/terminal/src/types.ts`
- `.build/dsh-source/packages/subprocess/subprocess/src/types.ts`
- `.build/dsh-source/packages/core/agent/src/index.ts`
- `.build/dsh-source/packages/core/agent/src/archive-admission.ts`
- `.build/dsh-source/packages/api/session-controller/src/types.ts`
- `packages/host/LAYERS.md`
- `packages/host/launch/lifecycle.mjs`
- `packages/host/peer/session.mjs`

公开文档：

- VS Code Extension Host：<https://code.visualstudio.com/api/advanced-topics/extension-host>
- VS Code Remote Extensions：<https://code.visualstudio.com/api/advanced-topics/remote-extensions>
- VS Code Server：<https://code.visualstudio.com/docs/remote/vscode-server>
- VS Code sandbox / UtilityProcess：<https://code.visualstudio.com/blogs/2022/11/28/vscode-sandbox>
- Cursor Shadow Workspace：<https://cursor.com/cn/blog/shadow-workspace>
- Cursor Background Agents：<https://cursor.com/help/ai-features/background-agents>
