# DSH-IDE 控制面契约

> 权威边界。与其它文档冲突时以本文为准。索引：[`README.md`](./README.md)。  
> 产品：DSH-IDE = Host 插件 `dsh-ide-plugin` + Code-OSS 壳（非上游 VS Code fork 合入目标）。  
> **目标形态：** Part 容器原生集成；交织 = Cursor IDE 机制（非 Cursor Chat 视觉/IA）。程序：[`形态重构`](./DSH-IDE-形态重构-Cursor对齐.md)。能力通道：[`给DSH补充能力`](./DSH-IDE-给DSH补充能力.md) §2–§3（**R8**）。缺陷：[`缺陷根因清单`](./DSH-IDE-缺陷根因清单.md)。问题状态：[`known-issues`](./known-issues.md)。  
> 路线：DSH Host = 唯一 Agent 运行时；IDE 拥有编辑器事实面；禁止平行第二 Chat；hand-off 经 `__DSH_IDE__` / inbox。  
> **宿主硬约束 / 产品底线（§0.0）：** Desktop + 第三方插件 + IDE 内 DSH **同时可用**（同一 Host；无第二 harness）。  
> **安装可移植（§0.0）：** 插件**不得**耦合本机开发环境。开箱故事：干净机只装 DeepSeek Harness + **含 IDE app** 的本插件 tgz 即可用（**Harness 借用优先**压体积）。细则 → 下文「安装可移植 · 产品定案」。  
> **产品秉持（§0.0）：** 对 DSH 本体与其他插件**无伤**；**高性能**；**低占用**；**体积小**；**操作舒适**；**token / 上下文占用小**。  
> **文风：** 可验证技术术语与可判定条件；禁止隐喻与口语化表述。

## 0. 产品形态（规格 / 单路径）

**规格摘要：** IDE 拥有 Explorer / Editor / Terminal / Diff / Integrated Browser；DSH 拥有会话、模型、工具、审批与对话 UI；**一窗 = 一个 opened folder = 单 DSH workspace 身份**（对齐 Cursor IDE；不对齐 Cursor Agents / Desktop 多工作区台）；同窗人机手势经 `__DSH_IDE__.runCommand`，模型工具经 EditorPeer `ide.*` inbox；禁止在 Rightbar 注册第二套文件树、终端或文档预览。
**产品身份：** 既有 ModuleLoader / slots / CanvasHost 表面（Sessions、Conversation、Settings、工具 rightbar）保持挂载路径连续，并须为宿主盒一体化做深度适配（表面连续性 ≠ 视觉冻结）。禁止平行 UI 栈替换后流量切换。能力台账服从本形态（程序 M1–M3）。

| 面 | 规格 | 单路径 |
|---|---|---|
| 对话 | 仅挂载 **既有** DSH CanvasHost 产品面 | `dsh.toggleChat` → `revealDshProductChat` → `DshChatViewPane`；禁 stock Chat；禁替换为 Cursor Chat 视觉/IA（程序 §0.1a） |
| **DSH 表面连续性（允许深度适配）** | 视图容器、Sessions、Conversation、Settings、工具 rightbar | 既有挂载树上为宿主盒布局根做根因适配；禁止平行替换为 Cursor/stock Chat；连续性 ≠ 视觉冻结；程序 §0.1a / M2 |
| **工作区身份** | 本窗作用域 = IDE 已打开文件夹 | 见 §0.1；Sessions 侧栏 = 本文件夹作用域；禁止 IDE 内多 workspace 台 |
| 蓝字 / `@file` / Chip / 工具路径 | IDE 编辑器打开并跳行 | client `isDshIdeShell` → `dsh.ide.openFile`（handlers 与 `ide.openFile` 共用；mention `#L` 优先、Chip label `(L)` 作回退解析）；**不** `openResource` → Rightbar `text` |
| **显式附加（机制对齐 Cursor IDE）** | 菜单 / `#L` / **拖放** → Composer Chip（非路径展开） | `__DSH_IDE__` Chip API；**G17**：Host 插件认 IDE MIME→Chip（耦合 §3.0）；禁 stock `ChatDragAndDrop`；见[形态重构程序](./DSH-IDE-形态重构-Cursor对齐.md) |
| 回合变更卡 | IDE Diff | `dsh.ide.showDiff`（与 `ide.showDiff` 共用）；IDE **不**注册 `changes-review` |
| Files / 工作区树 | stock Explorer | `ui-sidebar-files` 在 IDE early-return；禁 Rightbar Files |
| Terminal | stock Terminal | `ui-sidebar-terminal` 在 IDE early-return；人机 `dsh.ide.newTerminal` |
| 文档预览 | VS Code 默认编辑器关联 | `ui-sidebar-documentpreview` 在 IDE 整包不注册 |
| Browser | Integrated Browser | `workbench.action.browser.open`（既有 handoff） |
| Rightbar | 仅工具类标签 | 每 kind 独立 IDE 编辑器标签；无第二套 FS / 终端 / 预览 |
| 模型工具 | **取消过滤**；双方可用 → Host tool（**须 DSH `defineTool` 写法** · 台账 §2.1）；需 IDE → IDE 能力；编排/确认/子 Agent 不收；文件/shell 主路径 DSH | 能力台账 §2–§3；人机 `dsh.ide.*` |
| Host 插件包 | L1–L4 一事一房 | `dsh-ide-plugin` catalog / launch / peer / agent；**优先借用** Harness 已提供运行时/资源（含 Electron，不限 Electron） |
| 标题栏 Command Center | 聚焦文件后背景文案跟随活动编辑器（对齐 Cursor） | 见 §0.2；**仅** `window.title` 模板变量；禁止硬编码应用名 / Modified / 文件名 |
| **宿主盒布局适配（全表面）** | 凡 DSH 表面随 **整窗 + Part + ViewPane + EditorPane 标签/分栏** 宿主维度重排，且满足视觉质量验收 | 见 §0.3 / **G14 · 程序 M2 未关闭**（高度轴局部实现 ≠ 验收关闭）；禁 Desktop 整页布局嵌入窄宿主；禁仅测外框宽 |
| Activity Bar 账号头像 | 悬浮/单击/双击/右键语义符合 §0.4 | **未实施 · G15 · 程序 M5** |

Desktop DSH（非 IDE 壳）路径不变：多 Workspace 台、蓝字 Rightbar 预览、Files / Terminal 仍注册。

### 0.0 宿主兼容 · 隔离 · 防冲突（硬约束 · 全程）

**规格：** `dsh-ide`（Host 插件）+ DSH-IDE 壳是 DSH 的**加性**编辑器产品面。安装、启用、运行、卸载本插件，**不得**破坏宿主 DSH Desktop 的正常使用，也**不得**破坏同 profile 内其他插件的正常使用。兼容性是产品约束，不是可选优化。

#### 产品底线（三条面同时成立 · 不可降级）

DSH-IDE 与 DSH Desktop **共用同一 Host / 同一 Agent 后端**（R4：无第二 harness）。装载 `dsh-ide` 之后，下列三条**必须同时成立**；任一失败即 §0.0 不合格，不得用「IDE 优先」「临时挂载」「presence 全量」等借口绕过：

| # | 面 | 必须成立 | 标尺 / 反例 |
|---|---|---|---|
| **B1** | **Desktop DSH** | 独立 Desktop 窗口发消息、跑工具、审批、会话 UI **正常**；即便 IDE 窗口已打开、inbox long-poll 活跃 | Cursor/VS Code：Agents 窗 ⊥ IDE 窗。反例：**IDE-DEF-34**（presence 把 `ide_*` 挂进共享 tools → Desktop 上游 0 字节） |
| **B2** | **同 profile 第三方插件** | better-sidebar / archive 等 sibling **正常**；本插件 apply/unload 不删其 patch、不改其磁盘树、不因其或本插件故障拖垮 Host | `cordis.patch.yml` 只插入；`probe-plugin-coexistence` / `probe-host-isolation` |
| **B3** | **IDE 内嵌 DSH** | CanvasHost 上 Sessions / Conversation / Settings / 工具 rightbar **正常**（同一后端、同一会话真相源）；IDE 只补编辑器事实面与壳，不另起 Agent | 禁第二 ChatService；禁为保 Desktop 而关掉 IDE 内 DSH |

**推论（实现闸）：** 共享 Host Agent 上的全局 hooks / tools 注册 / inbox await **不得**以「IDE 开着」为条件污染 Desktop 请求面或阻塞 Desktop 回合；IDE 专属能力须 **会话作用域** 或非阻塞旁路（见能力台账 §2 · **IDE-DEF-34**）。卸载本插件后 Desktop / sibling 行为须可回到未装时的基线。

#### 安装可移植（不耦合本机开发环境 · 硬约束 · 全程）

**规格：** `dsh-ide` 的**产品安装路径**与**开发者工作树调试路径**必须分离。他人下载并安装本插件后，在**无本仓 checkout、无开发者本机绝对路径**的环境下，须能启用、启动 IDE、跑 B1–B3。开发机上的软链 / 手写配置只允许作为**本地便利**，不得成为产品前提。

| # | 必须成立 | 禁止 / 不合格信号 |
|---|---|---|
| **P1 产物安装** | 官方/推荐安装来自可分发产物（`dsh-ide-<version>.tgz` 或 Plugins → Add plugin 的等价安装）；profile 内包为**已安装副本**（真实目录或包管理器安装结果） | 产品文档或默认流程依赖 `node_modules/dsh-ide` → 开发者工作树 **SymbolicLink / junction**；「必须 clone 本仓才能用」 |
| **P2 无开发机路径** | 默认配置**不**写入、**不**要求开发机绝对路径（如某台机器的 `D:\DSH-IDE`、`/Users/…/DSH-IDE`）；`appDir` 可省略，由安装布局 / 环境变量 / 包内约定路径解析 | 把 checkout 路径写进 `cordis.patch.yml` / 用户配置并当作可分发默认；硬编码他机或本机仓库根 |
| **P3 可发现依赖** | Host peer、**Harness 已装运行时/资源（优先借用，Electron 是其中一项）**、编译后的 IDE app（`package.json` + `out/main.js`）优先经**插件包内约定相对路径**发现；亦接受环境变量作旁路；同机可复现 | 运行期依赖「本仓某绝对路径下的源码树」；把开发机 checkout 写进**可分发**配置；Harness 已有却再打一份进插件 |
| **P4 开发便利隔离** | 开发者可用软链、手写 `appDir`、checkout 旁路加速迭代；此类路径**不得**进入发布说明的「必装步骤」，也不得打进面向他人的默认 profile 补丁 | 把开发便利误写成产品安装契约；他人机复制开发机 `cordis.patch.yml` 末段才能启动 |

#### 安装可移植 · 产品定案（**WI-042 · 包内携带** · 2026-12-11 晚改判 · 仅文档；代码后改）

> **改判说明：** 同日早间曾定 **方案 C**（tgz 不内嵌 `app/`，靠本机发现）。晚间产品改判：**允许并把 IDE app 打进插件安装包**，以便无本仓机器仅装 tgz 即可用。原 C 的「发现链」实现可保留作开发/旁路，**不再**作为产品关闭 WI-042 的主路径。

| 裁决 | 内容 |
|---|---|
| **开箱即用（验收故事）** | **刚重装的干净机：** 用户只做两件事——①安装 DeepSeek Harness（DSH Desktop）；②在 Harness 里安装**本插件编译产物**（`dsh-ide-*.tgz` / Plugins 等价）。此后须能直接启用并打开 IDE，**不必**再下载 IDE 安装包、不必 clone 本仓、不必手写 `appDir`、不必另装 Electron。 |
| **WI-042 主路径** | 可分发 tgz **内含** 可启动的 IDE app（约定布局，如包内 `app/`：`package.json` + `out/main.js`）。Harness 已装的前提下，**插件包是唯一额外下载物**。 |
| **Harness 借用优先（压体积主手段之一）** | 凡 DeepSeek Harness **已经自带、且借用后仍满足 §0.0 隔离/无伤** 的运行时与资源，插件**优先借用、禁止再打一份**进 tgz。**不限于 Electron**（Electron 是已落地的一例）；同类原则适用于后续可安全共享的二进制、共享库、字体/编解码等——以契约隔离与实测为准，能借则借。 |
| **体积小（硬约束 · 持续）** | 包内携带必然增大 tgz 与安装后体积；后续开发须**持续**压降安装包与安装后占用：**① Harness 借用优先**；② 精简 `out/` / PEEL / 禁测树与无用 sourcemap / 按平台裁剪；③ `dsh-size-audit` 回归。 |
| **旁路（非产品主路径）** | `DSH_IDE_APP_DIR` / stage / checkout 仅开发或应急；不得写进面向他人的必装步骤。 |
| **WI-012 跟进（已授权）** | 推荐安装改为 tgz；去掉工作树软链与手写 `appDir`。顺序：先包内 app 打包，再切 profile。 |
| **关闭条件** | 干净机按「开箱即用」故事走通；默认配置无 checkout 路径；体积审计有基线且不无故回退。 |

**与 WI-012 / WI-042 的关系：** 软链 + 手写 `appDir` 是在掩盖「可分发包里没有 IDE app」；改判为包内携带后，二者随打包落地一并收口（**先文档、后实现**）。

#### 产品秉持（工程经济 · 上下文经济 · 全程）

`dsh-ide` 全生命周期（设计 / 实现 / 打包 / 运行 / 卸载）须同时满足下表；与 B1–B3 同级，**不可降级为「以后再优化」**。

| 维度 | 必须成立 | 禁止 / 不合格信号 |
|---|---|---|
| **无伤** | B1 ∧ B2 ∧ B3；加性安装；实例隔离；可逆 unload | 污染 Desktop / sibling；拖垮 Host；第二 harness；为消冲突关 DSH |
| **高性能** | 冷启动与交互路径可复测；事件驱动；关键路径无无界轮询 / 全文档强制 layout | 空闲热转；sash 拖动卡顿；启动路径叠加重型扫描 |
| **低占用** | **Harness 借用优先**（含 Electron，不限 Electron）；按需加载；有界缓存；无重复打入 Harness 已有运行时 | 整页 AppFrame embed；重复 asar 反拆；无界 inbox / 诊断缓存；能借却自带一份 |
| **体积小** | 插件包（含包内 IDE app）与安装后目录只含产品必需；**持续**压 tgz 与安装后占用（**Harness 借用优先** / PEEL / 裁剪 `out/` / 禁测树与无用 sourcemap / 分平台按需）；`dsh-size-audit` / slim stage 可回归；自研 native 边车须分平台/按需 | 为「可能有用」保留死树进产物；Harness 已有资源再打进插件；包内携带后放任体积不回归 |
| **操作舒适** | 宿主盒布局达标（§0.3 / G14）；交互有清晰反馈；主操作可达、不裁切 | 闪白；假加载；窄宿主挤丢；仅 overflow 遏制伪适配 |
| **token / 上下文小** | 自动上下文仅**短事实**（路径/行列/标签上限）；写后 Problems **不**同回合回贴（耦合 §4.3）；大块正文只经用户显式 Chip/Quote；IDE-CAP 按需；DROP 编排/确认/子 Agent | 整文件/整树/全量诊断默认进模型；presence 挂全量 `ide_*` schema 膨胀请求面；重复注入同一事实 |

**与能力通道的交点：** HOST-TOOL 保持双方可用且无 IDE-only 过滤；IDE-CAP **不**进共享 Host tools（防 schema/token 膨胀 + DEF-34）；自动上下文与显式附加服从上表「token / 上下文小」（§1.1）。

**实施前强制对照（无摘记不得定案）：**

| 对照源 | 读什么 | 提取什么 |
|---|---|---|
| **DSH / deepseek-harness 官方源码与开发文档** | 插件生命周期（apply/dispose/HMR）、Service 命名与提供、`connection.createPeer` / `authentication.register`、`DshClientManifest` / `dsh.client.inject` 语义、client 菜单与工具注册约定 | 官方挂载点与可逆边界；禁止项与推荐模式 |
| **本仓产品文档权威链** | 本文 > 形态程序 > 能力台账 / 耦合 / 架构 / 质量 | 所有权、单链路、禁止平行替换 |
| **形态程序 §0.1c** | 当波次外部成熟实现 | 机制（非 Cursor Chat 视觉） |

禁止仅凭本仓现状或未验证假设改 Host 全局行为、profile 全局 patch、或其他插件磁盘树。

#### 必须成立的隔离与安全措施

| 面 | 必须 | 禁止 |
|---|---|---|
| **宿主 Desktop（底线 B1）** | 非 IDE 壳路径不变（多 workspace / Files / Terminal / 整页 AppFrame）；**装插件 + IDE 开着时** Desktop Agent 回合仍须发出上游请求 | IDE 分支污染 Desktop；共享注册表挂 IDE-only `ide_*`；工具回合 await IDE inbox 阻塞 Desktop；为消冲突而禁用/卸载 DSH 包或工具 |
| **其他插件（底线 B2）** | 加性共存；`cordis.patch.yml` **只插入** `dsh-ide` 行 | 删除/禁用他人 patch 行；改写他人 `node_modules`；替他人改版本号「修好」共存 |
| **IDE 内 DSH（底线 B3）** | 同一 Host 后端上 CanvasHost 产品面可用；编辑器事实经桥/inbox 补强 | 第二 harness / 第二 ChatService；为保 Desktop 而拆掉 IDE 内 Conversation |
| **进程与状态** | 生命周期**实例隔离**；unload **可逆**；故障只 `dispose` 本 scope（`reportPluginFault`） | 模块级状态串扰；微任务未捕获抛错拖垮 Host；残留全局 hooks / PID / listener |
| **注册面** | 命名空间 `dsh-ide.*` / 批准清单内 `ide.*`；经官方 API 挂载 EditorPeer | 变异 Host factory；借用 `owner` peer；静默 fallback 伪称已挂载 |
| **凭证与票据** | editor credential / 控制面票只在主进程与 Peer 侧 | 进入渲染进程、`localStorage`、boot HTML、URL query |
| **磁盘与依赖** | Host peer 仅接到**本插件** `node_modules`（symlink / asar shim）；状态文件落本机约定目录（ready-stamp / startup / credential） | 硬编码他机路径；污染 Desktop 安装树或他人包 |
| **安装可移植（P1–P4）** | 按开箱故事：Harness + **含 IDE app** 的 tgz 即可用；配置与发现不依赖本仓 checkout；Harness 已有资源优先借用 | 产品路径依赖工作树软链；可分发包缺 app；能借却再打一份 |
| **环境** | 启动 IDE 子进程前 scrub `ELECTRON_*` / `VSCODE_*` 等宿主泄漏 | 把 Host 环境原样灌进编辑器进程导致串台 |
| **兼容声明** | 仅 `engines.dsh` + `peerDependencies` 声明兼容范围；本插件版本线独立 | 用本插件 `1.0.0-dev.N` 暗示某一 DSH 发行版 |

插件包侧展开与探针入口：[`dsh-ide-plugin/README.md`](../dsh-ide-plugin/README.md)「Coexistence」；架构落点见 [`架构分层`](./DSH-IDE-架构分层.md) §6。

#### 验收（可判定）

1. `pnpm run dsh:probe-plugin` 含宿主隔离 / 共存类探针（至少 `probe-host-isolation`、`probe-plugin-coexistence`、`probe-desktop-ide-coexistence` 及相关 lifecycle 探针）通过。
2. **底线 B1（真机 · DSH Computer Use）：** 装 `dsh-ide` 且 **IDE 窗口打开** 时，Desktop 发消息须有上游响应 / 不卡在「上下文注入」后；对照卸插件基线。
3. Desktop **无** `__DSH_IDE__` 桥时：多 workspace / Files / Terminal / AppFrame 行为与未装本插件时一致（IDE 分支不得生效）。
4. **底线 B2：** 同 profile 启用 sibling 插件时，本插件 apply/unload 不删除其 patch、不改其磁盘树、不因其故障而杀死 Host。
5. **底线 B3（真机 · DSH Computer Use）：** IDE 内 CanvasHost Conversation / Sessions / Settings 可正常使用同一 Host 后端（非空壳、非第二 Agent）。
6. **秉持（工程）：** `dsh:quality` / idle·size 类探针不回退；插件产物无已 PEEL 死树；无新增无界轮询/无界上下文灌入。
7. **秉持（真机 · DSH Computer Use）：** 主路径操作舒适（无不可接受卡顿/裁切）；Conversation 默认回合未见整文件/全量 Problems 自动灌入。
8. **安装可移植（P1–P4 + WI-042 包内携带）：** 无本仓机器按开箱故事仅装含 IDE app 的 tgz；运行期 **Harness 借用优先**（含 Electron，不限 Electron）；**不**要求手写开发机 `appDir` / 工作树软链；体积审计不无故回退。
9. 无 §0.0 对照摘记（DSH 源码/文档 + 本仓权威链）而定案或宣称验收关闭 → **不合格**。

### 0.1 单工作区身份（对齐 Cursor IDE，非 Agents）

#### 对照

| | Cursor Agents / DSH Desktop | Cursor IDE / **DSH-IDE 目标** |
|---|---|---|
| 工作区 | 侧栏可加多个 folder；chat 显式绑 project | **一窗一次 Open Folder**；chat 跟本窗根走 |
| 多项目 | 同一窗列表 | **New Window**，各绑各的 |
| 换根 | Add workspace / picker | **IDE 改打开的文件夹** → `pushWorkspace` |

#### 已有链路（勿拆）

```
Workbench folders[0] ──set──► pushWorkspace → __DSH_IDE__.setWorkspace(path)
Workbench 无 folder ──clear─► pushWorkspace → setWorkspace('')
                │
                ▼
catalog workspaces.create({ path })   （仅非空 path）
                │
                ▼
WorkspaceBrowser / Picker / navigation 按 getWorkspace() 投影
```

语义：`folders[0]` = **窗口身份 / 默认 cwd / 会话侧栏 scope**，**不是** filesystem jail。Host 全局多 Workspace registry **可保留**（Desktop）；IDE 只做投影与可见性。

**定稿：** 一窗身份 = `folders[0]`；附加 root 不扩成多个 DSH workspace。身份探测：`getWorkspace()`；壳特化：`isDshIdeShell()`。

#### 已落地（IDE / 插件闸 · 勿重做）

| 项 | 落点 |
|---|---|
| 无 folder → 清空 bridge | `DshSurfaceService.pushWorkspace` → `setWorkspace('')` |
| 空窗不 warm 出会话 | `warmAttachReady` 无 `folders[0]` 直接 return |
| 禁止 `openWorkspace(Host items[0])` | `catalog` `pickWorkspaceForIde` / `ensureEditableSession` |
| 侧栏/Hero 按 path scope、藏 Add、默认 flat | `ui-workspace` **src**（`WorkspaceBrowser` / `WorkspacePicker`） |
| 空窗阻断 Host last-used restore | `navigation.ts` **src** `ideBlocksHostRestore` |

#### 未关闭

| 缺口 | 现状 | 根治 |
|---|---|---|
| **G8** workspace rename/delete | 菜单未按 IDE 壳隐藏 | `isDshIdeShell` 下隐藏（保留 session rename）；见缺陷清单 **IDE-DEF-17** |

**G13（空窗误 restore）**、**G16（有 folder 工作区未绑定 · M1）** 均已关闭（2026-12-10：探针 + Computer Use）；勿互相混淆。G16 根治摘要见耦合 §8。

改法仍是 **IDE→桥投影 + client 投影**（client 改动须进 **lib**），不改 Host registry、不造第二套会话真相源。

**禁止：** IDE 侧栏恢复 Add workspace；Desktop 多工作区台嵌进 CanvasHost；为「单工作区」再抄 Host workspaces API。

**验收：** 无 Open Folder → 空态（G13）；有 Open Folder → `getWorkspace()`≡`folders[0]`、侧栏见该工作区会话（G16）；换根 → B；关文件夹 → 清空；Desktop 多 workspace 不变。

### 0.2 标题栏 Command Center 文案（对齐 Cursor）

**规格：** 打开/聚焦文件后，标题栏 Command Center **未激活输入时**的占位文案随活动编辑器更新（激活后仍为 Quick Access）。

**组成（排版模板，变量勿写死）：**

```
${dirty}${activeEditorShort}${separator}${rootName}${separator}${appName}${separator}${activeEditorState}
```

| 变量 | 含义 | 禁止 |
|---|---|---|
| `${dirty}` | 未保存指示 | 手写 `●` |
| `${activeEditorShort}` | 当前活动编辑器短名 | 硬编码某 `.md` 路径 |
| `${separator}` | 条件分隔（两侧有值才出现） | 手写 `" - "` 拼装整串 |
| `${rootName}` | 工作区/文件夹名 | 写死 `DSH-IDE` |
| `${appName}` | 产品名（`product.json` `nameLong`） | 写死 `DSHIDE` / `Grok Build` |
| `${activeEditorState}` | 编辑器状态文案（如 Modified） | 写死 `Modified` |

**落点：** `contrib/dsh/browser/chrome/dshChromeDefaults.contribution.ts` 用 `registerDefaultConfigurations` 设 `window.title` + `window.commandCenter: true`。覆盖默认后 `isCustomTitleFormat()` 为真（含模板里已有 `${activeEditorState}`），Command Center 标签走 `getWindowTitle()`，随 `IEditorService` 活动编辑器更新。

**禁止：** 在 `commandCenterControl` / 标题栏 DOM 里拼接中文或品牌字符串；为「显示文件名」去关 editor tabs 当唯一手段。

### 0.3 宿主盒布局适配（全量 DSH UI × IDE · 根因 · 视觉质量验收）

**缺陷陈述：** IDE 内 DSH 表面当前以 **Desktop 整页布局假设**嵌入 AuxBar / EditorPane 等窄宿主，布局根 ≠ Part / ViewPane / EditorPane 宿主维度。Part sash、标签分栏、面板显隐时发生溢出、裁切、主控件不可达。根因是 **凡 portal / CanvasHost 挂载表面** 的 layout root 错误，而非单一 slot 的局部 CSS。
**程序归属：** 形态重构程序 **M2**（宿主盒布局根）；验收关闭条件与 Computer Use 见程序 §2 M2 + 质量纲领 §3.2。

**已知未过（真机 · 2026-12）：** DSH Settings → Account：EditorPane 标签内右侧裁切（「More account information」、余额、`Top up` 贴边/缺字）——**代码根因已拆**（缺陷清单 **IDE-DEF-02** embedded `min-width:0`、**IDE-DEF-03** 去掉伪造 `viewportWidth≥1200`、**IDE-DEF-01** canvas `contain:layout`）；**G14 整项仍待** `audit-*` + Computer Use 关闭。固定宿主宽或伪横向滚动 **不构成**已适配；`audit-*` 脚本通过 ≠ 验收关闭。

**范围（全量；禁止缩为个案）：**
凡经 `__DSH_IDE_CANVAS__` / Settings portal / rightbar 画布出现在 IDE 的官方 UI——含 `sidebar*`、`main*`、`conversation.*`、`rightbar*`、`settings.*`（**每一**设置分节）、`shell.*` 及后续 `data-slot`——**一律**纳入 G14。
**验收关闭条件：** 每一 IDE 内 DSH 页面均以容器为 layout root 完成适配，并通过 `audit-adaptive` / `audit-settings` + Computer Use（人类验收标准，质量纲领 §3.2）。任一页遗漏 / 单侧裁切 / 仅脚本未做视觉质量验收 → **整项未关闭**。禁止以 Conversation 主路径单独通过替代全表面验收。

#### 适配几何范围（硬口径 · 不止整窗）

**窗口适配 ≠ 仅变更 Electron 外框。** IDE 存在多层可变宿主；DSH 内容必须对 **每一层** 宿主维度重排，不得仅依赖 `outerWidth` / 整窗断点。

| 层级 | 示例 | 尺寸变更源 | 适配要求 |
|---|---|---|---|
| **整窗** | Electron 窗口最大化/缩小 | 系统 bounds | 必要但不充分 |
| **Workbench Part** | Sidebar / Editor / AuxBar / Panel / 标题栏 | Part sash、显隐、Modern UI | 内容约束于 **Part 剩余盒**；禁止假定占满整窗 |
| **视图容器 / ViewPane** | AuxBar Chat、`DshChatViewPane`、Sessions 并排 | 容器宽高、pane sash、单/双列 | 约束于 **ViewPane.layoutBody** |
| **编辑器组 / 标签页** | Settings、工具 rightbar kind 标签、与代码分栏 | 开/关标签、分栏拖动、组宽 | 约束于 **该 EditorPane.dimension**；Settings Account 右侧裁切 = EditorPane 级失败 |
| **Panel** | 底栏等（若产品挂载 DSH） | 面板高度/对齐 | 约束于 Panel 盒；禁止假定全窗高度 |
| **嵌套滚动面** | 设置分节、会话列表、transcript | 宿主已定宽高后的内层 | 内层自滚/折列；不撑破上层宿主 |

验收必须覆盖：改整窗、拖 Part sash、拖 pane sash、改 editor 分栏/标签宽、显隐侧栏/AuxBar/面板。仅枚举若干窗口宽度 **不足以**关闭 G14。

**验收规格（机制对齐成熟 IDE 嵌入式 AI 面）：** 可变宿主盒内重排正确、可滚可折、不撑破 workbench、主操作始终可达；间距/密度/对齐/主题变量/`__DSH_IDE_THEME__`/窄宽过渡满足视觉质量验收；产品身份可识别为 DSH（非 Desktop 整页嵌入）。

#### 实施前外部源码对照（强制）

G14 实施前与实施中必须研读对照源；禁止无摘记实施。全程序纪律见形态重构程序 **§0.1c**：

| 对照源 | 阅读范围 | 提取项 |
|---|---|---|
| **本仓 DSH 前端** | `dsh/client/**`（`ui-layout/AppFrame`、conversation、workspace、settings、slots）、`services/dshSurface`、`contrib/dsh/hosts`、画布 CSS | DOM/slot 树；Desktop 整页假设落点；`__DSH_IDE_CANVAS__` 缺口 |
| **本仓 workbench** | `ViewPane` / `EditorPane.layout`、`SplitView`/`Grid`、`minimumSize`/`snap`、AuxBar、titlebar；flex 子项 `min-width:0`、ellipsis、约束式 Part 布局 | 宿主维度传递；IDE 侧诚实 `layout`；内容侧容器约束 |
| **GitHub 成熟相关项目** | 编辑器/Agent/面板嵌入（含 VS Code DnD、attachment 机制——**仅机制**） | 成熟边界与做法 |
| **Cursor（及同类）** | 真机：AuxBar/侧栏随 sash 变窄时的折列/下限/输入区；公开材料中的 min-width 取舍 | Part 可拖窄时的可用性；**禁止**复制 Cursor Chat 视觉/IA（§0.1a） |
| **容器根响应式实践** | VS Code Webview/View 嵌入、container query、现代 CSS layout 指南 | 以 **容器宽** 为断点；flex 收缩与 truncate |

对照结论写入实现与评审。不合格借口：先加 overflow 遏制、先加宽 AuxBar、跳过源码对照。

#### 宿主几何（维度所有权）

| IDE 宿主 | 挂载内容 | 尺寸所有者 |
|---|---|---|
| AuxBar · `DshChatViewPane` | `main` + `sidebar` CanvasHost（pane sash） | `ViewPane.layoutBody` → 画布 CSS 盒 |
| Editor 组 · `DshSettingsEditor` | Settings portal | `EditorPane.layout(dimension)` |
| Editor 组 · `DshSidebarEditor` | 工具 rightbar 画布（每 kind 一标签） | 同上 |
| Panel / 其它 Part | 仅产品显式挂载时 | 对应 Part layout；禁止 DSH 假定全窗高度 |

**单路径：** 宿主 `layout` → CanvasHost / portal **100% 且 `min-width:0; min-height:0`** → `ui-layout/AppFrame` 发布画布几何 → **全量** `dsh/client` 按容器约束排版。Desktop 无桥时走整页 AppFrame；**Desktop 整页几何与 IDE 宿主盒几何不得在同一 DOM 树上争用宽度**。

#### 根治原则（合格标准）

1. **全表面同一纪律。** 禁止按插件名堆例外；每一 IDE 可见 slot 以宿主盒为 containing block。
2. **布局根 = 当前宿主盒（Part/ViewPane/EditorPane），不是 `document` / 整窗视口。** 禁止以「外框足够宽」保留 Desktop `min-width`；禁止仅用整窗 `@media` 伪称已适配 IDE。
3. **可伸缩优先于固定下限。** 折次要列 → 内容自滚 → 降密度；禁止抬 Part 最小宽 / 以 workbench `overflow:hidden` 充当适配。
4. **宽与高均适配。** header / 列表 / transcript / composer / 设置分节在窄高下可滚可叠。
5. **改 client / `ui-layout/AppFrame` / 画布几何；禁止 workbench 缺陷掩盖层。** IDE 侧仅传递诚实 `layout` 与盒模型。
6. **视觉质量是验收必要条件。** 主题经 `__DSH_IDE_THEME__`；无碎裂折行、无裁切、无密度突变；窄↔宽过渡稳定；可识别为 DSH 产品表面。
7. **src → lib。** Runtime 仅加载 `dsh/client/*/lib`。
8. **多层宿主 + Computer Use。** 整窗 / Part / ViewPane / 标签分栏均测；`audit-*` 必要但不充分；须 Computer Use 达人类验收标准（质量纲领 §3.2）。

#### 禁止（伪适配判定）

| 禁止 | 伪适配判定 |
|---|---|
| 仅改 Conversation 或 Settings 局部损坏点 | 范围缩水；其它 slot 尺寸变更仍失败 |
| workbench / AuxBar `overflow:hidden` 或遏制 CSS 隐藏溢出 | layout root 错误未消除 |
| 一次性 Part 加宽作为唯一手段 | 用户拖回原宽后复发 |
| 保留 Desktop 大 `min-width` 主列嵌入窄宿主 | Desktop 整页布局假设未消除 |
| **仅适配外框宽、不测 Part/ViewPane/EditorPane** | 外框宽时标签仍可裁切（Settings Account 为证） |
| 为 IDE 平行复制 DOM / 第二 Chat | 双轨；缺 Host 须显式离线 |
| 无 VS Code / DSH / Cursor 对照摘记即堆魔法像素 | 违反 §0.1c |

**落点权威：** [`架构分层` §5](./DSH-IDE-架构分层.md)；质量纲领「前端高标准」；耦合 §8 **G14**；形态重构程序 **M2**。既有 `variant=embedded`、pane sash、Settings 横滚等须 **推广到 IDE 内全量 DSH 树**。

### 0.4 Activity Bar 账号头像手势（**未实施 · G15**）

> 状态：**已实现（2026-12-11）**；`probe-accounts-gesture` + `tsc` 静态门通过，Computer Use 待宿主重启后补。跟踪：耦合 §8 **G15**。

**现状（规格不符）：**

| 手势 | 当前行为 |
|---|---|
| 悬浮 | 姓名(+联系方式) + 「双击开 Harness / 右键菜单」长提示 |
| 左键单击 | `onLeftClick` **no-op**（基类主菜单被清空） |
| 左键双击 | `IDshAccountService.openDesktop()` → 实为 `DshLink.launch({ app: 'dsh-ide', focus: true })`，常新开/聚焦 DSH-IDE，非 Desktop Harness |
| 右键 | DSH Settings + DeepSeek 账号块（Sign in / Cancel / 姓名·联系只读）+ VS Code `AccountsContext` |

落点：`AccountsActivityActionViewItem`（`globalCompositeBar.ts`）、`dshAccountService.openDesktop`（API 名与语义不符）。

**目标规格：**

| 手势 | 目标 |
|---|---|
| 悬浮 | **仅显示姓名**（无名则短占位如 Accounts；无操作说明、无 contact） |
| 左键单击 | 删除当前 no-op；注册命令/菜单项：单击后头像上方 **鲸鱼喷水柱** 短动效 |
| 左键双击 | **打开/聚焦 DeepSeek Harness 桌面端**；禁止 `launch({ app: 'dsh-ide' })` |
| 右键 | **仅** DSH Settings + VS Code `AccountsContext`；移除 DeepSeek Sign in / Cancel / 姓名·联系只读行 |

**根治顺序（未执行 · 固定）：** 纠偏双击（拆/重写开桌面 API）→ 右键瘦身 → 悬浮仅姓名 → 单击喷水动效 → 文档 + Computer Use 验收后按质量纲领 §3.1 推主分支。
禁止：CSS 隐藏菜单行；以 IDE `launch` 伪称打开桌面；在 no-op 上叠加补丁。

## 1. 能力归属

| 能力 | 归属 | IDE 允许做什么 |
|---|---|---|
| 会话 / 模型 / 工具 / 审批 / 对话 UI | DSH | 只转发与挂载，不实现第二套 |
| 页面渲染与静态资源 | DSH（经 Origin / EditorPeer） | 本机 Origin 代理，不拼 dist、不持 cookie |
| 认证与会话凭据 | EditorPeer + IDE 主进程 | editor credential 不出渲染进程 |
| 编辑器事实与 IDE 副作用 | VS Code | 按 §0 / §1.1：自动上下文 / `@` 附加 / 工具 / 人机 UI |
| 视图壳 / 布局 / 单实例 | VS Code | ViewPane 壳 + 布局 |
| 产品快捷键 | VS Code 产品层 | Host 核心 `dispatch→pass`；ui-shortcuts 不加载 |
| `vscode.chat` / `vscode.lm` 扩展 API | 保留底座（脊柱） | 产品侧栏不得伪称 `ChatViewPane.widget` |

### 1.0 脊柱 · 产品门 · 剥皮（KEEP / DOOR / PEEL）

三层职责分离，禁止混入同一实现树：

| 层 | 保留什么 | 为什么 | 代码落点 |
|---|---|---|---|
| **脊柱 KEEP** | `vscode.chat` / `vscode.lm` 所需 DI：`IChatService`、agents、LM/tools、`IChatSessionsService`、`IChatDebugService`（common）等 | 扩展契约与编辑/工具链路仍走 VS Code API；删掉会断生态与内部消费方 | `contrib/chat/common/**` + `chat.shared.contribution` 的 singleton / extension point |
| **产品门 DOOR** | 唯一用户 Conversation 入口 | 对话 UI 属于 DSH；IDE 只挂载 CanvasHost，不实现第二套 Chat | `dsh.toggleChat` → `revealDshProductChat` → `DshChatViewPane`（`ChatViewId` 槽）；`IChatWidgetService.revealWidget` / `openSession` 仅薄改道 |
| **产品面 PEEL** | stock Chat 编辑器/菜单/F1/Models/Customizations/MCP gallery/Sessions chrome… | 避免第二套产品 AI 面；缺 Host 显式离线，不 silent fallback | 已删或不再注册；禁止再加 stock 打开桥 |

硬规则：

1. **用户手势**只认 `dsh.toggleChat`（及布局对 `ChatViewId` / AuxBar 的显隐）。
2. **内部需要「露会话面」**只调 `revealDshProductChat`（现仅 `dsh.toggleChat` + `IChatWidgetService`）。
3. **禁止**再注册 `workbench.action.chat.open` / New Chat / Quick Chat 等产品桥，哪怕是 silent redirect。
4. **禁止**对 `ChatViewId` 取 `.widget` / `loadSession` 伪称原生 `ChatViewPane`。

### 1.1 IDE→DSH 能力落点（定稿）

四层，互不重复主路径。实现时只走标注的那一层。
耦合细节与缺口（G12/G13…）见 [`DSH-IDE-编辑器耦合.md`](./DSH-IDE-编辑器耦合.md) §7–§9。

| 层 | 含义 | DSH-IDE 落点 |
|---|---|---|
| **自动上下文** | 每轮**短事实**进入模型，无需 tool、无需用户点；服从 §0.0 **token / 上下文占用小** | Host `systemPrompt.context`；inbox `ide.context`。**写后 Problems 不自动进模型**（按需走 IDE 能力 `ide.diagnostics` · 耦合 §4.3）；禁止默认灌全文 |
| **显式附加** | 用户本轮钉死上下文 | Composer **Reference Chip + Quote**（`addReferences` / `addFileReference` / `attachSelection` / `insertQuote`）；行号写入 `#L` mention；冷启动 `ensureAttachReady`（Surface Ready 预热）；`@` 与 Desktop 同路 |
| **模型工具** | 模型主动调用 | 台账 §2–§3：HOST-TOOL（双方、无过滤）+ IDE-CAP（需 IDE）+ DROP（编排/确认/子 Agent）；文件/shell/LSP 主路径 DSH |
| **人机 UI** | 只给人操作，不做 tool schema | Diff 接受/拒绝、SCM 提交、Debug/Testing 面板、审批；chip / 蓝字 → `dsh.ide.openFile`（可带行） |
| **编辑器 AI**（同窗） | Tab / Inline Edit / Fix / 终端 NL | IDE 最小层 → `__DSH_IDE__.complete`（`ctx.llm`，无 tools；`onDelta`=累计文本）；模型来自 DSH-IDE 设置两槽（`tab` / `inlineEdit`，`GET/POST /dsh-ide/editor-ai`）或缺省目录首模型+最低思考强度；**不**读会话 `modelSelection`；Fix / 终端 NL 复用 `inlineEdit`；Tab 可早退；Inline/Fix = Peek+Diff；**不是**第二套 Chat。**状态：** 代码已落 · Host 同步与 CU **未关**（展开 [`编辑器耦合` §4](./DSH-IDE-编辑器耦合.md)） |

#### 自动上下文

| 能力 | 注入什么 |
|---|---|
| 工作区 cwd | `setWorkspace(folders[0])` → 本窗身份与默认会话 cwd（§0.1；非 jail） |
| 活动文件 + 光标行 | **绝对路径** + 行列（短）；不含全文 |
| 非空选区范围 | 起止行列（短）；正文仍走显式附加 Quote |
| 打开标签（可见编辑器） | 绝对路径列表（有上限） |
| 诊断 | **不**自动进模型（§0.0 token/上下文；耦合 **§4.3** / WI-028）。按需经 IDE-CAP `ide.diagnostics`；禁写工具同回合回贴 |

#### 显式附加（Composer Chip / Quote / `@` / 快捷键）

| 能力 | 用户动作 / 落点 |
|---|---|
| 选区 | 快捷键 / 选区浮条（Add to DSH）/ 打开 Conversation 带选区 → **`attachSelection`**：Chip（`@path#L` + label `name (L–L)`）+ **Quote**（正文）；phase≠plain / busy 拒绝并 **专用 toast**（`getAttachBlocker`）；**选区正文只走这里**。空框事故与修复见耦合文档 §3.2 |
| 文件 / 文件夹 | Explorer / `@` / Add File → Reference Chip（路径绝对化，对齐 Desktop `formatFileMention`；可选 `#L`） |
| **拖放（Explorer / 编辑器资源）** | 拖入 Conversation Composer → **Reference Chip**（可点）；禁止 `text/plain` 路径展开。实现：插件 `installIdeMimeDropAdapter` 认 `CodeEditors` / `ResourceURLs` / `application/vnd.code.uri-list` / `CodeFiles` → `addFileReference`（busy → `queueAttach`）。要求与方案见[耦合 §3.0](./DSH-IDE-编辑器耦合.md)；缺口 **G17**（代码已落，余 Computer Use） |
| 当前文件诊断 | F1 / 菜单 → 文件 Chip + Quote（问题列表）；纯文本 `compose` 仅作无 chip 源时的回退；**缺口**：非原子附加、Quote 回跳常无行（耦合文档 G2/G3） |
| 工作区 diff | `@Diff` / 菜单 → Quote（Myers unified hunk；过大截断）；**缺口**：非原子；title 非路径却可点（G2/G3） |
| 人终端输出 | `@Terminal` / 菜单 → Quote（只挂输出，不共享执行）；**缺口**：同 Diff（G2/G3） |
| Search | 「Add to DSH」→ 从 match 取 URI/行号再走选区/文件路径 |

#### 模型工具

权威台账：[`DSH-IDE-给DSH补充能力.md`](./DSH-IDE-给DSH补充能力.md) **§2–§3**（取消过滤；HOST-TOOL / IDE-CAP / DROP；**HOST-TOOL 写法 §2.1**）。

| 工具 | 职责 |
|---|---|
| HOST-TOOL（双方） | 见补给 §3.1（精确替换抬升、语义搜、SCM 短状态等；无过滤） |
| IDE-CAP | 见补给 §3.2（Problems / Search / Testing / Diff / 人终端 / Tasks / `runCommand`…） |
| DROP | 编排 / 确认 / 子 Agent（补给 §3.0） |
| DSH `read` / `grep` / `glob` / `edit` / `write` / `bash` | 文件与 shell 的唯一主路径（Host 自带，非本插件 tool） |
| DSH `lsp` | 定义 / 引用 / hover / 实现（Host；**不**另造 `ide.goTo*`） |

`ide.openFile` / format 等仍走 **人机** 或 **inbox 内部**；未列入 §2 的不得 `tools.register`。

#### 人机 UI

| 能力 | 行为 |
|---|---|
| Diff 接受 / 拒绝 | 只在 IDE；打开 Diff 走人机 `dsh.ide.showDiff`（非模型 tool） |
| 会话内打开文件 / 终端 / 预览 / 回合 diff | 见 §0；`__DSH_IDE__.runCommand`（`dsh.ide.openFile` / `showDiff` / `newTerminal`） |
| Git 提交 / 暂存 | SCM 视图；agent 不提交 |
| Debug 开始/停止、断点 | Debug 视图 |
| 跑 Task / 测试 | Tasks / Testing 视图；或用户在对话里让 agent 用 `bash` |
| 工具审批 | DSH 审批，不造第二套 |

#### 禁止

- 人终端与 agent `bash` 共享执行
- 第二套 Chat / 模型 / MCP UI
- 把选区、cwd、活动文件做成「模型必须先调 tool 才知道」的主路径

## 2. 单链路

```
Renderer → http://127.0.0.1:<DshOrigin> → EditorPeer session → Host
```

- 唯一会话主体：Host `createPeer` + `authentication.register`（`principal.kind: 'editor'`）
- 唯一主进程客户端：`DshLink`（持有 editor credential；票/凭据不出渲染进程）
- 唯一本机来源：`DshOrigin`（数据面直连 Host 回环；控制面仅薄 EditorPeer 方法：hello / launch / inbox…）
- 唯一产品 AI 面：`IDshSurfaceService`（官方 shell）
- **旧 HTTP Door（11 路 `/dsh-ide/*` 反代 + 借 owner + 磁盘 ticket）不是产品路径**

## 3. 连接状态机

```
HostDown → PeerLive → OriginUp → SurfaceBooted → MuxLive
```

| 状态 | 含义 | 所有者 |
|---|---|---|
| HostDown | 无 endpoint / Harness 未起 / EditorPeer 未挂载 | 插件未发布端点 |
| PeerLive | EditorPeer 已挂载；无票 endpoint + 主进程 credential 可用 | Host `createPeer` + `authentication.register` + 插件 `peer/` |
| OriginUp | 本机回环 HTTP/WS 在听 | `DshOrigin` |
| SurfaceBooted | 官方 shell 已挂进 document | `IDshSurfaceService` |
| MuxLive | Host generation ready（`/api/remote.mux` opening frame / ConnectionState=`connected`） | Host `@deepseek-ai/dsh-client-connection`；IDE 仅镜像探测至 Cordis handle 可发现 |
| 退避重连 | Host `recovery-config`（500×2ⁿ / max 10s / 50–100% jitter；3s warn / 15s hard；`followBrowserNetwork`） | `platform/dsh/common/dshConnectionRecovery.ts`（从 Host 源码迁入）；IDE Origin 默认 `followBrowserNetwork=false`；壳起来后 `connection.reconnect()` |

每个转移只有一个 owner、一个 dispose 路径。UI 区分 **Retry（Host reconnect / Peer 重连）** 与 **冷启 Harness（仅 Surface 未 Boot）**。**SurfaceBooted ≠ MuxLive。** IDE 窗经 `__DSH_TRANSPORT__` 挂载时，in-tree connection 强制 `followBrowserNetwork=false`（回环 Origin 不应被浏览器 offline 暂停）。Peer.abort ≡ PeerDown（撤 credential / admit）。

## 4. 禁止项

1. 第二套客户端、第二套凭据、cookie 换票、磁盘猜 `dsh-web-frontend/dist`（默认关闭）。
2. editor credential / 旧票进入渲染进程、`localStorage`、boot HTML、URL query。
3. 重新引入 Gen-A（`platform/dshClient`、`contrib/dsh/browser/vscode/*`）作为产品 AI 面。
4. 产品入口对 `ChatViewId` 取 `.widget` / `loadSession` 伪称原生 ChatViewPane。
5. 渲染进程直连 Host 端口或绕过 Origin（主进程持凭据转发除外）。
6. 产品路径长期双轨：旧 Door HTTP 反代 + EditorPeer「以防万一」并存（γ）。
7. 产品 endpoint 再写 ticket；借 `owner` Peer 伪称 IDE 身份。

### 插件契约：`dsh.client.inject` semantics

`dsh.client.inject` is **informational package-name dependency metadata**（官方 `DshClientManifest`：*Informational package-name dependencies, not Cordis service injection*），不是 Cordis service 注入。列出的 10 项均为 `@deepseek-ai/dsh-*` 源码包名；它们不需要出现在 profile 的 `pnpm-lock.yaml`/`node_modules`——IDE 侧的 `dsh/client/*/lib` 是 in-tree 构建产物。

## 5. 出口策略

| 场景 | 出口 |
|---|---|
| Surface 已 boot 的页面流量 | 仅 Origin（相对 `api/` 等由 transport 改写） |
| 启动前 chrome（探活 / launch） | 仅 DI 注入的 `IDshMainService` |
| 禁止 | 手搓 `ProxyChannel`、平行 HTTP 客户端 |

## 6. 借鉴边界（BaoCode · 语言面）

可迁移：控制面/运行时拆开、包墙按权限、凭证隔离、生命周期可观察、代理保真、不重做 Agent；**热路径可选 native/wasm/二进制边车**（须过架构 **§7** 闸 + §0.1c 摘记）。  
不可迁移：Flutter/GPU、弃 Electron、在 IDE 重画对话、**整仓改成多语言项目**（以换语言替代 Electron/Host 加性模型）。

语言面权威落点与外部对照摘记：[`架构分层` §7](./DSH-IDE-架构分层.md)（VS Code ripgrep / tree-sitter-wasm、Cursor NAPI 边车、napi-rs、Zed 反例）。
