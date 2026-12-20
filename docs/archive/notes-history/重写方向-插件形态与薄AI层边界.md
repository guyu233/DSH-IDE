# 重写方向：插件形态、组合根与 IDE 薄 AI 层边界（讨论笔记）

> **归档位置（2026-12-18）**：已迁入 `docs/archive/notes-history/`，只读追溯；正文相对链接按原位置保留，不再维护。当前真源见 [`../../README.md`](../../README.md) 与 [`../../笔记/重写决策台账.md`](../../笔记/重写决策台账.md)。

> ⚠️ **历史讨论笔记（已被决策台账取代，勿据此施工）**：本文 D14（sidecar 默认）、D18–D24（双窗口常驻后端、worker 保活、守护进程、OS 级 supervisor、成熟项目照搬）等结论已被台账修订——最终口径：**NAPI 不用 sidecar（Q25）、无 detached 守护（Q23）、进程全量进插件处置树（Q19/Q20）、分层模块化单体 + 六边形适配（Q45）**。D1–D13、D15–D17 等与台账一致的部分仅作决策来源参考。当前真源：[`重写决策台账.md`](./重写决策台账.md)、[`../architecture/02-目标架构范式.md`](../architecture/02-目标架构范式.md)。

> ⚠️ **2026-12-15 二次收口：** 本文中 D14、D15、D19–D22 等涉及 Electron、Worker 池、工作区后端常驻和 VS Code Server 的内容，先后被 Tauri + Deno 草案和最终 Electron B 模型决策重新评估。旧 v1/v2 架构文件在当前工作树中已删除；最新可追溯收口见 [`2026-12-15-Electron-B模型会话收口.md`](./2026-12-15-Electron-B模型会话收口.md)，Tauri/Deno 历史留档见 [`2026-12-15-Tauri-Deno地基转向讨论记录.md`](./2026-12-15-Tauri-Deno地基转向讨论记录.md)。

> 日期：2026-12-14（2026-12-15 收口）
> 状态：**历史讨论笔记**。正式 Electron B 模型架构文档尚未重写；本文只保留插件形态、组合根和薄 AI 层边界的决策来源，冲突时以收口笔记为准。
> 下文分三档：【已定案】用户明确拍板；【建议倾向】未逐条确认，仅作后续讨论基线；【未决】尚未展开。
> 2026-12-14 晚续轮新增 D8–D11 与 §9；若正文旧表述与 §9 冲突，以新决策为准。
> 本笔记是方向记录，**不构成施工指令**；任何实现前需回到基线文档与最新上游源码复核。

---

## 1. 讨论起点

原项目现状：Code-OSS 谱系编辑器壳 + DSH Host 插件（`packages/host/`）+ IDE 模块（`packages/ide/`），TS/JS 主体，Electron 借用 Desktop DSH。讨论目标：是否推倒重写、重写成什么形态、哪些能力允许插件侧自建。

---

## 2. 已定案决策

| # | 决策 | 说明 |
|---|---|---|
| D1 | **旧约束全部废止** | 现行 §0.0 加性插件契约、B1–B3 共存基线、§2.2 三边界、§7 语言边界、禁第二 harness、Code-OSS 谱系锁定，均不再作为硬法律。废止不等于否定；旧探针/台账可在新架构下转作回归网。 |
| D2 | **多语言项目，语言后定** | Rust 仅为举例。不预设核心语言；每个模块在施工时按收益（运行时度量 → 生态 → 分发/ABI 成本 → 熟悉度）选型，无度量不 native 化。 |
| D3 | **产品形态 = DSH 插件** | 项目以 DSH 插件形态存在；插件内可挂载多种组件。措辞以本笔记结构描述为准，不纠结"插件/内核/框架"等名词。 |
| D4 | **痛点全覆盖，首要驱动是形态与结构债** | 结构耦合、上游分叉维护、性能与资源、能力缺口、栈控制权五类问题都存在；首要目标是拿到架构自主权与干净的插件形态，性能不作为重写立项驱动。 |
| D5 | **绞杀式增量重造，不另起大爆炸** | 在现仓上一点一点拆、一点一点重造；不建新主干作废在途资产。先出架构定稿与验收基线，再排迁移波次。 |
| D6 | **VS Code 插件生态必须保留** | 内置扩展、扩展宿主、vscode API、Open VSX 第三方扩展安装路径不能丢；同时按 DSH 插件规范落地，兼容 DSH 内置插件与兄弟第三方插件。 |
| D7 | **禁止第二套 agent 循环** | 会话、LLM 通道、工具注册、审批、子代理等归 DSH Host，插件侧不平行实现。IDE 特有、DSH 不具备的窄交互，允许插件侧做**有界推理管线**（见 §4）。 |
| D8 | **A 对整棵 IDE 树生命周期负责** | 插件禁用、卸载、桌面退出时，A 拉起的 IDE 窗口、独立服务、子进程整棵回收，不留后台进程、残留凭据或临时状态（Q13=是）。 |
| D9 | **扩展兼容目标对齐 Cursor/Trae/CodeBuddy 类发行版** | 目标是这些 VS Code 谱系产品能安装的常见扩展，本项目也能安装；保留真实扩展宿主、VSIX 侧载与 Open VSX 路径。不维护人工 P0 白名单，按"主流长尾兼容 + 真机问题驱动修复"推进。不承诺微软专有扩展、proposed API 白名单、平台原生模块/ABI 与非官方市场条款下的 100% 可用（Q14/Q24）。 |
| D10 | **壳路线：B3 绞杀起步，逐步走向 B1-a 可组合组装** | 不立即重搭工作台、不自研编辑器内核。短期留在完整 Code-OSS workbench/扩展宿主内增量拆改；把"编辑器服务 + 扩展宿主 + 本地后端能力"逐步收敛成可组合边界，长期评估向 `@codingame/monaco-vscode-api` 式服务组装形态（B1-a）演进。迁移前先做限时可行性探针，不以印象押注（Q15/Q23）。 |
| D11 | **A 内部是固定编制，不做模块开关** | 编辑器、终端、搜索、扩展宿主等核心是 A 的骨肉，打包/启动期固定装配，插件页不提供单个核心模块开关；仅在崩溃隔离、资源隔离或语言/运行时确有必要时拆独立进程，由 A 拉起、监督、回收。插件页只保留产品级开关（窗口、工作区等）（Q16/Q25=是）。 |
| D12 | **A↔IDE 契约优先，演进现有 Peer 通道** | 控制面复用 DSH `webServer`/`connection`/`authentication`/Peer 生命周期；IDE 仅监听本地 loopback 并使用一次性凭据/发现信息。能力按生命周期、工作区、编辑器上下文、诊断与编辑、薄 AI、终端、文件路径、扩展状态、诊断日志分组；新能力先有共享 schema/类型、版本、超时、取消和错误码。编辑器内部协议、扩展宿主、LSP/DAP、pty 等大流量通道不强行并入控制 RPC（Q31=是）。 |
| D13 | **状态按 IDE / DSH / 项目共享 / 项目本地 / 桥接临时五块分账** | IDE 设置、快捷键、片段、主题、扩展、globalStorage/workspaceStorage、Hot Exit 与扩展 SecretStorage 归 VS Code；模型密钥、会话、工具、审批、子代理和 DSH 插件状态归 DSH；`.dsh/` 共享配置与 `.dsh/*.local.*` 本机覆盖分离，密钥不进项目目录；端口/PID/lock/credential/endpoint 等桥接文件可重建。首次迁移只导入编辑器 Profile，不承诺登录态、扩展私有数据库、AI 会话和密钥迁移（Q32=是）。 |
| D14 | **L0 外壳不迁移，热点模块渐进 native 化** | 不换 Tauri、不重写 Electron/Code-OSS 桌面壳，不把“整体提速”寄托于换语言；保留 Electron/扩展宿主/原生模块/终端/调试运行时。Rust/Go 仅在 profiling 证明的 CPU、IO、并发、分发或系统能力热点上引入，默认做粗粒度 sidecar，极高频低延迟窄热点才评估 N-API；按平台预编译、能力探测、显式失败和独立进程生命周期交付，不让插件安装时本地编译（Q34=外壳不变，部分模块用 Rust/Go 替换）。 |
| D15 | **第一运行形态：A 管理的本地独立 IDE 窗口** | 第一阶段只支持 DSH Desktop 中插件入口拉起、连接、聚焦、监督与回收本地独立 IDE 桌面窗口；不先做 DSH 内嵌面板、无头 Server、浏览器远程或多端协同。bridge 与 IDE 侧边界保留未来替换渲染面的可能（Q29=同意）。A 的最终命名待 Q35。 |
| D16 | **单仓 + 逻辑分层 + 渐进物理迁移** | 不拆多仓、不立即大规模移动 `packages/host`/`packages/ide` 目录；先确立 A 插件入口、IDE 产品组装、bridge 契约、IDE 能力适配、native sidecar、内置扩展、打包运行时等逻辑边界与依赖方向。A 不直接依赖 VS Code 内部实现，IDE 适配层实现契约，契约包不依赖 DSH Host 或 VS Code；物理目录随绞杀波次迁移（Q30=是）。 |

| D17 | **A 的架构代号为 Keel** | Keel 是 DSH IDE 插件的组合根、生命周期主干与 bridge 宿主的内部架构代号；对外插件包名/安装标识暂保持 `dsh-ide`，产品名保持 DSHIDE，避免无必要的市场标识、路径与升级迁移。Q29/Q30/D15/D16 中的“A”后续统一解释为 Keel（Q35=通过，代号 Keel）。 |
| D18 | **双窗口产品形态：DSH Agent 窗口常驻，IDE 是可关闭重连的工作台** | 产品目标是让 DSH + Keel 具备 Cursor/CodeBuddy/Trae 类“Agent 窗口 + IDE 窗口”形态。DSH Desktop/Host 是 Agent 会话与工具运行主体；用户关闭 IDE 窗口按 VS Code/平台窗口语义处理，不退出 DSH Host、不终止 DSH 会话。Keel 只清理已正常退出的 IDE PID/连接状态；仅在插件禁用/卸载/升级、DSH Desktop 真正退出或 Host 崩溃兜底时回收 IDE 进程树。IDE 关闭期间，DSH 自有会话、模型、终端/fs 等能力继续；依赖 IDE 界面/编辑器状态的 `ide.*` 能力返回未连接或可重试错误，不静默排队修改，重开后重新绑定工作区并恢复窗口（Q36 用户澄清）。 |
| D19 | **IDE 前后端分离：后端随 Keel 生命周期常驻，前端窗口可多开** | 方向已定：IDE 拆成常驻后端服务与可多开的窗口前端；后端在插件装载后即启动并常驻，供多个窗口共享文件系统/监听、搜索、终端 pty、工作区注册、缓存与 LSP/DAP 代理，窗口只承载 Workbench UI、Monaco、Webview。多窗口仍遵循“一个窗口一个工作区”的 VS Code 模型。尚未定案：后端进程边界（独立子进程组 vs 与 Host 同进程）、落地路线（复用 VS Code Remote/Server 协议 vs 先下沉共享服务）、全窗口关闭后的常驻与空闲回收策略（Q41–Q43）。 |
| D20 | **资源不得单调增长：常驻必须预算制，退化即缺陷** | 常驻后端不得随时间变卡或占用持续上升。硬性要求：①全局预算（后端总内存软/硬水位、进程数、句柄数、监听数上限）；②每工作区预算（扩展宿主、LSP、终端数量上限 + 空闲超时）；③超预算按固定顺序降级（最久未用工作区 → 其 LSP/扩展宿主 → 空闲终端 → 当前窗口资源最后动）；④长稳门禁：固定脚本 8 小时浸泡，RSS 斜率、句柄数、进程数、事件监听数不得单调增长；⑤Keel 提供资源面板与诊断导出，回收动作可观测、可解释（用户提出“不能越来越卡、占用越来越高”）。 |
| D21 | **（已修订）工作区窗口关闭后 worker 保活，靠空闲超时与预算释放** | 原“关窗即释放全部资源”作废，改为 Cursor 形态：某工作区最后一个窗口关闭后，其 workspace worker（扩展宿主 + LSP + 终端 + 文件监听 + 索引缓存）继续存活，供 DSH agent 与远程/自动化访问；但必须挂引用计数与非零空闲超时，无引用到期即释放。释放语义与“窗口关闭”解耦，改由生命周期所有者决定（Q43 二次澄清）。 |
| D22 | **（已修订）采用 Cursor 形态：窗口内工作台 + 独立守护进程 + 按工作区 worker；不迁 VS Code Server** | 对照 Cursor 实证：VS Code 硬分叉、扩展宿主按窗口跑、另有纯 Node 的 agent-host daemon 与按文件夹的 worker，worker 被 detached 且空闲释放设为 0，已造成 worker/MCP 大量堆积。我们采用同一形态，但 R1（VS Code Server/Remote 协议）继续搁置。关键区别：**我们的 workspace worker 不是第二个 agent**——它只提供扩展宿主、LSP、终端、文件与索引能力；LLM、会话、工具注册、审批、子代理仍唯一归 DSH Host，违反 D7 即否决。 |
| D23 | **代价从底层解决：OS 级所有权 + 协议级引用计数 + 策略级预算** | 六条硬约束：①进程所有权交给操作系统——Windows Job Object（KILL_ON_JOB_CLOSE）、POSIX 进程组与 Linux PDEATHSIG，worker 及其 MCP/LSP/终端子进程随 supervisor 死亡整树消亡，孤儿进程在设计上不可能出现；②单例与身份——worker key = 规范化工作区路径 + worktree 身份 + user-data-dir，锁文件保证同一工作区永不重复起 worker，第二次打开只做 attach；③引用计数与所有权表——window/活跃 run/pin 三类引用显式 acquire/release，引用归零才开始空闲计时，禁止 detached+unref 后无人负责；④预算与硬顶——全局 worker 数、总内存、每 worker Job Object 内存硬顶与 CPU 配额，超顶杀该 worker 并重建，不拖垮全局；⑤健康与空转检测——心跳、PID+启动时间+命令行校验防 PID 复用误杀、CPU 空转（有占用无请求）判定后重启；⑥启动清理与可观测——扫描遗留 lock/socket/pid 校验后回收，worker 表与资源面板可查每个 worker 的引用、内存、子进程、最近回收原因。 |
| D24 | **上述机制不自行发明，按成熟项目组合抄** | 结构抄 Theia：frontend/backend 双进程，JSON-RPC over WebSocket/HTTP，扩展跑独立 plugin-host 进程；生命周期抄 JetBrains Gateway：本地关闭项目不自动停远端 backend，提供显式 Stop IDE Backend、backend 资源面板与每 backend 堆上限；兜底抄 Eclipse Che / OpenShift Dev Spaces：`secondsOfInactivityBeforeIdling` 默认 1800 秒、`startTimeoutSeconds` 默认 300 秒、可选 `secondsOfRunBeforeIdling` 最长运行时长（默认关闭）；父进程死亡监控抄 code-server 的 `CODE_SERVER_PARENT_PID`（父死子退）；进程树归属抄 OS：Windows `JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE`、Linux `PR_SET_PDEATHSIG` + 进程组。Cursor 只抄“窗口关闭后端保活”的形态，不抄其 `CURSOR_WORKER_IDLE_RELEASE_TIMEOUT=0`。 |

### 2.1 DSH 插件落地形态（对照上游源码）

- 插件是 TS/JS 模块，导出 `name` / `inject` / `Config`（Schemastery）/ `apply(ctx, config)`；经 `ctx` 注册的服务、工具、路由、监听在卸载时自动 dispose；显式资源用 `ctx.effect()` 挂回收函数。
- 发布形态：npm bundle + `cordis.patch.yml` 层；配置可热重载；插件依赖声明在 `peerDependencies`。
- 上游快照：`.build/dsh-source/`，commit `741a7ae1a55f760398cf93ae3fd9dbd97cb07e90`，tag `dsh-v0.3.0-alpha.1`，2026-12-13 修复检出。上游处于 developer preview，存在兼容性破坏变更。

---

## 3. A：插件组合根（生命线）

### 3.1 定位

- **A** = 注册进 DSH 插件系统的门面，同时是整棵产品树的组合根/生命线：负责拉起、聚焦、监督、回收 IDE 树与其下属组件，类比 VS Code 主进程对渲染进程/扩展宿主/共享进程的生命周期职责。
- 重写后的 IDE 核心组件装进 A，由 A 统一编排；**这些组件是 A 自己的骨肉，不是插件页里可随意开关、剥离的单元**；组件之间允许存在依赖。
- 不造第二套运行时插件加载器、第二 DI 容器、通用插件市场（对照 Theia 教训：编译期产品模块 ≠ 运行时插件）。

### 3.2 装配模型【已定案 D11】

- **同进程模块**：打包期确定依赖树，静态进产物，启动按固定顺序装配；配置/插件页不暴露单个模块开关。
- **独立进程服务**：仅隔离或性能确有必要时拆出，由 A 按依赖顺序拉起与监督，同样不可单独开关。
- 插件页只保留产品级入口（打开/聚焦 IDE 窗口、工作区目录等）。

### 3.3 生命周期边界【已定案 D8】

- 插件禁用、卸载、桌面退出时，A 拉起的 IDE 窗口、独立服务、子进程必须整棵回收；不留后台进程、不残留凭据与临时状态。
- 配置热重载只作用于 A 的产品配置项，不做内部模块运行时插拔。
- 现状对应：`packages/host/` L1 Catalog / L2 Launch / L3 Peer / L4 Agent；回收与单实例锁已有在途实现。

---

## 4. IDE 薄推理管线 vs 禁入 agent 循环

### 4.1 判定分界（四条硬边界）

| 判定点 | 允许的薄推理管线 | 禁止的 agent 循环 |
|---|---|---|
| 会话/历史 | 无会话，单次请求或固定几步 | 多轮消息历史、自主续跑 |
| 工具 | 无工具注册表；只能调 IDE 确定性 API（取选区、取诊断、写编辑、填终端） | 模型自主决定调工具、执行命令、跑测试 |
| 模型通道 | 只经 DSH `complete` / `ctx.llm`，不持密钥、不自建 provider | 自带 LLM client / key / 计费 / provider 目录 |
| 审批/子代理 | 无 | 审批流、提问、子代理、规划/todo 编排 |
| 步数 | 固定上限、用户可取消、行为可预测 | 模型决定下一步、步数开放 |

一句话：**prompt 组装 → 一次（或写死上限的几次）complete → 本地确定性落地** 允许；"模型自己决定下一步干什么"的循环一律归 DSH Host。

### 4.2 能力分流规则【建议倾向】

- **就地变换类**（生成后直接落 diff/填入输入框）：走本地薄管线，复用 Inline Edit 同一套 UI。
- **对话式解答类**（为什么、方案讨论、多文件、多轮）：不本地接模型；带选区/文件/诊断上下文预填 DSH 会话并聚焦，由 Host agent 完成。
- 判定标准：结果是一次编辑/一段填入文本，还是一段需要来回讨论的话。

### 4.3 第一批范围【建议倾向】

| 批次 | 功能 | 说明 |
|---|---|---|
| 第一批 | Tab 幽灵补全（FIM） | 防抖、缓存、早退、版本号防过期 |
| 第一批 | Inline Edit | 选区流式 diff 落地 |
| 第一批 | Fix with DSH | 诊断+代码上下文单次生成后应用；v1 不做自动回喂诊断重试（对齐编辑器耦合 §4.3） |
| 第一批 | 终端 NL → 命令 | 只 `sendText` 不回车执行 |
| 第二顺位候选 | Commit message | 读 SCM diff → 单次生成 → 填 SCM 输入框，人确认提交 |
| 延后 | 文档串/测试桩生成、NL→搜索正则 | 有真实使用需求再排 |

### 4.4 模型槽位【建议倾向】

- 维持 `tab` / `inlineEdit` 两个设置槽；指令式生成（Fix、终端 NL、Commit 等）统一复用 `inlineEdit`，只有 Tab 走 `tab` 槽。
- IDE 不持密钥、不自建 provider、不读会话 `modelSelection`；provider/模型目录来自 Host。
- 某类功能出现明确的延迟/模型差异需求时，才考虑拆第三槽。

---

## 5. DSH 上游能力核查（快照对照）

核查范围：本地快照 `packages/`（56 包）+ `apps/`；未发现以下编辑器侧实现。**上游迭代快，施工前须对照最新源码复核。**

### 5.1 DSH 已提供（插件侧复用，不重写）

- `ctx.llm`：唯一受支持的模型通道；provider 注册与目录、凭据、流式 chunk、取消、错误码、token 计量。非 agent 的一次性请求（会话标题生成、压缩摘要）以 `purpose` 标记为辅助请求经同一通道发出——这是上游官方的薄管线范式。
- agent 运行时：会话、模型调度、工具注册表、审批、子代理、循环。
- agent 侧执行能力：终端/shell（`terminal-controller`、`bash-local`、`pwsh-local`）、`fs`、`lsp`（只读导航：定义/引用/实现/hover）、git 状态等。

### 5.2 DSH 未提供（必须 IDE 侧适配）

| 功能 | 核查结论 | 插件侧需要做的适配 |
|---|---|---|
| Tab 补全 | 无 FIM / inline completion provider；`lsp` 包是 agent 只读导航工具，不含补全 | VS Code `InlineCompletionItemProvider`、FIM prompt、防抖/缓存/版本控制、ghost text 落地 |
| Inline Edit / Quick Fix | 无 code action、选区 diff、workspace edit 落地服务 | 命令、PeekView/diff、编辑应用、诊断上下文采集 |
| 终端 NL | 无"填入人终端但不执行"交互；shell 包面向 agent 执行 | 输入框交互 + `sendText(..., false)` |
| Commit message | 无专用生成器（`experimental/forge` 为 PR/评审数据模型） | 读 diff → 单次生成 → 填 SCM 输入框 |
| 编辑器上下文 | 无活动文件/选区/Problems/脏缓冲读取；`fs`/`lsp` 只及磁盘与语言服务器 | IDE-CAP 采集层 |

### 5.3 现状仓已有对应实现（重写为迁移/解耦，非从零）

- `packages/ide/src/vs/workbench/services/dshEditorAi/`：`complete()` 薄桥，无 tools，密钥留 Host；支持流式、取消、Tab 早退。
- `packages/ide/src/vs/workbench/contrib/dsh/browser/ai/`：Inline Completions、Inline Edit Widget、Selection Affordance。
- 能力台账（历史归档）：`docs/archive/workbench-pre-rewrite/DSH-IDE-给DSH补充能力.md` §3（HOST-TOOL / IDE-CAP / DROP 裁决）。
- 写后诊断定案（历史归档）：`docs/archive/workbench-pre-rewrite/DSH-IDE-编辑器耦合.md` §4.3（Problems 按需经 IDE-CAP，禁写工具同回合自动回贴）。

---

## 6. 外部参照（机制提取，非视觉照搬）

| 参照 | 提取的机制 | 对本仓含义 |
|---|---|---|
| VS Code | 扩展宿主进程隔离；LSP/DAP 走 JSON-RPC（stdio/socket）；webview 沙箱 | 独立组件隔离与协议化的成熟基线；编辑器内核与扩展宿主须保留 |
| HashiCorp go-plugin | 子进程 + gRPC 通信；崩溃不拖垮宿主；握手/TLS；任意语言可实现 | 多语言独立服务的生命周期与协议参照（Terraform/Vault/Consul 在用） |
| Eclipse Theia | 编译期 DI 模块组装产品；运行时插件加功能；两层不可混 | 内部骨肉走编译期装配；运行时插件层留给 DSH 生态 |
| DSH `native/system` | 分平台预编译包 + 入口包；安装不编译、不要求工具链 | 多语言组件分发范式 |
| 社区嵌入先例 | VS Code 扩展内嵌 `dsh web`；JetBrains JCEF 嵌 DSH Web UI，多窗共享一引擎；Obsidian 管进程 + iframe 桥 | "薄宿主/插件拉起引擎 + 界面嵌入 + 双向上下文桥"已被反复验证 |

---

## 7. 未决项（讨论中止时未展开）

1. **壳最终形态的演进节奏**：方向已定 D10（B3 → B1-a），但 B1-a 可行性探针范围、闸门指标与启动时间未定；探针前不承诺迁移日期。
2. **核心组件清单与拆分**：哪些模块留同进程、哪些拆独立服务；第一个试点组件（候选：终端 pty、搜索/索引、路径桥与文件传输）。
3. **协议面**：现状 8 齿协议/EditorPeer 控制面演进还是重定。
4. **第一个绞杀里程碑**：可验收的第一刀切片与回归基线。
5. **边角口径**：桥未就绪时的命令降级、超时/取消/埋点、权限边界（第三方扩展文件系统/终端权限先与 VS Code 默认一致）。
6. **上游复核**：每个功能施工前对照 deepseek-harness 最新源码与文档，确认上游尚未新增对应能力面。

---

## 8. 2026-12-14 晚续轮：壳路线与兼容口径核查

### 8.1 monaco-vscode-api（B1-a 候选）事实

- npm 包 `@codingame/monaco-vscode-api` 活跃维护（核查时约 40 万月下载，版本线 37.x/41.x 紧跟 VS Code），定位是把 VS Code 服务拆成可组合的 service override，让自定义界面接入 Monaco、VS Code 配置、主题、调试与扩展能力。
- 扩展宿主形态包括 webworker 宿主与 `ExtensionHostKind.LocalProcess`；真实本地文件系统、终端 pty、调试、原生模块等桌面能力需要 Electron 主进程集成或 VS Code Server/remote agent 一类 Node 后端，不是纯浏览器包自动具备。
- 它不直接提供完整 Code-OSS 工作台外壳；现有资源管理器/SCM/搜索/面板布局与 DSH 定制 UI 迁移时需要重新组装。`initialize()` 设计上一次初始化、服务不可常规卸载；Windows 从源码构建需 WSL（消费发布包不受此限）。
- 结论：**值得做限时探针，但不能当作"换壳即保留全部界面与本地能力"的捷径**。探针至少验证：真实扩展宿主与常见 VSIX、本地 FS/pty/调试、DSH 面板挂载、当前界面还原成本、进程回收。

### 8.2 Cursor/Trae/CodeBuddy 口径

- Trae 官方文档：可从自有市场或 VS Code Marketplace 获取扩展，也支持本地 `.vsix` 侧载；平台相关扩展（如 C/C++）需手动选择对应平台 VSIX。
- CodeBuddy 公开资料显示其既有 IDE 插件形态（支持 VS Code/Cursor/Windsurf 等，经插件 + 本地 MCP/伴生进程集成），也有独立 IDE；其插件兼容前提仍是 VS Code Extension API 与引擎版本。
- Cursor/Windsurf/Trae 等本质上仍是 Code-OSS fork + 真实扩展宿主，因此"它们能装的常见扩展我们也能装"在架构上支持 D6/D9：紧跟稳定 VS Code 引擎版本、保留真实扩展宿主、支持 VSIX/Open VSX，比自研扩展 API 更接近目标。
- 边界仍在：微软专有市场条款与专有扩展、proposed API 白名单、平台原生模块/Electron ABI、扩展声明的 `engines.vscode` 版本上限，任何非微软发行版都无法无条件保证。

### 8.3 当前版本锚点

- `packages/ide/product.json` 记录 VS Code 版本 `1.148.0`；`packages/ide/package.json` 自身为 `1.0.0-dev.2`，并声明 `engines.dsh: ^0.3.0-alpha.1`。
- 上游同步节奏与 DSH 定制补丁隔离方式仍需单独拍板（见 §9）。

---

## 9. 下一轮待决

1. **上游同步策略**：以当前 `1.148.0` 为基线冻结补丁清单，还是安排一次版本追赶；DSH 定制是否全部收敛到独立 contrib/service/host 边界。
2. **第一绞杀切片**：A 生命周期/启动收口、编辑器 AI 薄桥迁移、扩展兼容修复、协议面收敛，哪一个作为可验收第一刀。
3. **薄 AI 第一批范围**：§4.3/§4.4 仍为建议倾向，需逐条确认或删减。
4. **B1-a 探针立项**：时间盒、验收机器与扩展样本、是否允许只做只读 spike 不进主线。
5. **L0 壳路线已定 D14（2026-12-15）**：外壳不迁移 Tauri；Rust/Go 仅替换经度量的热点模块，默认 sidecar，不预设具体模块名单。后续需建立性能基线并按“收益 → 边界 → 协议 → 预编译/分发 → 回收”逐模块立项。
6. **地基第一轮状态**：Q29=D15、Q30=D16、Q31=D12、Q32=D13、Q34=D14、Q35=D17（Keel）、Q36=D18、Q39 并入 D19、Q40=D19 方向、Q41=A 并入 D23、Q42=D22、Q43=D21/D23、Q44=D20/D23；Q37/Q38/Q46/Q47 已收口进基线文档 §5、§6.1、§10.5.3、§12、§13，并新增 D25（扩展宿主常驻推迟为独立探针）、D26（Worker 运行时对齐 fork ABI）。**本节为讨论过程记录，不再保留待决；以 `docs/architecture/DSH-IDE-重写地基与框架-v1.md` 为准。**

---

## 10. 来源与对照依据

### 本地

- `docs/architecture/DSH-IDE-架构文档.md`：两模块边界、进程拓扑、借用与故障矩阵
- `docs/DSH-IDE-架构分层.md` §7：原语言边界（已废止，留档；现行见 `docs/architecture/02-目标架构范式.md`）
- `docs/archive/workbench-pre-rewrite/DSH-IDE-给DSH补充能力.md` §2–§5：HOST-TOOL / IDE-CAP / DROP 通道裁决与禁止项（历史归档，对账待 20 号方案波 0）
- `docs/archive/workbench-pre-rewrite/DSH-IDE-编辑器耦合.md` §4：编辑器 AI 两槽、模型路由、写后诊断定案（历史归档；WB-Q6/Q24 已修订 AI 表面目标）
- `packages/host/LAYERS.md`：Host 插件 L1–L4 分层、隔离与回收约定
- `packages/ide/`：Code-OSS 引擎、内置扩展（约 80 个）、扩展宿主、Open VSX 配置
- `cli/Cargo.toml`：现有 Rust crate 是 VS Code CLI（tunnels/RPC/auth/self-update 等），不是编辑器核心或通用 native sidecar 框架
- `.build/dsh-source/native/system/`：DSH 原生能力包范式（平台预编译、稳定 Node-API、懒加载、独立可执行文件、能力探测）
- `.build/dsh-source/apps/desktop/src/main.ts`：DSH Desktop 主窗口关闭时隐藏而非退出，真正 quit 时关闭 backend/Host
- `.build/dsh-source/apps/desktop/src/tray.ts`：DSH Desktop 托盘“打开/退出”入口
- `.build/dsh-source/apps/desktop-host/src/index.ts`：Desktop Host 子进程运行 DSH profile，收到 shutdown/disconnect 时执行应用关闭
- `.build/dsh-source/`：DSH 上游快照（见 §2.1 commit）

### 外部

- DSH 插件入口形态与生命周期：https://raw.githubusercontent.com/alextangson/dsh-dispatch/HEAD/docs/dsh-plugin-groundtruth.md
- DSH 一切皆插件 / Cordis：https://deepseekharness.online/
- defineTool 写法教程：https://dumplinghuman.github.io/dsh-plugin-tutorial/03-first-tool
- VS Code Extension Host：https://code.visualstudio.com/api/advanced-topics/extension-host
- VS Code 协议型扩展（LSP/DAP 进程隔离）：https://vscode-docs.readthedocs.io/en/latest/extensions/our-approach/
- go-plugin：https://pkg.go.dev/github.com/hashicorp/go-plugin
- Theia 扩展模型：https://theia-ide.org/docs/extensions/
- dsh UI for VS Code：https://marketplace.visualstudio.com/items?itemName=Leathong.dshui-for-vscode
- DSH Studio for JetBrains：https://plugins.jetbrains.com/plugin/37047-dsh-studio
- Obsidian DSH 插件：https://community.obsidian.md/plugins/dsh-harness
- monaco-vscode-api npm README：https://www.npmjs.com/package/@codingame/monaco-vscode-api
- Trae 扩展管理官方文档：https://docs.trae.ai/ide/manage-extensions
- Trae 通用设置/配置导入：https://docs.trae.cn/ide_general-settings
- Cursor VS Code 迁移与 Profile：https://cursor.com/docs/configuration/migrations/vscode
- Cursor 关闭窗口不删除聊天/退出命令语义：https://forum.cursor.com/t/all-instances-of-cursor-closing-on-file-exit/164511/8
- Cursor Agents Window/IDE 窗口恢复讨论：https://forum.cursor.com/t/cursor-always-starts-in-agent-mode-instead-of-ide-mode/165073/79
- Cursor Cloud Agents 与本地 agent 运行边界：https://cursor.com/help/ai-features/background-agents
- CodeBuddy 目录结构与项目/全局配置：https://www.codebuddy.ai/docs/zh/cli/codebuddy-dir
- CodeBuddy IDE 集成文档：https://www.codebuddy.ai/docs/zh/cli/ide-integrations
- VS Code 进程沙箱与 UtilityProcess/扩展宿主：https://code.visualstudio.com/blogs/2022/11/28/vscode-sandbox
- Tauri Node.js sidecar：https://v2.tauri.app/zh-cn/learn/sidecar-nodejs/
- Eclipse 基金会：Cursor/Windsurf 为何 fork VS Code：https://blogs.eclipse.org/post/thomas-froment/why-cursor-windsurf-and-co-fork-vs-code-shouldnt
- Kernax 双平面/fork + Rust sidecar 案例：https://kernax.com/blog/why-we-forked-vscode-dual-plane-architecture
