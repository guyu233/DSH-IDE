# 33 · 多窗口与无窗口 IDE 能力方案（AO-17 定稿）

> 状态：**方案定稿（2026-12-22 综合拍板）**；**未改代码**；施工按 [`开工提示词-多窗口与无窗口IDE能力.md`](./开工提示词-多窗口与无窗口IDE能力.md)。
> 决策真源：[`docs/笔记/重写决策台账.md`](../笔记/重写决策台账.md) §15 **AO-17**（含 Q4/Q8 修订）；底稿：[`31-整体架构优化方案.md`](./31-整体架构优化方案.md) §15（§15.2 缺口 / §15.3.1–§15.3.13 设计空间）；记录：[`32-整体架构优化记录.md`](./32-整体架构优化记录.md) §8。
> 来源需求（2026-12-22 用户）：多窗口并存 + 关闭 IDE 窗口后仍向 DSH 提供 IDE 能力；追加拍板：Q1（按 workspace 路由、同 folder 聚焦已有窗口、默认不允许同 folder 多窗、`--new-window` 例外）；**关窗即真关闭、不要隐藏窗口**（排除模型 A）；**不同意模型 C**；关窗后**报错诊断 / 格式化 / LSP 必须可用**（采用 **LSH 语言服务外置**）；其余按本文第 3 节定稿。

---

## 1. 目标与范围

### 1.1 两条硬需求

- **R1 多窗口并存**：同一时刻多个 DSH-IDE 窗口存在（不同 folder）；各自编辑/布局/终端/DSH 会话状态独立。从 DSH 发起的任何 IDE 能力调用必须落到**目标工作区的窗口**，不能串窗。
- **R2 关窗后 IDE 能力不断供**：关闭（最后一个）IDE 可见窗口后，DSH 调用 IDE 能力仍能成功返回：
  - 无头能力（搜索 / git / 缓冲区 / statPath 等）：由**无窗口核心**提供；
  - **诊断 / 格式化 / LSP**：由 **LSH（语言服务宿主）** 提供（不依赖窗口、不依赖扩展宿主、不依赖模型 C）；
  - 需要界面的动作（`ide.openFile` / `ide.showDiff` / 新终端 / 浏览器 / `dsh.ide.*`）：按第 5 节策略**自动唤起目标 workspace 窗口**（不抢焦点、可配置）或返回 typed 错误。

### 1.2 底线（不得突破）

- **产品形态铁律（台账 Q59，2026-12-22 用户定死，不可谈判）**：DSH-IDE 是、且永远是 DSH 桌面端的一个插件；多窗口/无窗口/LSH 不得演化为独立 IDE 产品、独立安装包、独立 Agent 运行时或独立常驻服务。关窗后台 main 与 LSH 都是**插件生命周期内**的按需组件（Host 管理、Q23 零残留、显式退出即停），不是 detached daemon；冲突方案默认拒绝，只有用户显式重新拍板才可修订。
- **B1 / B2 / B3 共存**：Desktop DSH（含 IDE 打开/后台时）、第三方插件、IDE 内 DSH 同时可用；同一 DSH Host Agent 后端。
- **P1–P4 安装可移植**：tgz 包内自包含，不耦合开发机路径 / 软链；运行时优先借用 DSH Desktop 自带 Node/Electron。
- **Q23 原样保留**：DSH Host 退出 / 被杀后，不允许任何 IDE 相关进程（含 IDE main、utility、LSH、语言 server、PTY、watcher）存活；1 s 级清零，旧探针继续守。
- **凭据只在 IDE main / Host**：不进入 renderer、不进入 LSH、不落明文新文件。
- **无隐藏窗口 / 无模型 C**：关闭窗口 = 窗口与渲染进程真实销毁；不留隐藏 BrowserWindow；不做 per-workspace IDE Core 服务。
- **DSH = 唯一 Agent 运行时**；不新增独立 Agents Window（契约 04）；无云 agent / 无 detached worker daemon。
- **AO 资源目标不变**：整套空闲工作集 −25%、IDE ≤ 1.05 GB、Host ≤ 0.55 GB、整套空闲 CPU ≤ 0.8%、`windowReady ≤ 500 ms`、`dshUsable ≤ 3000 ms`、进程数不增、tgz 只降不升（语言包 / 必要新资源按已定账口径处理）。
- 术语遵循 N1–N7，不隐喻：用「IDE 后台核心 / 无窗口模式 / 语言服务宿主（LSH）/ 目标窗口」等。

### 1.3 非目标（明确不做）

- **模型 A 隐藏渲染窗口**：用户已否决（关窗即真关闭）。
- **模型 C 独立 per-workspace IDE Core（含扩展宿主常驻）**：用户已否决；诊断/格式化/LSP 由 LSH 覆盖，不走模型 C。
- **模型 D 作为主方案**：不在 Host 插件另写一套完整 IDE 工具箱；LSH 只承担语言服务（诊断/格式化/LSP），不算模型 D。
- **无窗口保证任意 VS Code 扩展私有 provider**：非 LSP / 无独立 server 的扩展诊断与格式化，无窗口时不保证（窗口开着照常）；headless EH shim 仅列为后置备选（成本 ≈ 模型 C，不推荐）。
- **多根工作区**：仍保持 one window = one folder；`--new-window` 仅用于显式同 folder 第二窗例外。
- **终端跨关窗保活**：`ide.terminalTail` 在无窗口时返回 `no-window`（窗口关闭会终止其 PTY；不在本轮做无头 PTY 保活）。

---

## 2. 定稿架构（最佳方案总览）

**最终选择 = P0 多窗口正确性 + P1 模型 B（无窗口核心，负责非语言无头能力）+ P2 LSH（Host 侧语言服务宿主，负责诊断/格式化/LSP）**。
「窗口」彻底关闭、没有隐藏窗口；「后台」仅是无界面的 IDE main/utility 与按需的 LSH，由设置、空闲超时与显式退出控制。

```
DSH Host（唯一 Agent 运行时）
└─ Host 插件 packages/host
   ├─ 能力路由 / inbox / 会话 workspace 解析 / 生命周期状态机
   ├─ IDE 后台核心（模型 B）：IDE Electron main（无窗口）+ utility
   │    └─ 无头能力：ide.searchView / ide.scmStatus / ide.buffers(snapshot) / statPath
   ├─ LSH 语言服务宿主（Host 管理的按需 sidecar；Node/TS 起步，可换 Rust）
   │    ├─ 标准 LSP 客户端（JSON-RPC）
   │    ├─ json / css / html server：复用 staged app 内现有 server 入口（零新增 payload）
   │    ├─ ts / js：tsserver 薄适配（首选）或 typescript-language-server（称重后可选）
   │    └─ 其他语言：可配置 LSP 命令表（pyright / gopls / rust-analyzer / clangd…）
   └─ IDE Electron 进程树（单 main，多 BrowserWindow）
        ├─ 窗口 A：renderer + DSH shell + EH（窗口开着时的既有路径）
        ├─ 窗口 B：renderer + DSH shell + EH
        └─ 关最后一个窗口 → 销毁全部窗口/renderer/EH；main 转无窗口核心（可被空闲回收）
```

**路由总原则**：窗口开着时，`ide.diagnostics` / `ide.format` 仍走现有 renderer 路径（零回归、避免与 EH 重复起语言 server）；**无窗口**时 Host 把这两个能力路由到 LSH，其余无头能力走无窗口核心；UI 动作按策略自动开窗；都不行才返回 typed 错误，绝不假装成功。

---

## 3. 决策清单（Q1–Q8 定稿）

| 编号 | 议题 | 定稿 |
|---|---|---|
| 1 | 多窗口路由键与同 folder 策略 | 按 workspace 路由；同 folder 再次打开 → 聚焦已有窗口；默认不允许同 folder 多窗，仅显式 `--new-window` 例外。 |
| 2 | 关窗后「IDE 功能」范围 | 非语言无头能力（搜索 / git / buffers / statPath）由无窗口核心提供；诊断 / 格式化 / LSP 由 **LSH** 提供（覆盖有标准 LSP 或可独立启动 server 的语言，含 IDE 自带 JSON/CSS/HTML/TS）；**不同意模型 C**；非 LSP 扩展私有 provider 不在无窗口保证范围。 |
| 3 | 后台形态与分步 | **P0 多窗口正确性 → P1 模型 B → P2 LSH**（P2 与 P1 独立，可并行）；A 排除、C 否决、D 不做主方案。 |
| 4 | 无窗口 UI 动作策略 | 自动唤起目标 workspace 窗口（`focus:false` 后台起、不抢焦点）；可在设置关闭为 `no-window`；用户显式退出 IDE 后不再自动起，返回 `no-window` 并提示。 |
| 5 | 关窗默认行为与保留时长 | 默认「关最后一个窗口 = 进入后台」（窗口/渲染进程真实销毁，无隐藏窗口）；首次一次性提示；托盘/状态区显示「IDE 后台运行中 · 退出」；空闲回收默认 **30 分钟**可配（范围 15–30 或自定义；`0` = 关窗即全退）；显式退出立即停；Host 退出仍 1 s 级清零（Q23）。 |
| 6 | 预算口径 | 新增 S1–S6 六态；**S4（关窗后台空闲）独立小预算**（先测后定，不摊进「整体空闲 −25%」口径）；S6（回收后）零残留；多窗口每窗增量单列；LSH 活跃态（S5）按语言 server 实测记账。 |
| 7 | 旧决策修订 | Q4/Q8 改为「关窗后无头能力 + LSH 语言服务可服务；UI 能力按策略；Host 退出零残留（Q23 保留）」；Q13「语言能力不假装成功」落实为：有 server 真实返回，无 server 返回 typed `no-language-service`。 |
| 8 | 排期与文档 | 方案即本文 33 号；施工按 `开工提示词-多窗口与无窗口IDE能力.md`；P0 先做；P1 / P2 后续（可并行）；施工前不动代码。 |

### 3.1 关键默认参数（可配，施工时以配置为准）

- `background.enabled = true`（关闭最后一个窗口后保留 IDE 后台核心/LSH 能力）；`false` = 关窗即全退（旧行为）。
- `background.idleMinutes = 30`（`0` = 关窗即全退；最小 5）。
- `windowless.autoOpenWindow = true`（无窗口时 UI 动作自动开窗，不抢焦点）；显式退出后不自动起。
- `lsh.idleMinutes = 10`（语言 server 空闲回收）；`lsh.maxServers = 2`（LRU）；`lsh.startupTimeoutMs = 10000`；`lsh.diagnosticQuietMs = 180`，`lsh.diagnosticMaxMs = 2500`（与现有 `DIAG_WAIT_QUIET_MS` / `DIAG_WAIT_MAX_MS` 对齐）。
- `lsh.languages`：可配置 LSP 映射（命令 + args + 扩展名 + 根标记），内置 json/css/html/ts/js 默认项。

---

## 4. 现状缺口（事实底稿，2026-12-22 核对）

| 维度 | 现状（代码位置） | 影响 |
|---|---|---|
| 窗口模型 | 「One window = one folder」；Host 侧单 `idePid`（`controller.ts`）；`decideOpenIde`（`kernel/lifecycle/open-ide.ts`）live+path → `open-folder`，靠 VS Code CLI single-instance | 无 windows 注册表 / windowId / workspace↔window 绑定 / 焦点态；同 folder 语义未定义 |
| 能力取任务 | Host 单 inbox（`kernel/capability/inbox.ts`）；**每个窗口 renderer 各自 `startLoop()` 轮询同一队列**（`dshCapabilities.contribution.ts:139-170`，main 持凭据转发） | 多窗口抢同一队列 → 串窗（对 A 工作区的请求可能落到 B 窗口） |
| 凭据 / Peer | 单 EditorPeer + 单 credential（`adapters/dsh-channel/editor-session.ts`、`bridge.ts`；`dshLink.ts` 只在 main 持 credential） | 多窗共享 OK，但 job 无 `windowId`/workspace 目标与归属校验 |
| presence / 上下文 | 单布尔 presence（`inbox.ts`，35 s grace）；`ide.context` / auto-context 读当前 renderer 状态 | 多窗无法表达「A 开 B 关」；上下文不知取哪个窗口 |
| 关窗语义 | 最后窗口关闭 → Electron `window-all-closed` 退出（`platform/lifecycle/electron-main/lifecycleMainService.ts:300-337`，macOS 除外）；Host `watchIdeExit()` → `ideSurfaceClosed = true`（`controller.ts`）→ `getIdeSurfaceClosed()` 门禁 `ide.bus` 为 `surface-unavailable` | 关窗 = IDE 进程退出 = 能力全断；与 R2 冲突 |
| 进程模型 | IDE Electron 7 进程（main / renderer / shared-process / extensionHost / gpu / fileWatcher / network）；无 headless 模式；进程登记 `POST /dsh-ide/ide/process` + parent-PID 看门狗 + Job Object 绑定 Host | 需要先让无窗口时 IDE 后台存活；Windows/Linux 要补 `window-all-closed` 保活分支 |
| 能力面 | 11 项 `ide.*` 全注册在 renderer（`dshCapabilityHandlers.ts:79-101`）+ `dsh.ide.*` human handoff | 需要按能力分级路由（窗口 / 无窗口核心 / LSH / 自动开窗） |
| 诊断 / 格式化 | `ide.diagnostics` 读 `IMarkerService`（静默 180 ms / 上限 2.5 s）；`ide.format` 走 `formatDocumentWithSelectedProvider` + 保存 | 两者依赖 renderer + 扩展宿主；无窗口需 LSH |
| LSP 资源 | staged app 已有独立 server 入口：`extensions/json-language-features/server/jsonServerMain.js`、`css-language-features/server/cssServerMain.js`、`html-language-features/server/htmlServerMain.js`；`extensions/node_modules/typescript/lib/tsserver.js` 存在；`markdown-language-features` 无独立 server | LSH 可直接复用 JSON/CSS/HTML server，TS 需薄适配或打包 typescript-language-server |
| 资源基线 | IDE 空闲 1.195 GB（renderer 389 + main 156 + shared-process 144 + EH 137 + gpu 134 + fileWatcher 109 + network 54）；Host 0.649 GB | 资源/进程门禁需扩展到多窗口、后台态、LSH 活跃态 |

---

## 5. P0：多窗口正确性（独立收益，先做）

### 5.1 窗口注册表

- **windowId**：IDE main 为每个 BrowserWindow 分配（reload 不变；换 folder 不换窗则重绑 workspace）。窗口通过 C1 登记：`windowId`、`workspace`（realpath、Windows 大小写 / UNC / 短路径 / 符号链接归一化）、`focused`、状态 `opening | ready | closing`、`rendererPid` / renderer 身份。
- Host 维护 `windows: Map<windowId, WindowInfo>`；新增 C1 端点：`POST /dsh-ide/ide/window`（opened / ready / focus / blur / workspace-changed / closing / closed）与 `GET /dsh-ide/ide/windows`（内部诊断用）。
- 全局广播（主题 / 语言 / 设置 / 账号状态）→ 所有窗口；窗口级状态（active editor、selection）→ 按窗隔离。

### 5.2 路由优先级

显式 `target`（capability 参数 / DSH 会话 workspace）→ 同 workspace 的 `ready` 窗口 → 当前聚焦窗口 → 任一 `ready` 窗口（仅只读安全能力）→ 无窗口核心 / LSH（按能力）→ typed 错误。

- 焦点：`ensure-only`（`focus:false`）不抢焦点；后台窗口可无焦点存在。
- `auto-context` / `ide.context`：按 DSH 会话 workspace 匹配窗口；无窗口 → 无上下文且不报错；`ide.context.dirty` 带 `windowId`。
- 同 folder 二次打开：聚焦已有窗口（不新增）；`--new-window` 显式要求才允许第二窗，并记录冲突策略（不做跨窗缓冲区同步；调用需显式 target `windowId`）。
- 同一 DSH 会话被两个窗口同时打开：v1 单写者——首窗拥有会话，第二窗口只读 / 提示，避免双写。

### 5.3 集中式派发器（消除抢队列）

- **把 inbox 长轮询从 renderer 上移到 IDE main（唯一消费者）**：main 已经持有凭据（`dshLink.ts`）并转发 poll，天然可改为直接消费。
- main 取到 job 后按 `target` 派发：
  - 有匹配 `ready` 窗口 → IPC 给目标 renderer（带 `correlationId` + 超时），renderer 执行现有 `DshCapabilityHandlers`；结果回 main，由 main 统一 `complete` 并校验 `workerId`（如 `win:<windowId>:<rendererInstanceId>`）；
  - 无窗口且为无头能力 → main/utility 无头执行器执行（`workerId=headless:<kind>`）；
  - 无窗口且为语言能力 → Host 直接走 LSH（见 §7）；
  - 无可用目标 → typed 错误（§11），不静默跨窗。
- job schema 增 `target: { windowId?, workspace? }` 与 `required: 'ui' | 'headless' | 'any'`；`GET /dsh-ide/ide/inbox?windowId=…` 若保留仅作调试 / 兼容，派发以 main 为准。
- presence：由单布尔改为 per-window + `headlessReady: boolean`；`presenceListeners` 兼容层保留到切换完成。

### 5.4 启动/恢复与新窗口

- `/launch` 参数扩为 `{ workspace, newWindow?, background?, focus? }` → 返回 `{ windowId?, pid, reused }`；`/startup`、`/ide/notify` 等带 `windowId`。
- 恢复策略 `--dsh-restore-windows`、`lastSurface`、`startupWindow:last` 从二值扩展为多窗口语义：逐窗重放 folder；后台态不得把 `lastSurface` 误判为「IDE 已关闭」。
- 第二实例：沿用 single-instance lock；`second-instance` 与 CLI 参数解析 `--new-window` / folder / `--dsh-open-settings`，转发到已有 main；不同 `--user-data-dir` 的第二个 main 不共享凭据 / inbox。
- Windows 任务栏跳转 / 拖拽文件夹到窗口新建窗 / macOS dock reopen（无窗口 → 开窗并 attach 后台）。

### 5.5 验收（P0）

- folder A + B 两窗并存，交叉调用 `ide.openFile` / `ide.bus` 命中各自窗口（无串窗）；
- 同 folder 再次 `openIde` → 聚焦已有窗口（不新增）；
- `--new-window` 强制新窗；
- 关 A 窗 B 正常；focus 切换后 auto-context 取自对应窗口；
- 多窗主题/语言/设置/账号广播一致；同会话双开策略生效；`windowReady` 第二窗时延记录。

---

## 6. P1：无窗口核心（模型 B）

### 6.1 状态机

`stopped → starting → ready(windows: N) → windowless(background) → reaping → stopped`

- Host 侧 `ideSurfaceClosed` 拆成「无窗口」与「IDE 不可用」两件事；`ide.bus` 等门禁仅在 `stopped`（或显式退出）时返回 `surface-unavailable` / `no-window`；窗口无但后台核心可服务时不再门禁。
- **窗口关闭 = BrowserWindow / renderer / EH 真实销毁（无隐藏窗口）**；只保留无界面 IDE main（必要时 utility）。GPU 进程是否退出/显存占用由测量确认（S4 记账）。

### 6.2 生命周期策略

- **`window-all-closed` 分支**（`lifecycleMainService.ts:300-337`）：若 `background.enabled` 且 DSH Host 存活、非显式退出、未过空闲回收 → 不退出；否则照旧 `app.quit()`。macOS 保持系统默认语义并按同一状态机登记。
- **显式退出**（菜单 / 托盘 / DSH 设置「退出 IDE」）：立即停止无窗口核心与 LSH，标记 `explicitQuit=true`；后续调用返回 `no-window` 并提示如何重新打开，不自动起。
- **空闲回收**：无 in-flight job 且超过 `background.idleMinutes`（默认 30；`0` = 关窗即退，最小 5）→ 停 LSH 与语言 server、停无窗口核心，回到 S6 零残留；in-flight 引用计数 > 0 时不回收。
- **按需唤起**：S6 后收到无头能力请求（且非显式退出）→ Host 懒启动无窗口核心（预算：启动时延先测）；LSH 覆盖的语言能力直接由 Host 懒启动 LSH，不依赖 IDE main。UI 动作按第 4 节自动开窗（`focus:false`），窗口 attach 后台状态，避免二次冷启动。
- **关窗瞬间 in-flight job**：只读幂等 → 允许后台完成或重试；写操作 → 先落盘/报结果，或取消并返回 `retryable`；UI 类 → 失败 `window-closing`。
- **崩溃恢复**：main/core 崩溃 → Host 标记 + 按需重启（指数退避 + 崩溃循环上限）；renderer 崩溃 → 重建窗口并 attach；任务重试须幂等。
- **升级 / 停用 / 重装 / Host HMR**：先停旧后台与 LSH（Windows 文件锁）；`probe-installed-plugin-freshness` 扩展到后台态；新版首次调用按需再起；凭据轮换旧 credential 立即失效（`editor-session.ts` withdrawn 已有）。
- **多 Host**：插件被多个 Host 进程加载时，endpoint credential + generation 绑定；旧 Host 的 IDE 不挂新 Host（fail closed）。
- **父进程看管**：后台 main/utility/LSH/LSP 子进程全部进 Host Job Object + `--dsh-parent-pid` 看门狗（`DSH_PARENT_PID` 1 s 轮询、4 s 强退），保 Q23；`watchIdeExit` 在后台态改事件驱动，避免 1 s 轮询唤醒。

### 6.3 无窗口可提供的能力（无头核心）

| 能力 | 无窗口行为 | 实现要点 |
|---|---|---|
| `ide.searchView` | **可服务** | utility 内 ripgrep 工作区搜索（遵循 .gitignore / .dshignore；结果形状同现有） |
| `ide.scmStatus` | **可服务** | git CLI / Node git 服务读取仓库状态；与 Host 既有 HOST-TOOL `scm_status` 统一口径 |
| `ide.buffers` | **可服务（快照）** | 关最后一个窗口前 renderer 把打开的编辑器列表快照交给 main 持久化（可存 workspaceStorage 旁 DSH 专用文件）；无窗口读取快照并标 `stale:true`；空则返回空列表 |
| `statPath` 类纯 fs 操作 | **可服务** | 直接文件 stat/读取（workspace 边界 + `.dshignore`） |
| `ide.context` | `no-window` | 无活动编辑器上下文；不产生 auto-context |
| `ide.openFile` / `ide.showDiff` | 自动唤起窗口（策略 A）或 `no-window` | 目标 workspace 无窗口 → `/launch {workspace, focus:false}` 后执行；proposal 内容随 args 携带 |
| `dsh.ide.newTerminal` / `openBrowser` | 自动唤起窗口后执行，或 `no-window` | 窗口态命令 |
| `ide.terminalTail` | `no-window` | 终端会话为窗口作用域，关窗终止 PTY（不做无头 PTY 保活） |
| `ide.testFailures` | `no-window` | 测试运行在窗口/扩展宿主 |
| `ide.bus` | `no-window` | 命令服务在 renderer；只允许白名单核心命令（如有） |
| `ide.diagnostics` / `ide.format` | **LSH 可服务（LSP 语言）**；否则 `no-language-service` / `no-window` | 见 §7（窗口开着时仍走 renderer 路径） |

> 注：`ide.context` / auto-context 在无窗口时静默为空/无上下文；不要让 auto-context 在后台态报错或阻塞。

---

## 7. P2：LSH 语言服务宿主（关窗后诊断/格式化/LSP）

### 7.1 目标与位置

- **目标**：无窗口时 `ide.diagnostics` / `ide.format` 仍可用，覆盖标准 LSP / 可独立启动 server 的语言；**不加载 Workbench、不加载扩展宿主、不保留窗口、不做 per-workspace core**。
- **归属**：Host 插件（`packages/host`）管理的**按需 sidecar 进程**（Node/TS 起步；后续按 AO 测量闸可换 Rust sidecar）。不放进 renderer/EH；不放 IDE main（这样 IDE main 被回收或从未启动也不影响 LSH）。
- **运行时**：借 DSH Desktop 自带 Node/Electron（`ELECTRON_RUN_AS_NODE=1` 等，Harness 借用优先）；语言 server 脚本从包内 app 资源定位（P1–P4，禁止指向开发机路径）。
- **协议**：LSH ↔ Host 用本地 stdio JSON-RPC（内部契约，不对外暴露 URL/端口，无凭据）；LSH ↔ 各语言 server 用标准 LSP JSON-RPC（`vscode-jsonrpc` / `vscode-languageserver-protocol` 纯 JS，或 Rust 实现）。

### 7.2 语言覆盖与服务发现

| 语言 | 实现 | 说明 |
|---|---|---|
| JSON / JSONC | staged app 已有 `extensions/json-language-features/server/jsonServerMain.js`（`--stdio`） | 零新增 payload |
| CSS / SCSS / LESS | staged app 已有 `extensions/css-language-features/server/cssServerMain.js` | 零新增 payload |
| HTML | staged app 已有 `extensions/html-language-features/server/htmlServerMain.js` | 零新增 payload |
| TypeScript / JavaScript | **首选 tsserver 薄适配**（复用 `extensions/node_modules/typescript/lib/tsserver.js`，只实现 diagnostics / formatting 所需请求）；若适配面过大再考虑打包 `typescript-language-server`（需称重记账、不违反 tgz 口径） | tsserver 协议 ≠ LSP，必须适配层 |
| 其他语言 | 可配置 LSP 表：命令 + args + 扩展名 + workspace 根标记（默认不含：pyright / gopls / rust-analyzer / clangd 等由用户或后续内置配置） | 不把重型 server 打进包 |
| Markdown | v1 不覆盖（`markdown-language-features` 无独立 server） | 返回 `no-language-service` |

- **语言识别**：按 file extension + languageId 映射；未知语言或未配置 LSP → `no-language-service`（不假装成功）。
- **工作区根**：按 DSH 会话 workspace / 请求 `path` 解析（与 C1 路由同一归一化）；跨 workspace 路径在 LSH 侧再次校验拒绝。

### 7.3 LSH 行为细节

- **初始化**：按 `(workspaceRoot, languageId)` 惰性启动对应 server；`initialize`（rootUri / capabilities：diagnostics、documentFormatting）+ `initialized`；文件变化用 `workspace/didChangeWatchedFiles`（由 LSH watcher 或 Host 通知）。
- **文档同步**：对请求目标文件从磁盘读取内容（无窗口状态下的最新落盘内容）→ `textDocument/didOpen` / `didChange`（如已打开）→ 请求 → 结束后按需 `didClose`（或缓存 idle 文档）。
- **诊断**：`ide.diagnostics`（file 范围）→ 打开目标文件、等待 `publishDiagnostics`/pull diagnostics 稳定（沿用现有静默 180 ms、上限 2.5 s 的语义），返回与现有 `readDiagnostics` 相同形状（items / count / truncated / path），过滤 `.dshignore`；workspace 范围 → 返回 LSH 已缓存诊断（来自被分析过的文件），不做全盘扫描（文档标明语义，不夸大）。
- **格式化**：`ide.format`（`{ path }`）→ `textDocument/formatting` → 在内存应用 `TextEdit[]` → 原子写回磁盘（保持原 EOL/编码；不读 VS Code format-on-save 设置，按 server 配置如 `.prettierrc` / `tsconfig` 等）→ 返回 `{ path, formatted: true }`；无 provider / 无改动 → 与现有一致 `{ path, formatted: false, reason: 'no formatter' }`（或 `formatted:true` 无改动，按现有语义测试对齐）；`.dshignore` 拒绝同现有逻辑。
- **超时/取消**：每请求可取消（CancellationToken 映射到 LSP `$/cancelRequest`）；初始化 10 s 超时；server 无响应按 typed 错误返回（不挂死）。
- **状态懒清理**：server 空闲 `lsh.idleMinutes`（默认 10）关闭；最多同时 `lsh.maxServers`（默认 2）个，LRU 淘汰；CPU 看门狗超阈值强制回收；LSH 自身在所有 server 停且超过短 grace 后退出（S4 近零占用）。

### 7.4 Host 路由与能力契约

- Host 在收到 `ide.diagnostics` / `ide.format` 时：
  1. 若存在匹配 workspace 的 `ready` 窗口（且未处于 windowless 状态）→ 走现有 C1 → 窗口 renderer 路径（零回归；避免与 EH 双起 server）；
  2. 否则 → 若该语言由 LSH 覆盖且未被显式退出禁止 → 直接调用 LSH（不需要 IDE main；返回同形状；响应可加 `provider: 'lsh'` 便于诊断，不破坏 DSH 消费）；
  3. LSH 未覆盖 / server 缺失 → typed `no-language-service`；
  4. 显式退出后 / 设置关闭 → `no-window`。
- 窗口关闭瞬间已在 renderer 执行的诊断/格式化：按 in-flight 规则完成或返回 `window-closing`；不把半截结果当成功。
- `.dshignore`、workspace 边界、DSH 会话 workspace 解析在 Host 与 LSH 双侧复核。
- **与窗口重开的关系**：窗口重新打开并 ready 后，Host 切回 renderer 路径；LSH 对应 workspace 的 server 在短 grace 后关闭（避免双份内存）；窗口再关后，LSH 下次调用时按需重新拉起。

### 7.5 资源账（LSH）

- **S4（关窗后台空闲）**：LSH 无活跃 server 时自行退出 → 不占常驻内存（仅可能剩 IDE main/utility，按 P1 预算）。
- **S5（后台被调用中）**：LSH client（Node sidecar ~30–60 MB，视运行时/打包；Rust sidecar 目标 ~5–15 MB）+ 目标语言 server（JSON/CSS/HTML 通常几十 MB；tsserver / rust-analyzer 视项目可到 100–500 MB 级）——需实测记账，计入 S5 活跃态而非空闲预算；空闲回收后回到 S4/S6。
- **进程数**：S4 空闲无 LSH/语言 server；S5 活跃允许 `LSH 1 + 语言 server ≤ lsh.maxServers` 的临时进程，全部在 Host 进程树内登记、看门狗可回收；S6 零残留。
- **不重复起 server**：窗口开着用 EH 路径时，LSH 不启动同语言 server；窗口关闭后才按需起 LSH。

### 7.6 Rust 的位置（按 AO 测量闸）

- **不重写语言分析本身**：TS/JS 用 tsserver/prettier/oxc、Rust 用 rust-analyzer、Python 用 ruff/pyright 等；用 Rust 重写语言语义分析成本高且与生态脱节。
- **Rust 可用于**：① LSH 管理器 sidecar（JSON-RPC 多路复用、进程监管、诊断缓存）替代 Node 客户端；② 对支持的语言优先配置 Rust 原生工具（rust-analyzer / ruff / biome / oxc / taplo）。
- **纪律**：v1 先用 Node/TS 的 LSH 落地（复用纯 JS LSP 库、开发快）；若实测 Node 客户端常驻开销成为 S5/S4 问题，再按 AO-6（NAPI 单 crate 优先，sidecar 过测量闸、进进程账、零残留证明）评估 Rust sidecar；新增二进制需称重（tgz 只降不升，语言包已有单列豁免口径，不重复开口子）。

### 7.7 覆盖边界（必须写进文档与错误提示）

- **保证范围**：有标准 LSP 或可独立启动 server 的语言（JSON/CSS/HTML/TS/JS 默认覆盖；其余配置后可覆盖）。
- **不保证**：仅由 VS Code 扩展私有 API 实现、无独立 server 的 provider（例如某些 lint/格式化扩展）；Markdown（v1）；依赖 VS Code 主题/UI 的功能。
- **备选（未采用）**：抽扩展宿主 + 最小 `vscode` API shim（headless EH）可覆盖任意扩展 provider，但每工作区常驻 ~137 MB+（本机 EH 实测）且需长期追上游 API，成本接近模型 C，不推荐；仅当将来「必须覆盖非 LSP 扩展」时另立专项。

---

## 8. 协议 / 契约变更（C1 / C4 / LSH 内部）

### 8.1 C1（EditorPeer，`dshProtocol.ts` 单源 + `gen-peer-paths.mjs` → `paths.ts`）

- 窗口注册/事件：`hello` 带 `windowId` + `workspace` + `rendererPid`；新增 `POST /dsh-ide/ide/window`（opened / ready / focus / blur / workspace-changed / closing / closed）与 `GET /dsh-ide/ide/windows`。
- 任务目标：job 增 `target: { windowId?, workspace? }` 与 `required: 'ui' | 'headless' | 'any'`；`result` 带 `workerId`（main 校验归属）。
- presence：per-window + `headlessReady: boolean`；`presenceListeners` 兼容层保留至切换完成。
- `/launch`：`{ workspace, newWindow?, background?, focus? }` → `{ windowId?, pid, reused }`；`/startup`、`/ide/notify` 带 `windowId`。
- `/ide/process` / 资源上报：后台 main / utility / LSH / 语言 server 全部进进程登记；`watchIdeExit` 事件驱动化。

### 8.2 C4（`__DSH_IDE__`）

- 注入 `windowId`；`runCommand` / bus 目标窗口；`dsh.ide.*` 命令按「当前窗口（宿主 DSH surface 所在窗口）优先，其次 workspace 窗口」路由。

### 8.3 LSH 内部接口（Host ↔ LSH，stdio JSON-RPC）

- `lsh/initialize({ version, workspaceRoots? })`
- `lsh/status()` → `{ servers: [{ workspaceRoot, languageId, pid, state, lastUsedAt }], lru }`
- `lsh/diagnostics({ workspaceRoot, path, scope: 'file' | 'workspace', waitStable? })` → 与 `ide.diagnostics` 同形状报告
- `lsh/format({ workspaceRoot, path })` → `{ formatted, reason? }`
- `lsh/shutdown()` / 事件 `lsh/serverExit`、`lsh/log`（只读 trace）

### 8.4 兼容与错误

- 新旧窗口/协议短时并存：缺 `windowId` 按 `default` 处理（仅过渡期）；未知 target → `workspace-mismatch` / `no-window` typed 错误。
- 错误码：`no-window`、`window-closing`、`workspace-mismatch`、`version-mismatch`、`background-unavailable`、`no-language-service`、`reaped`、`server-start-failed`（带 `retryable` 分类）。
- `gen-peer-paths --check` 继续守表。

---

## 9. 资源、测量与预算（并入 AO）

### 9.1 新增状态（`dsh-opt-env` / `dsh-opt-baseline` / `dsh-opt-connected` 的 `wholeStack` 采样纳入）

- **S1** 无 IDE（从未启动）；**S2** 单窗开；**S3** N 窗开（N=2，量每窗增量）；**S4** 关窗后后台空闲（无窗口核心 idle，LSH/server 已退出）；**S5** 后台被调用中（LSH + 语言 server 活跃）；**S6** 关窗后空闲回收 → 回到 S1 零残留。
- S4 独立小预算（先测后定，初拟量级 ≤ 100–150 MB，测后钉死），**不摊进**「整体空闲工作集 −25%」达标口径；S2/S3 与 S1/S2 差值为多窗增量，单列。「整套空闲 CPU ≤ 0.8%」在 S1/S2/S4 量；S5 活跃只记账不纳入空闲 CPU。
- 「进程数不增」口径：S1/S2 与改造前同量级；S4 后台态为已批准的进程预算（列明 main/utility 数量）；S6 = S1 零残留；LSH/server 在 S4 不得常驻（空闲即退出/停止）。

### 9.2 门禁调整

- `PROCESS_MANIFEST` / `probe-resource-gates` / `probe-resource-live`：「关窗后零残留」改为「进入 stopped 后零残留（S6）」；S4 后台态是合法状态（新增场景断言）。
- 新增探针：多窗口路由/不串窗、无窗口核心能力、LSH 诊断/格式化、显式退出、空闲回收、后台 attach 重开、Host 强杀零残留、升级/HMR 停旧后台。
- `dsh-opt-gates` 18/18 扩展新场景后仍需全绿；CDP 审计 + 真机手动验收仍按纪律（不伪造）。
- `watchIdeExit` 后台态事件驱动（避免 1 s 定时唤醒）。

---

## 10. 安全、隔离、共存与可移植

- **凭据**：仍只在 main / Host；LSH 不接触 credential（Host 通过本地 stdio 调 LSH）；不新增明文凭据文件；`windowId` / `workerId` 只做路由与归属校验，不是鉴权。
- **renderer 隔离**：main 记录 IPC sender → windowId 映射；renderer 不能冒领非本窗口 job；结果 `workerId` 校验归属；取消后迟到结果丢弃。
- **工作区边界**：LSH 与无窗口核心以 workspace root 限定；路径规范化（Windows 大小写 / UNC / 短路径 / 符号链接）后再判断；跨 workspace 显式拒绝；`.dshignore` 生效（diagnostics 过滤 / format 拒绝）。
- **无窗口副作用**：后台只记只读 trace/ledger；不弹对话框/通知（需交互的扩展 API 在无窗口返回 `no-window` 或转后台通知，不挂起等待）。
- **B1/B2/B3 共存**：`probe-host-isolation` / `probe-plugin-coexistence` / `probe-desktop-ide-coexistence` 增加「IDE 后台态 + Desktop 同开」「多 IDE 窗 + Desktop 同开」「LSH 活跃 + Desktop」场景。
- **P1–P4**：tgz 内 app 自包含；后台/LSH 仍不引用开发机路径；升级/重装先停旧后台（Windows 文件锁）；`probe-installed-plugin-freshness` 覆盖后台/LSH 态。

---

## 11. 体验、设置与错误语义

- **首次关最后一个窗口**：提示一次「IDE 继续在后台提供能力；30 分钟无使用自动退出；可在设置关闭」；托盘/状态区显示「IDE 后台运行中 · 退出 / 重新打开 IDE」。
- **设置项**：`关闭窗口后保持 IDE 能力`（默认开）、`后台空闲回收分钟`（默认 30，0=关窗即退，≥5）、`无窗口时自动打开工作区窗口`（默认开，不抢焦点）、`语言服务空闲回收分钟`（默认 10）、`语言服务最多常驻数`（默认 2）、`语言服务映射`（LSP 配置表）。
- **显式退出**：立即停无窗口核心与 LSH；之后调用返回 `no-window` 并提示如何重新打开；不自动唤起窗口/不自动起 LSH。
- **窗口自动唤起**：`focus:false` 后台启动；完成后可给一次轻提醒（不阻塞 DSH 返回）；若启动失败 → `background-unavailable` / `window-closing` 带 retryable。
- **错误语义**：见 §8.4；给 DSH 明确「可重试 / 不可重试」分类；文案不隐喻。
- **可观测性**：多窗口日志按 windowId 路由/聚合；trace 事件（window open/close、job route、background reap、lsh start/stop/format/diagnostics）可开关；只读诊断入口沿用 `GET /dsh-ide/ide/process` 聚合账，不吐 cmdline/env。

---

## 12. 测试与验收矩阵

### 12.1 多窗口（P0）

- folder A + B 两窗并存，编辑状态独立；对 A 的 `ide.openFile` / `ide.bus` 命中 A 窗、B 同理（交叉用例防串窗）；
- 同 folder 二次 `openIde` → 聚焦已有窗（不新增）；`--new-window` 行为与冲突策略；关 A 窗 B 正常；
- focus 切换后 auto-context 取对应窗口；多窗主题/语言/设置/账号广播一致；同一 DSH 会话双开冲突策略；`windowReady` 第二窗时延；reload 保留 windowId；换 folder 重绑。

### 12.2 无窗口核心（P1）

- 开 IDE → 关最后一个窗口（无隐藏窗口）→ DSH 调 `ide.searchView` / `ide.scmStatus` / `ide.buffers` 成功且形状一致；`ide.context` / `terminalTail` / `testFailures` / `ide.bus` 返回 typed `no-window`；
- `ide.openFile` / `showDiff` / `newTerminal` / `openBrowser` 按设置自动唤起窗口（不抢焦点）或 `no-window`；
- 重开窗口 attach 后台状态（不二次冷启，编辑区正确）；关窗瞬间 in-flight job 行为；
- 显式退出后不再自动起；空闲超时 → S6 零残留；Host 退出/强杀 → 无残留（Q23 旧探针照绿）；插件停用/升级/重装 → 旧后台停、新后台按需起；kill main / renderer 崩溃恢复；反复开-关-开 N 轮无泄漏；系统睡眠唤醒状态一致。

### 12.3 LSH（P2）

- 关窗后 `ide.diagnostics`（file / workspace 范围）与 `ide.format` 对 JSON / CSS / HTML / TS / JS 正确返回；format 实际修改落盘文件；
- 路径不在 workspace → 拒绝；`.dshignore` 过滤/拒绝；无对应语言 / Markdown → `no-language-service`；
- 语言 server 缺失 / 启动失败 / 崩溃 → typed 错误 + 退避重启、不挂死；诊断等待静默与超时符合 180 ms / 2.5 s 语义；
- 窗口开着时走 renderer 路径且 LSH 不重复起同语言 server；窗口关闭后 LSH 按需拉起；窗口重开 LSH 回收；多 workspace LRU（≤2）与空闲回收；
- LSH 进程/语言 server 全进进程登记；LSH 空闲退出；S5 活跃内存/进程实测记录。

### 12.4 测量与门禁

- S1–S6 工作集/进程数/CPU/句柄；`wholeStack` 采样含后台态与 LSH 活跃态；`probe-resource-gates` / `probe-resource-live` 新口径；`dsh-opt-gates` 18/18 扩展场景；B1/B2/B3 三探针扩展；CDP 审计；真机手动验收清单（多窗口、关窗保活、LSH、自动开窗、退出清理、托盘/提示）。

### 12.5 安全

- renderer 无法取非本窗口 job；无 credential 暴露到 renderer/LSH；跨 workspace 拒绝；日志/trace 不含敏感内容；不同 user-data-dir 隔离。

---

## 13. 阶段计划（施工顺序；未开工不动代码）

| 阶段 | 内容 | 完成判据 |
|---|---|---|
| **P0 多窗口正确性** | 窗口注册表、集中派发器（IDE main 单消费者）、per-window presence / auto-context、同 folder 与 `--new-window`、C1/C4 协议扩展、多窗探针 | 多窗口交叉用例不串窗；现有门禁 / 探针 / CDP 审计全绿；S2/S3 基线记录 |
| **P1 无窗口核心（模型 B）** | `window-all-closed` 保活分支、状态机、无头能力（searchView / scmStatus / buffers / statPath）、UI 自动开窗策略、显式退出与空闲回收、attach 重开、崩溃/升级处理 | 关窗后无头能力成功；S4/S5/S6 采样与预算；Q23 旧探针 + 新探针全绿 |
| **P2 LSH 语言服务** | Host 侧 LSH sidecar、LSP 客户端、复用 JSON/CSS/HTML server、TS/JS 适配、可配置 LSP 表、Host 无窗口路由、生命周期/预算/探针 | 关窗后 diagnostics/format 对默认语言成功；有 typed 错误边界；S5 实测；门禁全绿 |
| **P3 可选（后置）** | 按测量再评估 Rust sidecar / 更多语言配置 / （仅当必须覆盖非 LSP 扩展时）headless EH 专项 | 先测量再立项，不在本轮范围 |

> P2 与 P1 代码路径相对独立（LSH 在 Host 侧，不依赖 IDE main 保活），可并行开工；若单人施工按 P0 → P1 → P2 顺序。P0 是 P1/P2 的前提（无串窗与窗口注册表）。

---

## 14. 风险与回退

- **多窗口派发改造**：影响所有 IDE 能力的路由；回退 = 特性开关关闭（回旧轮询）或整提交 revert；先落窗口注册表与 per-window presence（无行为破坏）。
- **`window-all-closed` 保活**：违背系统默认直觉；设置 `background.enabled`（默认按第 3.1 节，可关 = 旧行为）；首次提示与托盘状态；显式退出始终立即停。
- **后台泄漏 / 僵尸**：Job Object + parent-PID 看门狗 + 空闲回收 + 进程注册表；Q23 旧探针持续守；S6 零残留门禁。
- **LSH 兼容性**：只承诺 LSP 语言，typed `no-language-service`；TS tsserver 薄适配失败则退到打包 typescript-language-server（称重记账）；server 崩溃隔离在 LSH/子进程，不影响 Host。
- **体积**：默认 0 新增 server payload（复用包内 JSON/CSS/HTML server / tsserver）；若打包 typescript-language-server 需称重并记账；Rust sidecar 需测量闸。
- **与 AO-15/16/18 联动**：多窗口广播主题（AO-15 单契约每窗独立）；切语言自动重启全窗并恢复（AO-16）；语言包版本跟随 VS Code 版本（AO-18）；账号状态多窗同步、登录授权浏览器页去重（AO-14）。
- **与 29 Overlay 方案**：互不阻塞；施工前若同轮有未提交 overlay 改动按各方案纪律隔离。

---

## 15. 关联文档

- 决策真源：[`docs/笔记/重写决策台账.md`](../笔记/重写决策台账.md) §15 AO-17、Q4/Q8/Q13/Q23。
- 底稿与设计空间：[`31-整体架构优化方案.md`](./31-整体架构优化方案.md) §15（含 §15.3.12 模型 C 性能/资源评估、§15.3.13 LSH 备选）、§12–§16。
- 施工记录：[`32-整体架构优化记录.md`](./32-整体架构优化记录.md) §8（AO-17 讨论/拍板过程）。
- 施工提示词：[`开工提示词-多窗口与无窗口IDE能力.md`](./开工提示词-多窗口与无窗口IDE能力.md)。
- 既有契约：[`docs/architecture/03-骨架与触点.md`](../architecture/03-骨架与触点.md)（进程骨架 / C1–C4 触点）、[`04-Workbench契约基线.md`](../architecture/04-Workbench契约基线.md)（产品事实与不新增独立 Agents Window 等）。
- 资源口径与门禁：[`23-整体优化方案.md`](./23-整体优化方案.md) §5、[`24-整体优化记录.md`](./24-整体优化记录.md) §9、`scripts/dsh-opt-*.mjs`。

## 16. 留待施工时确认的细节（不属于方案未决）

- TS/JS 选 tsserver 薄适配还是打包 `typescript-language-server`：按实现成本 + tgz 称重决定（默认薄适配）。
- S4 后台预算数值：先按 AO 阶段 1 口径实测再钉死（初拟量级 ≤100–150 MB）。
- 托盘/状态区具体载体（DSH 状态条 / IDE 托盘菜单）沿用现有 UI 规范实现。
- 默认空闲分钟数按 §3.1（30 分钟）落地，用户可在设置修改。