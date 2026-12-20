# 2026-12-15 Tauri + Deno 地基转向讨论记录

> **归档位置（2026-12-18）**：已迁入 `docs/archive/notes-history/`，只读追溯；正文相对链接按原位置保留，不再维护。当前真源见 [`../../README.md`](../../README.md) 与 [`../../笔记/重写决策台账.md`](../../笔记/重写决策台账.md)。

> ⚠️ **历史留档（已被决策台账取代）**：Tauri、Deno-first、Rust 监督器等结论已全部放弃；运行时回到借本机 DSH 的 Electron/Node，Rust 只走 NAPI（Q25）。Deno/Bun 临时探针已清理。本文仅作追溯，**不作施工依据**。当前真源：[`重写决策台账.md`](./重写决策台账.md)、[`../architecture/02-目标架构范式.md`](../architecture/02-目标架构范式.md)。
> 历史状态：讨论过程留档。旧 v2 架构草案仅作追溯。
> 本文区分【已明确】【实验事实】【助手建议/待最终确认】，不把未回复的推荐项写成用户已批准。
> 上一阶段记录见 `docs/笔记/重写方向-插件形态与薄AI层边界.md`；其中 D14“不换 Tauri 壳”、D22“不迁 VS Code Server”等结论在本轮被重新评估或取代。

---

## 1. 本轮转向的起点

用户在 Deno 运行时探针后明确：

1. “将这个定下，后面直接用 Deno 开工。”
2. “现在开始回复讨论，将最终地基、框架、架构彻底定下。”
3. “现在用 Tauri 后，整个插件的编程语言要更偏向 Rust；Keel 和插件里的部分能力可能偏向 Rust。”
4. Q95 选择 **B：提前考虑 Rust 工作区监督/原生能力层**。
5. Q96 选择 **B：Host 插件也进入 TypeScript + 构建产物模式**。
6. Q97 澄清：不是禁止 exe，而是不要一堆碎片化小工具 exe；产品可以像 Cursor/DSH Desktop 一样有主 exe、DLL、运行时和资源目录。
7. 项目目标没有变：DSH-IDE 是 DSH 插件，用类 Cursor 的双窗口/工作区后端形态给 DSH 增加 IDE 能力，并保留真实 VS Code 扩展生态。

---

## 2. 已明确的长期边界

### 2.1 DSH 仍是唯一 Agent 运行时

DSH-IDE 不新建第二套 LLM、会话、工具注册、审批、子代理或子代理循环。DSH Host 负责 Agent 会话和工具执行；IDE 侧负责工作台、工作区能力、扩展宿主、终端、LSP/DAP、文件和编辑器交互。

IDE 可以把选区、诊断、文件上下文和编辑结果桥接给 DSH，也可以执行单次、可取消、无自主循环的编辑器内变换，但不能演变成第二个 Agent Host。

### 2.2 Keel 是插件内的脊柱，不是整个插件包

- `dsh-ide` 是完整 DSH 插件包名和安装标识。
- **Keel** 是插件内部负责生命周期、服务装配、进程监督、endpoint、存储、连接和退出的组合根/架构代号。
- Keel 不要求是单个进程。物理上至少分成 DSH Host 内的控制面和工作区侧运行时。

### 2.3 Tauri 是新的桌面壳方向，Electron IDE 壳不作为回退产品

Tauri Core 适合承担窗口、菜单、更新、系统 WebView、原生 IPC 和少量系统桥；但它不是 VS Code Extension Host，也不能用 Rust 一次性重写所有 VS Code 平台服务。

外部项目只能作为参照：

- SideX 把 Electron Main 映射到 Tauri Rust，但其架构文档仍把 Extension Host 标为 sidecar / in progress。
- vscodeee 尝试 Tauri + Bun，项目已归档，并明确存在 Windows/Linux 验证、Copilot Chat 兼容、代理、Kerberos、Settings Sync 等限制。
- 因此不能把“Tauri 壳 + 非 Node 扩展宿主”视为已经被成熟项目完全解决。

### 2.4 Deno-first，但结论是“继续施工验证”，不是“生态已完全兼容”

Deno 2.9.9 已通过的探针：

- 进程基础、ESM/CJS hooks、`registerHooks`、模块路径解析；
- fs/crypto/stream、TCP、Windows named pipe 基础通信、spawn、fork JSON IPC、worker_threads；
- `@vscode/sqlite3`、`@parcel/watcher`、`native-keymap`、`node-pty` 的 N-API 加载和基础调用；
- 真实 `extensionHostProcess.js` 经 named pipe 完成 `Ready → InitData → Initialized → ExtensionHostMain RPC`，8 秒消息序列与 Node 22 基线一致。

已确认限制：

- Deno 缺少 VS Code compile-cache 相关 `node:module` 命名 API；实验用 import-map shim 绕过。
- IPC 传递 `net.Socket` 句柄在 Deno 下超时；优先走 VS Code 的 pipe/UDS `IPCExtHostConnection`。
- ConPTY 在非交互执行会话中 Node/Deno 都失败，需要真实桌面会话复测。
- `@vscode/windows-mutex`、`@vscode/native-watchdog` 当时缺少编译产物。
- 尚未验证真实 VSIX 激活、LSP、DAP、Webview、调试和长期稳定性。

完整报告：`docs/architecture/Deno接替Node可行性实验报告-2026-12-15.md`。

---

## 3. 语言策略讨论结论

“用 Tauri 后更偏 Rust”被修正为按进程边界选型，而不是把所有 TypeScript/JavaScript 替换成 Rust。

| 层 | 主语言 | 原因 |
|---|---|---|
| Tauri 壳、安装更新、窗口、原生 pipe/Job 桥 | Rust | Tauri Core 和 Windows 系统能力天然在这一层 |
| Rust 工作区监督器/原生核心 | Rust | Q95-B；负责进程树、pipe、父进程死亡、重启和系统状态 |
| DSH 插件入口、Keel Control、DSH peer/agent 桥 | TypeScript 构建为 JS | 必须使用 Cordis/DSH Host API、`ctx.effect()`、`ctx.subprocess`、webServer/connection |
| Deno Keel Server、VS Code 装配、扩展宿主 | TypeScript/JavaScript on Deno | 直接复用 Code-OSS 编译产物、模块 hook 和扩展生态 |
| VS Code 扩展与 VSIX | JS/TS，由 Deno 兼容层运行 | 目标是兼容真实扩展，而不是重写扩展 API |
| 性能热点 | Rust/N-API 或独立窄 sidecar | 必须由基准、进程边界和分发成本触发，不凭印象全量重写 |

Q96-B 的施工方式：新增 Keel 代码直接使用 TypeScript 和 `tsdown`，旧 `packages/host` 的 `.js/.mjs` 模块通过薄适配层绞杀迁移，不做无行为变化的一次性翻译。

---

## 4. 二进制与安装目录讨论结论

用户澄清后的口径：

- 不追求“零 exe”。
- 允许 `dsh-ide.exe`、运行时、监督器等正常产品进程镜像。
- 反对的是按窗口/工作区/一次性脚本制造大量复制的小 exe，以及把运行中二进制散落在 DSH profile 中无法升级。

参考本机 DSH Desktop 布局：

```text
%LOCALAPPDATA%\Programs\DeepSeek Harness\
├─ DeepSeek Harness.exe
├─ Uninstall DeepSeek Harness.exe
├─ *.dll / *.pak / *.dat
└─ resources\
   ├─ app.asar
   └─ runtime\...\node.exe、python.exe 等
```

DSH-IDE 建议采用版本化程序目录与可写数据目录分离：

```text
%LOCALAPPDATA%\dsh-ide\
├─ app\<version>\
│  ├─ dsh-ide.exe
│  ├─ dsh-ide-supervisor.exe
│  ├─ *.dll / *.node / 资源包
│  └─ resources\
│     ├─ workbench\
│     ├─ keel-server\
│     ├─ deno-runtime\
│     └─ extensions\
├─ vscode-data\
├─ vscode-extensions\
└─ runtimes\
```

开发环境允许通过环境变量指向本地 `target/debug`、Deno 和 VS Code 构建产物；用户机器不要求安装 Cargo、Rust 或 Deno。

---

## 5. 进程与生命周期的候选模型

### 5.1 两级后端粒度

讨论中提出、但尚未由用户逐条最终确认的模型是：

```text
一个 DSH Profile + 一个 DSH-IDE 版本
└─ 一个 Rust supervisor / 共享 Keel Server
   ├─ 工作区 A：Extension Host、LSP、DAP、PTY、watcher
   ├─ 工作区 B：Extension Host、LSP、DAP、PTY、watcher
   └─ 空闲工作区：释放自己的扩展宿主和语言服务
```

理由：当前 `vscode-data`、`vscode-extensions`、扩展扫描、状态库和锁按单一 VS Code 数据域设计；每工作区复制完整 Server 会产生锁竞争、重复扩展、缓存分裂和更高内存。

### 5.2 租约而非固定 1800 秒

旧文档中的固定 1800 秒、6 worker、固定内存阈值均不能作为定稿。新模型建议显式维护：

- `window` 租约：打开的 IDE/Tauri 窗口；
- `agent-run` 租约：正在执行且依赖工作区能力的 DSH 操作；
- `pin` 租约：用户或策略显式保活；
- 会话历史本身不持有后端租约。

最后一个窗口关闭时，若没有活跃 DSH 操作或 pin，工作区会话进入短宽限和资源 drain；若 DSH 任务正在使用 LSP、诊断、终端或文件能力，则保留到操作结束。阈值由长稳和内存实测确定。

### 5.3 OS 级回收

Windows 优先使用 Job Object 的 `JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE`，并保留父进程 PID/启动时间校验、supervisor 看门狗和启动时陈旧 endpoint/lock 清理。DSH 已有的 `@deepseek-ai/dsh-subprocess-local`、Koffi/Win32 Job 和 node-pty 能力应先复用；Rust supervisor 只补 DSH 插件进程内难以可靠承担的部分。

---

## 6. Endpoint、鉴权与状态的候选方向

现有 `packages/host/peer/endpoint.mjs` 和 `credential.mjs` 是单产品全局文件模型：

- endpoint 文件只放发现信息，不放 ticket；
- 凭据单独保存；
- HTTP 使用 `Authorization: DshEditor <credential>`，不允许 query token；
- DSH webServer、connection 和 owner/editor peer principal 负责插件控制面。

多工作区后端不能继续只靠一个全局 `port/pid`。建议演进为：

- DSH 控制面仍走 DSH webServer/Peer；
- 运行时数据面优先 Windows named pipe / Unix domain socket；
- 每个共享 runtime 使用随机 token 和当前用户可访问的 pipe ACL；
- `runtimes/<hostInstance>/<runtimeId>.json` 保存非密发现元数据；
- 密钥通过 DSH 鉴权后的启动响应、短期连接票据或独立 0600 凭据文件传递；
- Tauri WebView 经 Rust 原生字节桥接 pipe，开发期保留 loopback WS 作为对照；
- 不监听 `0.0.0.0`，不把长期 token 放进 URL、日志或命令行参数。

状态继续按五类分账：IDE 状态、DSH 配置、项目共享配置、项目本地配置、可重建桥接临时文件。

---

## 7. 外部资料提取

### VS Code 官方模型

- Extension Host 分 local、web、remote；Node 扩展使用 `main`，Web 扩展使用 `browser`。
- Workspace Extensions 运行在工作区所在机器的 Extension Host / VS Code Server 中，可直接访问文件、终端、语言服务和调试器。
- VS Code 官方沙箱文章说明桌面版历史上是“每个窗口一个 extension host 进程”，扩展可继续创建子进程；UtilityProcess + MessagePort 用于隔离渲染进程和扩展宿主。
- 2026 年 VS Code Agent Host 的方向也验证了“持久后端进程 + 多窗口 attach”：Agent 会话不再绑定单个窗口的 extension host。DSH-IDE 只借鉴进程形态，不迁移其 Agent 协议或 Agent 循环。

### code-server / OpenVSCode Server

- code-server 使用外层 wrapper/parent 与实际 VS Code server child 的双进程结构，并通过 `CODE_SERVER_PARENT_PID` 做父进程检测和生命周期处理。
- OpenVSCode Server 依赖浏览器 Workbench 与远端 Extension Host 的前后端分离，通过多路复用 WebSocket/RPC 承载文件、终端、扩展和搜索等流量。
- 本项目不直接采用 code-server 发行版作为底座，也不接受额外远程代理中转；只参考其进程守护、token、WebSocket 升级和 VS Code Server 装配方式。

### Theia

- Theia 明确分为 frontend/backend 进程，通过 JSON-RPC/WebSocket/HTTP 通信，前后端各有 DI 容器；VS Code 扩展运行在独立 plugin host。
- 可借鉴其前后端契约和后端能力边界，但不把 Theia 框架整体替换进当前 Code-OSS fork。

### Tauri

- Tauri 一个 Core 进程拥有窗口、系统访问和 IPC 路由，每个窗口使用系统 WebView。
- 外部二进制可通过 sidecar 机制打包，并需要按目标 triple 命名和配置 shell 权限。
- DSH-IDE 的 supervisor/server 不一定要使用 Tauri sidecar 生命周期，因为 DSH Host 才是插件宿主和最终进程所有者；Tauri 窗口关闭不应自动杀掉仍服务 DSH 任务的工作区后端。

### Windows 进程所有权

Microsoft Job Object 文档明确：设置 `JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE` 后，最后一个 Job 句柄关闭会终止 Job 内所有进程；嵌套 Job 也会处理子 Job。这是 Windows 进程树回收的 OS 级依据。

---

## 8. 仍需在评审中确认的工程决策

以下在讨论中形成了推荐方案，但用户尚未逐条回复“yes”，因此 v2 架构文档将其标为 **Proposed Default**：

1. 是否第一版就引入独立 `dsh-ide-supervisor.exe`，还是先以 Rust 原生库 + DSH `ctx.subprocess` 落地。
2. 是否采用“共享 Keel Server + 每工作区 Extension Host”而不是“每工作区完整 Server”。
3. 窗口关闭、Agent 任务租约和空闲 drain 的具体宽限/预算值。
4. 轻量 DSH 插件 tgz + 版本化运行时制品 staged 到 LocalAppData，还是继续把完整 `app/**` 打入 tgz。
5. Deno 关键扩展/LSP/PTY 闸门失败时，是否允许隔离的 Node/原生 helper，以及是否保留 Node Extension Host 作为兼容回退。
6. Tauri Workbench 资源由 Keel Server 本地 HTTP 提供，还是通过自定义协议/原生流直接加载。

这些项不阻止 M0 先做进程启动、pipe 握手、版本协商、安装目录和进程回收等可逆骨架；但在进入完整 Workbench、扩展市场和打包发布前需要拍板。
