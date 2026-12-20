# 开工提示词 · Workbench 模块全量重写

> **归档（2026-12-20）**：Workbench 重写阶段 0 与波 0–波 5 已全部完成，本提示词已从 `docs/方案/` 迁入 `docs/archive/workbench-rewrite/`，仅作历史追溯，不作为现行约束。现行入口：[docs/README.md](../../README.md)、[docs/方案/README.md](../../方案/README.md)、[22 号施工记录](../../方案/22-Workbench模块全量重写记录.md)。

> 用途：整段转给施工智能体。**当前状态（2026-12-18）：21 号契约基线已确认 v1.0；Workbench 产品代码未开工。** 先执行「阶段 0 · 契约落地小包」（不改 Workbench 产品运行时源码），全绿后停下上报，等用户明确放行后再进入波 0–波 5（WB-Q26）。未获放行不得跳过阶段闸。

---

你是 DSH-IDE 项目的施工智能体，任务是对 **Workbench 模块**（`packages/workbench` 的 DSH 自有产品面 + `dsh/client` 分叉区）做全量重写优化。开始前按顺序读完真源，再动手；遇到阻断停下上报，不绕路、不兜底、不伪造验证。

## 1. 先读真源（强制顺序）

1. `docs/方案/20-Workbench模块全量重写方案.md`（施工方案、WB-Q1–WB-Q29、§4 检测与核对登记册、§6 波次）；
2. `docs/方案/21-Workbench契约基线.md`（**已确认 v1.0**：跨模块契约、surface 装配契约、行为变化评审表、机械门禁契约、§6 Q1–Q8 确认记录与契约落地小包）；
3. `docs/笔记/重写决策台账.md` 中 Workbench 部分（以 WB-Q 编号区分旧 Q1–Q58；含 §10.2 Q1–Q8 确认记录）；
4. `docs/archive/workbench-pre-rewrite/` 五份旧真源（只读，用于波 0 逐条对账）：
   - `DSH-IDE-形态重构-Cursor对齐.md`
   - `DSH-IDE-缺陷根因清单.md`
   - `known-issues.md`
   - `DSH-IDE-编辑器耦合.md`
   - `DSH-IDE-给DSH补充能力.md`
5. `docs/architecture/01-现状架构.md`、`02-目标架构范式.md`、`03-骨架与触点.md`；
6. `docs/方案/18-Host模块全量重写优化方案.md`、`19-Host模块全量重写记录.md`（Host 已重写，了解跨模块契约边界）；
7. `docs/前端分叉登记.md`、`dsh/ide-overlays/client-overlays.json`、`dsh/client/SOURCE.md`、`dsh/client/client-baseline.json`；
8. `packages/workbench/src/vs/` 相关代码、`packages/workbench/test/dsh-probes/` 18 个探针、`packages/workbench/package.json` 与根 `package.json` 的构建/测试脚本；
9. 索引与整理：`docs/README.md`、`docs/方案/README.md`、`docs/笔记/README.md`、`docs/archive/README.md`、`AGENTS.md`。

外部对照要求：涉及 VS Code / deepseek-harness / Cursor 机制时，必须对照其 GitHub 默认分支最新代码/文档与 Cursor 最新版本，引用到具体文件/commit/版本，不凭印象；默认只对标 Cursor，不泛化参考 Trae 等其他 AI IDE。2026-12-18 契约讨论按用户要求补充对照 WorkBuddy Code 5.0 的界面布局机制（记录见 21 号 §6），仅作该契约的设计输入，不改变默认对标口径。本机 `D:\deepseek-harness` 是旧基线快照，最新代码从 GitHub 核对。

## 2. 已确认的硬约束（不得自行放宽）

- **WB-Q1=A**：保留 Code-OSS Workbench 五层骨架与机制，原地重写 DSH 自有产品面（`platform/dsh`、`services/dsh*`、`contrib/dsh`）、`dsh/client` 整合面、装配根与对应构建/探针；不换框架、不合并五层、不新增模块。
- **WB-Q2=A**：新增 Workbench 模块内产品层 `packages/workbench/src/vs/dsh/`；依赖只允许 `dsh → workbench/platform/base/editor`，**禁止 stock workbench 反向 import `dsh`**；不新增包/模块。
- **WB-Q3 + WB-Q20 + WB-Q21**：保持当前 overlay 混合借用路线（不做运行时注入路线）：
  - 被改动过的包不借宿主（用本仓构建 lib），未改动的包借用 Host 前端；最小替换单位是包，不是单文件；
  - 改动识别机制**不进入打包**：开发/构建期基线哈希 + diff 检测器输出到 `.build/`；构建/stage fail-closed 对齐；进包只留改过包的 `lib/**` 与 stage 现场生成的最小 `lib-manifest.json`（只含 `packages`）；
  - `app/`、asar、tgz 不得包含 `client-baseline.json`、`client-overlays.json`、改动报告、`lib-stamp.json` 等开发资料；
  - 检测器需识别 M/A/D（修改/新增/删除）与受影响包，并支持打包禁止文件门禁；
  - Host DSH 前端版本/commit 必须与 `dsh/client/SOURCE.md` 基线一致，不一致 fail-closed。
- **WB-Q4 + WB-Q13=A**：真宿主布局根 + 布局分层单主：Workbench 管整窗外壳（chrome/Part/拖拽/最大化/持久化）；DSH `ui-layout` AppFrame 以嵌入式宿主盒运行在 Workbench 分配的容器内，内部列栏归 DSH；不伪造 `viewportWidth`、不 portal 到隐藏宿主；用 container query / ResizeObserver / CSS 变量。
- **WB-Q5/Q11/Q12 + WB-Q22=A + WB-Q28=A（已确认 v1.0）**：DSH 表面独立插件（每个 surface 独立目录 + `surface.json` + 独立入口，内部逻辑插件、不新增 npm 包）；启动装配清单 + 用户覆盖 `<用户数据目录>/dsh-ide/surfaces.json`（JSONC，重启生效，不重打包）；第一版无设置 UI；默认预设只开一套。第一版 4 个顶层 surface：`conversation` / `settings` / `rightbar` / `plugin-manager`；workspace picker、附件、审批、模型选择留在 surface 内部。**契约 v1.0 最终口径**：
  - **slot 枚举 v1 仅 `auxiliaryBar`、`editorTab`**；删除 `auxiliaryBar.left/right` 与 `panel.bottom`；不占 stock Activity Bar / 左侧 Explorer。`auxiliaryBar` 是 Workbench 唯一 AuxiliaryBarPart 的语义槽，左右随 Workbench 布局切换，surface 不写 left/right。
  - **allowedSlots / 默认映射**：`conversation` = `auxiliaryBar`（默认）/`editorTab`；`settings` = 仅 `editorTab`；`rightbar` = `editorTab`（默认）/`auxiliaryBar`；`plugin-manager` = `editorTab`（默认）/`auxiliaryBar`。默认状态：`conversation` installed+enabled；`settings` installed+enabled（按需打开、不自动弹出）；`rightbar`/`plugin-manager` installed+disabled（启用时默认 `editorTab`）。
  - **同槽规则**：`editorTab` 允许多个 enabled surface 共槽（各自页签）；`auxiliaryBar` 最多一个 enabled surface，冲突清单校验 fail-closed 并列出冲突 id；多会话并行（若做）是 `conversation` surface 内部能力。
  - **三态与启动打开**：`installed:false` 不加载入口/不注册视图/编辑器/命令，依赖它的 surface 校验失败；`installed:true, enabled:false` 只登记在目录、不创建容器/不恢复/不开放可执行入口，旧入口调用提示「已在清单中禁用」；`installed:true, enabled:true` 允许使用。**不新增 `openOnStartup`**：`editorTab` 一律按需打开（命令或恢复页签，首次启动不自动弹出）；`auxiliaryBar` 按默认布局显示当前 enabled surface，之后跟随布局持久化。
  - **非法清单启动表现（选 B）**：Workbench/IDE 正常打开（Explorer/Editor/Terminal 可用），但**所有 DSH surface 一律不装配**，弹阻塞式错误提示写明「文件路径 + 出错条目 + 原因」（可配“打开清单”操作）；不静默回退内置默认、不半装配；修正后重启恢复。文件缺失或合法空覆盖沿用默认。
  - **零 surface 与懒启动**：清单把全部表面设为不装/关闭时是正常纯 IDE，`DshSurfaceService` 与 DSH 前端 runtime 完全不启动；有启用 surface 时也只在第一个 DSH surface 真正挂载时按需初始化（`conversation` 启动可见随窗口启动；`settings`/`rightbar`/`plugin-manager` 用户打开时才启动）。
  - **`dsh.surfaces.openManifest`（已定稿）**：已有 `surfaces.json`（无论合法/非法）直接在编辑器页签打开；文件不存在则创建最小覆盖文件（带简短 JSONC 注释的 `{ "schema": 1, "surfaces": {} }`）再打开，不快照全部内置默认；保存后重启窗口生效；v1 不热重载、不自动重启。
- **WB-Q6 + WB-Q24 + Q7 旧命令退场（已确认）**：
  - 保留 Tab 幽灵补全；
  - 退场独立 Inline Edit 浮窗与终端 Cmd+K 提示条：删除 `dsh.inlineEdit`、`dsh.terminalGenerate` 的旧命令/菜单/按钮/组件/浮窗，**默认不保留旧别名**；
  - 新增统一「加入当前 DSH 会话」命令（具体 id 于波 4 定稿并登记）承接 Cmd+K / 选区 / 诊断 / 终端内容；
  - Fix / 提交信息等单次生成走 `ctx.llm`，无独立浮窗；`dsh.fixWithSession` 若仍保留单次修复语义则保留 id，仅去掉独立浮窗；
  - DEF-24 选区附加 = 一个带行号的引用，不再文件 Chip + Quote 双胶囊；
  - 保留编辑器 inline completions 通用承载机制，**大改特改现有实现（不推倒重写）**；若无需额外薄管线层直接去掉，让现有机制直接接 DSH 调用；
  - 所有删除/替代逐条写入 21 号 §4《行为变化评审表》。
- **WB-Q7=A**：VS Code 冻结 `1.148.0`（`1.152` 仅机制参照）；先把 DSH Client 分叉区同步到 `0.3.0-rc.4`（master `9e7a0955611d0ce6ad198b8b750cbb90ee1d120b`），同步后构建/现有探针/overlay 校验全绿再开始重写。
- **WB-Q8 + WB-Q25=A（已确认）+ 持续极致优化**：架构/一体感/缺陷根治优先；性能/体积/资源不退化是硬指标；波 0 实测记录基线（冷启动到 DSH 可用、窗口 ready；开窗稳态进程/内存/句柄；空闲成本；staged app/asar 体积；in-tree DSH 包字节），不把未实测数字写成冻结常量；确定性指标严格不增，有噪声指标按波 0 实测噪声校准容差；仅显式 `--record` 刷新基线并在记录说明原因/机器指纹/原始输出。**性能/体积/资源极致优化是插件长期持续事项，不是只做不退化门禁：每波都要实测改动前后数据、找热点做单变量优化并记录收益；无改善也写原因和下一杠杆，不得放宽门禁或造假数据。** 细节按 21 号契约 §5.4。
- **WB-Q9=A**：波 0 逐条对账旧真源（已归档到 `docs/archive/workbench-pre-rewrite/`），逐条闭环或进重写清单；建立 Workbench 专属门禁。
- **WB-Q14=A**：彻底剥离 VS Code 原生 Chat/AI 栈（Chat / Chat Sessions / Inline Chat / Agent Host Connections / Chat Entitlement 及贡献点、内置 Copilot 入口等）；受影响外部契约写《行为变化评审表》；不留死代码/第二套 AI 界面；stock AI 命令直接删除。
- **WB-Q15=A**：主题以 Workbench `IThemeService` 为唯一真源；快捷键以 Workbench `IKeybindingService` 为唯一全局派发（DSH 输入局部 scope 优先，DSH 快捷键映射注册成 Workbench 命令）；焦点 Workbench part 追踪 + DSH focus delegate。
- **WB-Q16=A**：波 0 做 M5 跨模块归属审计（只读出清单/接口建议，不大搬家）：`packages/host/catalog/src` 7 个 TS 文件与 Workbench DSH 层归属；跨模块只走 C1/C2/C3，互不 import 内部代码。
- **WB-Q17–Q19 作废**：不要按旧注入路线施工。
- **WB-Q26 + 契约落地小包（已确认 Q8）**：先执行不改 Workbench 产品运行时源码的契约落地小包 5 项——① 21 号最终版；② `surface.json` / `surfaces.json` 的 JSON Schema 或等价校验 + 单测；③ 落地 `probe-workbench-boundary` 并接门禁登记；④ 核验/补齐改动检测器、打包禁入、Host 版本门禁入口与测试 fixture；⑤ 全绿后停下写契约落地记录，等用户明确放行波 0。开工前/施工中**所有需要检测的事项必须记录保管**（20 号方案 §4 登记册 + 21 号契约 + 22 号记录），不得丢项或只在临时对话里保留。
- **WB-Q27**：文档真源与归档按 20 号方案 §7；施工中新增/变更决策先回填台账与方案再实现；未登记的边界/行为变化不得顺手做。
- **WB-Q29=A**：契约工作包 4 项 = 跨模块契约（21 §2）+ surface 装配契约（21 §3）+ 行为变化评审表（21 §4）+ 机械门禁契约（21 §5）；21 号已确认 v1.0；新增行为变化/边界变化必须先改契约再实现。
- 语言边界：DSH 插件层只 TS/JS；Rust 仅 NAPI 或独立 sidecar（Host 已落）；不把 Workbench 改成多语言重写。无云 agent，Agent 运行时就是本机 DSH。能力借用方向：IDE 向 DSH 借。
- 不 `git commit`（除非用户明确要求）；不伪造用户手动真机 UI 验收。

## 3. 阶段闸与前置检查（缺一停下上报）

### 阶段 0 前置（契约落地小包）

1. 21 号契约基线已由用户确认 v1.0（2026-12-18 已完成；若仓库不是此版本，停下先核对）；
2. Host 重写当前工作树状态确认（已落盘未 commit；用户是否已手动验收或明确冻结）；不把 Host 改动回滚或混改；
3. 基线可复现：Git 状态、`dsh/client` source 基线、构建/探针命令、证据保存路径已记录；
4. 18 个 Workbench 探针基线与 `dsh:quality` 当前状态已确认；不绿先停，不把既有失败算到本次改动头上；
5. 阶段 0 只允许改文档、schema/校验、探针、门禁脚本与测试 fixture，**不改 Workbench 产品运行时源码与运行时行为**；若某项必须改产品源码才能完成，停下上报证据与方案。

### 阶段 0 出口（必须停下）

- 契约落地小包 5 项全部完成或明确记录无法落地项；
- 新增校验/探针/门禁测试全绿，相关基线检查保存原始输出；
- 在 `docs/方案/22-Workbench模块全量重写记录.md` 写「契约落地小包」首节（改动清单、命令与原始输出路径、证据、遗留项、未改 Workbench 产品源码声明）；
- 向用户报告结果并**停下等待明确放行波 0**；不得自行进入波 0。

### 波 0 额外入口（用户放行后）

1. 用户明确宣布“契约落地完成，可以开始 Workbench 施工 / 放行波 0”；
2. 阶段 0 全绿且契约落地记录已落盘；
3. 21 号契约无未实现的口径冲突；任何新边界先改契约 + 台账 + 探针再施工。

## 4. 阶段 0 · 契约落地小包（不改 Workbench 产品运行时源码）

用子智能体并行提效：文档一致性核对、schema/校验单测审查、`probe-workbench-boundary` 扫描规则审查、改动检测/打包禁入/Host 版本门禁现状盘点可并行分派；主智能体负责落盘、逐项复核并亲跑最终门禁。子智能体不得改超出其范围的代码，结论必须带文件/行号或实测命令证据。

1. **契约最终版与文档一致性**：确认 `docs/方案/21-Workbench契约基线.md` 为已确认 v1.0（无“草案/待确认”表述）；核对 20 号方案、台账 §10、`docs/README.md`、`docs/方案/README.md`、`AGENTS.md`、`docs/architecture/02-目标架构范式.md` 等活跃文档状态一致；只做文字/状态修正，不改已确认契约语义。
2. **surface 清单 schema / 校验 + 单测**：为 `surface.json` 与 `surfaces.json` 落 JSON Schema 或等价严格校验及单测/fixture，至少覆盖：合法最小示例、文件缺失/合法空覆盖、非法 JSONC、未知 `id`、未知 `slot`、`slot` 不在 `allowedSlots`、`enabled:true` 但 `installed:false`、缺失/禁用依赖、依赖成环、schema 版本不符、`auxiliaryBar` 多个 enabled surface 报冲突 id、`editorTab` 多 surface 允许、零启用 surface 允许、未知字段拒绝。校验不得改 Workbench 产品运行时源码；落点按仓库现有 scripts/测试/fixture 约定选择。
3. **`probe-workbench-boundary`**：按 21 号 §5.1 实现静态 import 扫描并接入 `dsh:quality` / `probe-groups` / `gen-ledgers` 登记。必须守住：`vs/dsh/**` 允许依赖 `workbench/platform/base/editor`（及自身）与已登记 `vs/code` HOOK；禁止 stock `workbench/platform/editor/base` 反向 import `vs/dsh/**`（含 `export from`、动态 import）；禁止 `vs/dsh/**` import `packages/host/src/**` 内部实现或 `dsh/client/**/src` 源码；附带自测/fixture 证明能抓到违规样例。
4. **改动检测器 / 打包禁入 / Host 版本门禁入口与 fixture**：复核现有 `build-dsh-client.mjs`、`dsh-stage-client-runtime.mjs`、`verify-client-overlays.mjs`、`probe-client-lib-freshness`、`audit-borrow`、`probe-packaged-boot-assets`、`seal-client-baseline.mjs`、`materialize-dsh-client.mjs`、`gen-client-overlays.mjs`、`sync-dsh-client.ps1` 等入口；核验/补齐：M/A/D 文件与受影响包识别、`.build/dsh-client-change-report.json` 输出、overlay/lib-stamp 对齐 fail-closed、staged `lib-manifest.json` 仅含 `packages`、`app/`/asar/tgz 禁入开发资料门禁、Host 前端版本/commit 比对入口与测试 fixture。若某项需要改产品运行时源码，停下上报边界，不在阶段 0 硬改。
5. **门禁与记录**：运行受影响校验/单测/静态探针及基线核对并保存原始输出；新建 `docs/方案/22-Workbench模块全量重写记录.md` 写「契约落地小包」首节（改了什么、命令与原始输出路径、通过/未通过证据、遗留项、未改 Workbench 产品源码声明）；同步更新 20 号方案 §4 检测登记册状态、21 号契约 §5.5 勾选、相关索引/台账。**完成后停下上报，等用户放行波 0。**

## 5. 波 0–波 5（仅用户明确放行波 0 后执行）

- **使用子智能体提高效率**：波 0 对账（五份旧真源可并行只读审计）、M5 归属审计、探针盘点、外部最新代码调研、性能基线测量、构建/门禁验证等可并行分派；主智能体负责汇总、落盘、逐项复核与最终闸门亲跑。
- **不绕路、不兜底**：遇到阻塞、上游无公开口子、门禁冲突、契约不明时，停下输出证据与可选方案，等待用户决定；不私改约束、不静默跳过失败、不删断言换绿。
- 按 20 号方案 §6 执行波 0 → 波 1 → 波 2 → 波 3 → 波 4 → 波 5；每波必须过出口门禁后才进入下一波：
  - 波 0：基线冻结与对账（旧真源逐条对账表、M5 归属审计、DSH client 同步 `0.3.0-rc.4` 全绿、性能/体积/资源基线、18 探针×2、自动改动检测器/不打包门禁落盘与基线核对；契约落地小包已完成项复核）；
  - 波 1：`vs/dsh/` 产品层 + 启动装配清单/独立 surface 框架（按 21 号 v1.0 槽位/同槽/三态/非法清单/懒启动规则）、主题/快捷键/焦点单主、彻底剥离 stock AI 栈；边界门禁生效；
  - 波 2：真宿主布局根 + 默认布局预设立地 + Settings/浮层宿主适配 + CDP 审计；
  - 波 3：DSH 表面独立插件化/按清单挂载、移除旧整壳/重复界面、按 M5 审计做跨模块搬迁；
  - 波 4：编辑器 AI 收敛（WB-Q6/Q24：现有 inline completions 大改特改、能去薄管线层就去；按 Q7 删除旧命令/UI、不保留旧别名；新增统一「加入当前 DSH 会话」命令并登记 id；`dsh.fixWithSession` 保留 id 仅去独立浮窗若仍保留单次修复语义）、已知缺陷根治、overlay 减面与加载/包体优化；
  - 波 5：全量门禁、打包与隔离真 Host smoke、文档收口、用户手动真机 UI 验收清单。
- 每波收口必须把结果写入 `docs/方案/22-Workbench模块全量重写记录.md`（原断言语义→新断言/替代探针、证据路径、门禁原始输出、**性能/体积/资源改动前后实测对比**、残余风险）；同步更新 20 号方案检测登记册状态、21 号契约变更（若有）、决策台账、相关索引/`LAYERS.md`/分叉登记。
- 行为变化单独对照 21 号 §4《行为变化评审表》：不得把内部重写描述成用户可见功能变化而不说明；每波必须补齐并检查行为变化行，未登记的变化视为回归。
- 性能/体积/资源持续优化：每波必须按 21 号契约 §5.4 记录同方法改动前后数据并做单变量优化，不能只满足不超容差；无改善写原因与下一杠杆。

## 6. 统一门禁（每波出口）

- `workbench tsc`：0 error；
- 18 个 Workbench 探针 ×2 全绿（改动/替换先记录）；新探针同步 `gen-ledgers --check` / `probe-groups --check`；
- 受影响 VS Code 单元测试全绿；
- `dsh:quality` 全绿（含 Host 离线探针与 Workbench 探针；Host 侧契约不得破坏）；
- `probe-workbench-boundary` 与新增契约规则通过；
- 打包 / 隔离真 Host smoke：staged app 能启动、连接并打开核心表面；
- CDP：`pnpm run dsh:audit-adaptive -- --port 9229`、`dsh:audit-settings -- --port 9229`、`dsh:perf-resize -- --port 9229`（对应波次/收口执行，保存原始输出）；
- overlay/借用门禁：改动检测、overlay 校验、lib 新鲜度、打包禁止文件、Host 版本门禁全绿；
- 阻断项：证据 + 影响 + 可选方案上报用户，不自行放宽。

## 7. 最终报告必须包含

- 契约落地小包执行结果（若尚未放行波 0，只报这一节并停下）；
- 波次完成表与每波门禁原始输出路径（不得只写“通过”）；
- 改动文件清单与模块归属（Workbench 内 vs `dsh/client` overlay 分别列出）；
- 旧真源逐条对账结果（已关闭 / 进入重写清单 / 被取代）与 33 个 `IDE-DEF-*`、G 表、WI/DSH 条目的落地情况；
- 检测登记册更新（探针、性能/体积基线、改动识别/借用门禁）；
- 行为变化评审表执行情况（含 #3/#4 删除无别名、#6 `fixWithSession`、#7 `openManifest`、#11 清单/三态）；
- 旧探针替换/改写记录（若有）；
- 需用户手动真机 UI 验收的清单与未验证项，诚实标注；
- 未 git commit 声明（除非用户要求提交）。