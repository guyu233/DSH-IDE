# 开工提示词 · Host 模块全量重写优化（可转发）

> **归档（2026-12-18）**：本文件已从 `docs/方案/` 迁入 `docs/archive/foundation-phase/`，所属阶段已完成，仅作历史追溯，不作为现行约束。现行入口：[docs/README.md](../../README.md)、[docs/方案/README.md](../../方案/README.md)。

> 用途：把下面代码块整段发给接手 AI。决策真源为 [`../笔记/重写决策台账.md`](../笔记/重写决策台账.md) 的 H1–H27（2026-12-18 全部定案）；施工方案为 [`18-Host模块全量重写优化方案.md`](./18-Host模块全量重写优化方案.md)。
> 状态：**方案已定稿（2026-12-18），待施工**。本提示词覆盖波 0 → 波 4 全流程；不 git commit（除非用户明确要求）。

## 提示词正文（复制下方代码块）

```text
你接手 DSH-IDE 的「Host 模块全量重写优化」（packages/host）。H1–H27 已全部定案（决策真源：docs/笔记/重写决策台账.md；施工方案：docs/方案/18-Host模块全量重写优化方案.md）。目标：在对外行为等价的前提下，完成 Host 模块全量重写优化——修复 inbox P0、落 P1 热路径优化、内核强类型与接口拆分、typed error、控制器/inbox 状态机、资源账确定性闸门、catalog 迁 TS 构建链、Rust NAPI 加速件（R1–R3）、Job Object + windows-process-tree 双实现、以及波 4 文档收口。按波 0 → 波 4 顺序推进，每波必须先过收口闸才进下一波。

## 零、已确认决策（照此执行，不得重开；H1–H27 全文见方案 §7 与台账 459–467 行）
1. H1=A 行为等价重写：HTTP 路由表/状态码/字段/错误码、C1 信封、五步梯预算、DshEditor 凭证、进程上报语义冻结；探针只加不减、不改既有断言语义。允许的行为变化仅：H19 P0 bug 修复（误报失败→成功，列行为变化评审表）、H24=B 仅新增 trace 日志行、H15=B 启动前 native 门禁 fail closed 报 native-unavailable（不改 C2 九码闭集）。
2. H2=C 范围 = packages/host/src 全量 + 新增 adapters/native/ + packages/host/native/ + catalog/ + scripts/（探针）。
3. H3=A 沿用 L1 三层：装配 index.ts/config.ts → adapters/{runtime,dsh-channel,bridge,native} → kernel/ports.ts + 五内核模块 + shared/；probe-kernel-boundary 继续守门。
4. H4=A 维持内核五模块 lifecycle/process/config/capability/bridge；H5=C 强类型化（消 19 处 any、进程类型归一、删 authority 死参数/noteSurface、去 bus.ts legacy 形状、napi-rs 生成 .d.ts）；H12=B 拆 LifecycleQueries / LifecycleCommands / LifecycleLedger，组合接口只在装配根/attach 用，删公开 lifecycle:any。
5. H6=A napi-rs 3.x（napi 3.17.0）单 crate dsh-ide-native（H13=A 三模块 sampler/discover/control → 1 .node + 平台包 dsh-ide-native-win32-x64-msvc；H14=A Rust 源码 packages/host/native/，.node 不进 Git）；发布形态照 DSH native/system（entry + 平台 optional 包同版本、平台包先发、零 install 脚本、prepack 校验、离线 tarball 安装演练）；RSS 走 sysinfo、句柄走 Win32 GetProcessHandleCount；Rust ≥1.95、@napi-rs/cli 开工前装（本机当前无 cargo）。
6. H15=B 缺 native/加载失败/非 win32-x64 不做 JS 回退，fail closed 报 native-unavailable；必须保证 .node 存在且能成功加载；开窗前先验，不可用就不开窗并给修复路径；当前只考虑 Windows（win32-x64）。
7. H7=A 五波：波 0 基线冻结与闸门 → 波 1 TS 内修 P0+P1 → 波 2 内核重写（端口强类型 + 读写接口拆分 + typed error + 状态机）→ 波 3 适配器重写 + catalog TS + R1/R2 + native 发布形态 + H22-C → 波 4 R3 + H22-A 闭环 + 文档收口。每波收口 = build-host / host tsc 0 error / dsh:probe-plugin 全绿（现有探针只加不减）+ 新增探针过 + dsh:quality 过。
8. H8=A 资源账确定性闸门纳入波 0 并进 dsh:quality 硬闸（manifest↔live 对账、manifest 外进程=0、关窗泄漏=0、kind 清单）；RSS/句柄/斜率先 --record 不卡闸；长时基准放 scripts/。H10=A 两段式：离线 probe-resource-gates.test.mjs 进 dsh:probe-plugin；真机段固定入口 opt-in 对账脚本产出并保存记录。H24=B 波 0 允许给进程登记/退出/清空补 trace 行（仅日志）供真机对账；只读路由 GET /dsh-ide/ide/process 留后续，波 0 不做。
9. H11=A 新增 probe-behavior-baseline.test.mjs 固化对外形状：C1 routeSnapshot() 表、/hello 顶层键、9 个错误码闭集、shutdown 阶段名与预算、进程上报 op 形状；只断键/闭集不断动态值。
10. H18=C 探针物理搬迁在波 0：把 packages/host/scripts/ 中测 workbench/IDE 界面的探针物理搬到 packages/workbench/test/dsh-probes/，同步更新 dsh-probe-plugin / dsh-quality / probe-groups / gen-ledgers 引用及必要的新运行入口；产品源码归属维持（catalog DSH 页面半、editor-ai 控制面与存储、agent-tools、auto-context、app 产物留 host）。
11. H19=B 修 inbox P0 必须根治：jobs Map 为唯一真相，任务仅 queued→taken→settled 三态；删除每任务 noTakerTimer，改 noTakerDeadline + 整个 inbox 单个队列级扫描定时器（只遍历 queue 中仍 queued 的任务）；take() 与 wakePoller() 合并为 deliverNext(poller)；总超时定时器只由 settle() 清理；补状态迁移矩阵探针。不要用「take() 里补一行 clearTimeout」的补丁式修法。
12. H20=A 缓存/裁剪/日志：文件指纹（mtime+size）缓存 ready-stamp/discover + 关键动作主动失效；registry 保留最近 256 条 exited 行并删 disposeAll/clear 死代码；trace 保持同步落盘但缓存目录已建 + 字节计数触发 2MB 轮转；asar 整文件读统一为流式读（复用/提取 shared 读取）；session.ts 统一路由鉴权 guard。
13. H21=A typed error（带 code 的自定义 Error 子类）+ policy.ts 按 code 分类（不改对外文案与 9 码闭集）+ reportProcess 判别联合 + DSH 式 verify-typed-errors 机械门禁（产品源码禁止裸 new Error，必须是 typed error 带 code 或写 /* plain-error: 理由 */）。
14. H23=A NAPI 混合：短调用（采样快照、discover、发关闭信号/强杀）同步导出；waitForExit 用 AsyncTask + AbortSignal 返回 Promise。
15. H25=A 控制器显式 phase 状态机：phase 枚举 + 允许迁移表 + 只进不退守卫 + 关键不变量探针；shutdown 五阶段顺序/阶段名/预算不变（refuse→drain→flush→dispose→kill，总预算 10s）。
16. H16=B / H26=A catalog：catalog/src/*.js 迁 TS，用仓库已有 esbuild 0.27.2 打成同一个单文件 IIFE catalog/client.js（DSH 加载器只读 exports["./client"] 整文件注入，不能改 ES module）；client.js 不入 Git（git rm --cached + .gitignore）；dsh:quality/打包脚本先构建再校验，tgz 带产物。
17. H22=A+C 同时实现（不是主备/兜底，每次启停流程都参与）：A=Rust Job Object 控制面（启动 CreateJobObject + KILL_ON_JOB_CLOSE + spawn 后 AssignProcessToJobObject；强杀 TerminateJobObject；优雅关闭 EnumWindows + WM_CLOSE；等待用 waitForExit；父 PID 看门狗保留）；C=@vscode/windows-process-tree 0.8.0 观测面（getProcessTree/getProcessList 带 Memory|CommandLine：启动初始树记录、运行期树身份/命令行数据源、杀前快照、杀后 0 残留验收、H24 真机对账数据源；若 C 列表中有 IsProcessInJob=false 的脱离进程，Rust 按 C 的 pid 清单补杀）。C 打包：锁 0.8.0 MIT，vendor 预编译件到 packages/host/native/vendor/windows-process-tree/（build/Release/windows_process_tree.node + lib/index.js + lib/promises.js + LICENSE + typings），不走其 node-gyp rebuild 安装脚本；启动前 native 门禁同时校验 Rust .node 与 C 的 .node，任一失败按 H15 fail closed 报 native-unavailable。本机已实测该预编译件在 Node 22.23.2 win32-x64 可加载。
18. H27=A：R4 不进 Rust；makeJunction 改 Node 自带 fs.symlinkSync(target, linkPath, 'junction')，where.exe 子进程删除并统一走 system-path.ts 已有纯 JS PATH/PATHEXT 遍历。Rust 只为实测/结构性性能收益的热点与慢子进程消除而写。
19. H9=B：文档/契约单源统一放波 4 收口（N1–N6 命名表进 docs/architecture/02-目标架构范式.md；重写 packages/host/LAYERS.md + 规格变更闸；注释对账 dshProtocol.ts:39、install-prepare.ts:6、registry.ts:13）。波 4 前不要提前改这些文档。
20. 不变边界：单 DSH 插件包 + 一个 Electron 窗口；一棵进程树、一个生命周期权威；不建独立常驻 supervisor/守护、不用 sidecar；无云 agent、无遥测；C1/C2/C3 契约形状与 9 错误码闭集冻结；能力借用方向 IDE→DSH；对标只看 Cursor 最新版本（不参考 Trae/CodeBuddy 等）；不 git commit。

## 一、开工前必读真源（按顺序，读完再动手）
1. docs/方案/18-Host模块全量重写优化方案.md 全文（唯一施工方案）；
2. docs/笔记/重写决策台账.md（重点 H1–H27 与硬约束、Q1–Q58）；
3. docs/笔记/2026-12-18-Host模块优化空间评估.md（历史评估快照，与 H1–H27 冲突处按定案；注意其中「JS 回退」「R4 用 Rust」「补一行 clearTimeout」已被 H15/H19/H27/H22 取代）；
4. docs/architecture/02-目标架构范式.md、03-骨架与触点.md、docs/方案/01-总体落地方案.md、08-W3桥总线设计.md、10-W4内核与适配器设计.md；
5. packages/host/src/**（63 个 .ts）、packages/host/scripts/**（122 个 probe-*.test.mjs + opt-in 脚本，当前离线探针 119 条）、packages/host/LAYERS.md、packages/host/README.md、packages/host/package.json、scripts/{dsh-probe-plugin,dsh-quality,probe-groups,gen-ledgers,gen-peer-paths}.mjs、packages/host/scripts/build-host.mjs、build-catalog-client.mjs；
6. 外部基线（开工时重新取最新默认分支并记录 commit）：VS Code 1.152.0 main a20760f3eac8efa4dfaa2604dc063f2244a7f7ac、deepseek-harness 0.3.0-rc.4 master 9e7a0955611d0ce6ad198b8b750cbb90ee1d120b、Cursor 最新 changelog（2026-12-07）、napi-rs 文档、windows-process-tree 0.8.0 typings/README、Microsoft Win32 Job Objects 文档、Node fs 文档。已查阅的锚点见方案 §9。

## 二、施工顺序与每波交付
【总纪律】每波开始先建 %TEMP%\dsh-host-rewrite\waveN\ 证据目录并记录 git HEAD/工作树；同一时刻只允许一个写者；每波完成后先亲跑全套闸，再写 docs/方案/19-Host模块全量重写记录.md 对应章节（含改动文件、命令、原始输出路径、探针数、行为变化评审表、外部参照）后才进下一波。

### 波 0 — 基线冻结 + H18=C 搬迁 + 行为基线 + 资源账闸门 + H24 trace/真机脚本
- B0-0 基线：不改产品代码；记录现有 119 离线探针两次全绿输出、dsh:quality 基线、build-host/tsc 基线；备份 packages/host/src、scripts 关键文件到 %TEMP% 并写清单（文件名 + 行数/块数/断言行数）；记录当前 HEAD 与工作树状态。
- B0-1 H18=C：审计 packages/host/scripts 全部探针，输出「文件 → 测什么 → 归属（host/workbench/joint-live）→ 迁移后运行入口」清单；把测 workbench/IDE 界面的探针物理迁到 packages/workbench/test/dsh-probes/；同步更新 scripts/dsh-probe-plugin.mjs、scripts/dsh-quality.mjs（shell probe 路径 + 新 workbench 离线探针运行入口，沿用隔离 DSH_HOME）、scripts/probe-groups.mjs（扫描目录加新目录，四组非空）、gen-ledgers --check，必要时 probe-untracked-source 规则；只改路径/引用，不改断言语义。
- B0-2 H11：新增 packages/host/scripts/probe-behavior-baseline.test.mjs，固化 C1 routeSnapshot() 表、/hello 顶层键、9 个错误码闭集、shutdown 阶段名与预算、进程上报 op 形状；只断键/闭集，不断动态值。
- B0-3 H8/H10：新增 packages/host/scripts/probe-resource-gates.test.mjs，覆盖真实 diffProcessLedger / PROCESS_MANIFEST / kind 清单 / 关窗后 leak 判定（不得只测假数据），自动进 dsh:probe-plugin 与 dsh:quality 硬闸；确认 probe-groups --check 与 gen-ledgers --check 通过。
- B0-4 H24=B：给进程登记/退出/清空补 trace 行（仅日志，不改任何行为/字段/错误）；新增固定入口 opt-in 真机对账脚本（建议 packages/host/scripts/probe-resource-live.mjs，必须加入 dsh-probe-plugin 的 skip 集，人工/真机验收运行），产出并保存对账记录（manifest 外进程数、关窗后 live 行数）。
- 波 0 收口：build-host / host tsc 0 error / dsh:probe-plugin 全绿（含新增探针）/ dsh:quality 全过 / probe-groups --check / gen-ledgers --check；写 19 记录波 0 章节。此后进入波 1。

### 波 1 — TS 内修 P0 + P1
- 按方案 §2.1 重写 kernel/capability/inbox.ts：jobs Map 唯一真相、queued→taken→settled、单队列级扫描定时器、deliverNext(poller)、settle() 唯一清理；删除每任务 noTakerTimer；新增状态机矩阵探针（含 P0 复现：ask → ~100ms take → >2s complete 成功；同步取/挂起取/超时/取消/dispose/多任务/重挂/maxPending）。写行为变化评审表（P0 一条）。
- 按方案 §3.1 落 P1：asar 流式读取统一；ready-stamp/discover 指纹缓存 + 主动失效；trace 去重复 syscall + 2MB 轮转（保持同步）；registry 保留最近 256 exited 行 + 删 disposeAll/clear 死代码；session.ts 统一路由鉴权 guard。既有 probe 全绿、断言不放宽。
- 波 1 收口：同波 0 全套闸 + 新增 inbox 探针过；写 19 记录波 1 章节。

### 波 2 — 内核全量重写 + 强类型 + typed error + 控制器状态机
- kernel/ports.ts 强类型化（0 any；进程类型归一）；LifecycleKernel 拆三接口（LifecycleQueries/LifecycleCommands/LifecycleLedger），组合只在装配根/attach 用；删生命周期公开 any、authority 死参数/noteSurface、bus.ts legacy inbox 形状。
- kernel/lifecycle/controller.ts 按 H25=A 改显式 phase 状态机 + 允许迁移表 + 只进不退守卫 + 不变量探针；shutdown 五阶段名与预算不变（H11 基线绿）。
- H21=A：typed error 类（带 code）+ policy.ts 按 code 分类；reportProcess 判别联合；新增 DSH 式 verify-typed-errors 机械门禁（AST 扫描产品源码，禁止裸 new Error，允许 typed error 或 /* plain-error: 理由 */），接入 dsh:quality 或探针集；对外文案与九码闭集不变。
- 波 2 收口：同波 1 闸 + probe-kernel-boundary 0 违规 0 环 + 端口/状态机/typed-error 新探针全绿；写 19 记录波 2 章节。

### 波 3 — 适配器重写 + catalog TS + R1/R2 + native 发布形态 + H22-C + H27
- adapters/runtime、dsh-channel、bridge 内部重写清理；新增 adapters/native/（TS 装载器 + native 门禁：校验 Rust .node 与 vendor C .node 存在且可加载；失败 fail closed native-unavailable；开窗前验）。
- Rust crate packages/host/native/（dsh-ide-native，napi-rs 3.x；Rust≥1.95、@napi-rs/cli 先装；若无法安装/构建，停下报告，不绕路不兜底）：sampler（R1：sysinfo RSS + GetProcessHandleCount；snapshot 返回 Promise）+ discover（R2：Win32 Registry API 直读，候选顺序/匹配规则等价保留 env→LOCALAPPDATA→execPath→App Paths/Uninstall）；发布形态照 DSH native/system（平台包 dsh-ide-native-win32-x64-msvc、同版本、平台包先发、零 install 脚本、prepack 校验 Node-API 导出/CPU 架构、离线 tarball 安装演练）；.node 不进 Git/不进 asar；对拍证据（同输入结果一致 + 耗时对照）。
- H22-C：vendor windows-process-tree 0.8.0 预编译件到 packages/host/native/vendor/windows-process-tree/（node + lib/index.js + lib/promises.js + LICENSE + typings），不跑 node-gyp；接入实时进程树/命令行数据源（初始树记录、运行期采样、对账数据源）；确保打包 files 覆盖 native/vendor 资产。
- H16/H26：catalog/src/*.js 迁 TS；重写 build-catalog-client.mjs 用 esbuild 0.27.2 打单文件 IIFE catalog/client.js；git rm --cached 移出跟踪 + .gitignore；dsh:quality/打包脚本先构建再校验；tgz 含产物。不得改 ES module 形态。
- H27=A：makeJunction → fs.symlinkSync(target, linkPath, 'junction')；where.exe 删除走已有纯 JS PATH/PATHEXT 遍历。
- 波 3 收口：同波 2 闸 + native 装载/缺失 fail-closed 探针 + R1/R2 对拍 + catalog 构建/打包验证 + 全量探针绿；写 19 记录波 3 章节。

### 波 4 — R3 + H22 A/C 全量闭环 + 文档收口（H9=B）
- Rust control（R3）：Job Object 创建 + SetInformationJobObject(KILL_ON_JOB_CLOSE) + spawn 后 AssignProcessToJobObject；TerminateJobObject 强杀；EnumWindows + PostMessageW(WM_CLOSE) 优雅关闭；waitForExit 用 AsyncTask + AbortSignal（H23=A）；IsProcessInJob 检查并由 Rust 按 C 列表补杀脱离进程；与 C 观测按方案 §4.2 五步流程接入每次启停；父 PID 看门狗保留。
- 真机验收（在可用 Windows 环境，证据存 %TEMP%\dsh-host-rewrite\wave4\real-host\，不得伪造）：隔离真 Host + 正式 staged app 开窗/关窗/强杀零残留；Job Object 回收；C 杀前快照 + 杀后 0 残留验收；opt-in 对账脚本产出记录。
- H9=B 文档收口：N1–N6 命名表写进 docs/architecture/02-目标架构范式.md；重写 packages/host/LAYERS.md（对齐实际目录 + 规格变更闸，与 probe-kernel-boundary 同源）；注释对账 dshProtocol.ts:39 / install-prepare.ts:6 / registry.ts:13；更新 docs/README.md、docs/方案/README.md、docs/笔记/重写决策台账.md、docs/方案/19-Host模块全量重写记录.md。
- 波 4 收口：全部闸 + 真机证据 + 文档对账完成；写 19 记录波 4 章节与最终报告。

## 三、子智能体使用（用户要求：提高效率，但不破坏波次与单一写者）
- 你是主智能体：负责读真源、维护波次闸、统一写文件、亲跑最终闸门与最终复核；每个子智能体用独立上下文分担可并行的只读/审计任务，不替代你的验证责任。
- 每波可并行派发的只读任务（不得互相写同一文件）：
  1. 现状影响面审计：该波涉及源码/探针/脚本/文档引用的精确清单（file:line + 建议改动），如 H18=C 探针归属分类、P1 热路径锚点复核、kernel ports 的 any 清单、typed-error 裸 new Error 清单、R1/R2/R3 对拍点清单；
  2. 外部成熟项目对照：开工时在线取 VS Code、deepseek-harness 最新默认分支代码与文档（以及 napi-rs/sysinfo/windows-process-tree/微软官方文档），核对关键机制并给commit/文件/行或 URL；记录对照结论到 19 记录；
  3. 每波完成后的独立复核：diff 范围是否越界、探针数/断言未减少、行为基线未破、文档与台账一致性抽查；
  4. 打包/native 发布演练或真机证据整理（只读/独立目录）。
- 写操作与真机必须串行：源码树、构建产物、%TEMP% 快照共用，同一时刻只允许一个写者；真机独占 Electron/状态根，禁止并行开多窗口/多 Host。
- 子智能体回报须含：检查范围、命令、原始证据路径、file:line、通过/失败/阻塞、未决项；不得推测、不得只给摘要。主智能体必须亲自抽查关键 diff 与原始输出，并亲自复跑每波 build-host / tsc / dsh:probe-plugin / dsh:quality（或涉及真机时的关键真机命令）后才能宣布该波通过；不得凭子智能体报告放行。
- 子智能体权限：不得改已确认决策/锁定契约、不得放宽/删除断言、不得改 workbench 产品源码、不得 git commit、不得留临时配置。若当前环境无子智能体工具，如实报告并改用并行只读任务/分批执行，不得省略任何闸门。

## 四、积极参考成熟的新项目 + 外部基线（每波都做）
- 按用户基线：架构/方案/讨论必须以 VS Code 与 deepseek-harness 的 GitHub 最新代码（默认分支）与文档、以及 Cursor 最新版本为对照依据，引用到具体文件/提交/版本，不凭印象、不只看本地冻结树；结论写入 19 记录与必要台账。
- 对具体实现问题积极参考最新成熟项目与官方文档（napi-rs、sysinfo、windows-process-tree、Win32 Job Objects、Node fs 等），重点学习机制，不照搬代码；涉及 Cursor 时只作产品基线（闭源无实现细节，不能编造）。
- 不得以外部对照为名重开 H1–H27 已定决策；若对照发现冲突或更优但需改决策，停下上报用户，不自行改方向。

## 五、硬约束 / 不做 / 停下条件（遇到问题不绕路不兜底）
- 硬约束：不改 packages/workbench/src 产品源码（除波 0 探针搬迁到 packages/workbench/test/dsh-probes/ 与波 4 指定注释对账）；不改 C1/C2/C3 契约形状/路由/字段/文案/9 码闭集/五步梯预算/进程上报 op 形状；不做 JS 回退（H15=B），不建 sidecar/守护进程；不新增未批准运行时依赖（允许 napi-rs/sysinfo/Windows crate 与 vendor windows-process-tree 0.8.0 预编译件；不跑任何第三方 install 脚本/node-gyp）；.node 与 catalog/client.js 不进 Git；不新增遥测/云；不 git commit。
- 不做：W5/Q16/资源账长期化只读路由（GET /dsh-ide/ide/process）等专项；不改 workbench UI/快捷键/设置键；不修改 H1–H27 已锁定结论。
- 遇到问题不绕路不兜底：任何测试/探针失败先查根因并修根因，不跳过、不放宽断言、不改既有探针语义、不暂时禁用、不写假数据过闸；native 缺失/加载失败必须按 native-unavailable fail closed 并给修复路径，不用 JS 兜底；打包必须真实预编译件随包加载（H15），不得运行时编译或安装期编译；不得把未实测阈值写成冻结常量；不得伪造真机结果。
- 停下告知（只有这些情况才停，停下必须给：现象、已排查范围、报错原文、file:line、证据路径、可选方案与代价）：
  1) 必须改已确认决策或契约/九码闭集才能继续；
  2) 探针必须放宽/删除断言，或与既有基线冲突无法等价；
  3) 必须改 workbench 产品源码或新增未批准依赖/进程/守护/sidecar；
  4) Rust 工具链、@napi-rs/cli、native 构建/加载或打包前置无法按计划准备（如无 cargo/网络不可用），且无法在环境内解决；
  5) 真机验收无法执行或持续失败定位不到根因；
  6) 外部基线对照显示与方案冲突或文档真源不自洽。

## 六、交付与报告
- 每波结束：更新 docs/方案/19-Host模块全量重写记录.md 对应章节（波次、日期、改动文件清单、命令与原始输出路径、探针数前后/断言变化、行为变化评审表、外部参照 commit/URL、残余风险/未决项），不要编造未执行的结果。
- 最终报告必须逐项对账：波 0–波 4 各闸（build-host / host tsc / dsh:probe-plugin 全绿两次 / dsh:quality / probe-kernel-boundary / 行为基线 / 资源账离线+真机 / native 打包演练 / 真机零残留）pass/fail、证据路径（%TEMP%\dsh-host-rewrite\...）、改动文件、新增/迁移探针清单、Rust native 产物与 vendor 清单、行为变化评审表、文档对账清单、残余风险；只有全部通过才写「Host 模块全量重写优化完成」，未过照实列 blocker，不宣称完成，不 git commit。
```