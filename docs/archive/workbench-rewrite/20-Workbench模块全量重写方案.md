# 20 · Workbench 模块全量重写方案（WB-Q1–WB-Q31）

> **【已归档 · 2026-12-20】** Workbench 模块全量重写阶段 0 + 波 0–波 5 已完成，本文只读追溯、不作现行约束。现行入口见 [`../../README.md`](../../README.md)；长期有效契约见 [`../../architecture/04-Workbench契约基线.md`](../../architecture/04-Workbench契约基线.md)；在办方案见 [`../../方案/23-整体优化方案.md`](../../方案/23-整体优化方案.md)。文内相对链接按原位置保留，可能指向已迁移文档。

> 状态：**方案已定稿（2026-12-20）；WB-Q1–WB-Q31 已确认；[`21-Workbench契约基线.md`](./21-Workbench契约基线.md) 已确认 v1.0；阶段 0、波 0–波 5 全部完成、自动化门禁全绿（记录见 22）；波 3/4 已提交 `e3947393`；真机手动验收 open。**
> 决策真源：[`../笔记/重写决策台账.md`](../笔记/重写决策台账.md)「Workbench 模块全量重写决策（WB-Q1–WB-Q31）」；本文把已定方向收口为施工与验收口径。
> 旧真源归档：[`../archive/workbench-pre-rewrite/`](../archive/workbench-pre-rewrite/)（只读，逐条对账结果回填本文 §4.1）。
> 关联方案：[`21-Workbench契约基线.md`](./21-Workbench契约基线.md)（已确认 v1.0）、[`18-Host模块全量重写优化方案.md`](./18-Host模块全量重写优化方案.md)、[`19-Host模块全量重写记录.md`](./19-Host模块全量重写记录.md)（Host 模块已波 0–波 4 过闸；用户手动真机 UI 验收未做）。
> 外部对照基线（**2026-12-18 时点**）：VS Code `1.152.0`（`microsoft/vscode` main `a20760f3eac8efa4dfaa2604dc063f2244a7f7ac`，仅作机制参照；实际冻结基线为 `1.148.0`，见 WB-Q7）、deepseek-harness `0.3.0-rc.4`（`deepseek-ai/deepseek-harness` master `9e7a0955611d0ce6ad198b8b750cbb90ee1d120b`）、Cursor 最新 IDE `3.28` / Agents Window `3.31`（默认只对标 Cursor，不参考 Trae；2026-12-18 契约讨论按用户要求补充对照 WorkBuddy Code 5.0 界面布局机制，记录见 21 号契约 §6，不改变默认对标口径）。

---

## 1. 目标、范围与当前状态

**目标**：对 **Workbench 模块**做全量重写优化——`packages/workbench`（Code-OSS 壳 + DSH 自有产品面）与 `dsh/client` 分叉区。优先级（WB-Q8）：**架构合理 + 一体感 + 缺陷根治优先**；性能、体积、资源作为不退化硬指标，波 0 记录基线。

**范围**：
- `packages/workbench/src/vs/`：
  - 原地重写 DSH 自有产品面：`platform/dsh`、`services/dsh*`、`contrib/dsh`；
  - 新增 Workbench 模块内产品层 `src/vs/dsh/`（WB-Q2，仿 VS Code `vs/sessions`「加层不合并」）；不新增包/模块，不增第三模块；
  - 彻底剥离 VS Code 原生 Chat/AI 栈（WB-Q14，边界见 §3.5）；
  - stock 五层 `base / platform / editor / workbench / code` 机制不动（WB-Q1）。
- `dsh/client/`（82 包）：DSH Client 分叉区，归 Workbench 模块侧；当前 14 包 / 54 文件（44 patch + 6 fork + 4 delete；2026-12-20 删除 Preview Notice 后），机器真源 `dsh/ide-overlays/client-overlays.json`，人读表 [`../前端分叉登记.md`](../前端分叉登记.md)。
- 对应构建/探针/门禁/文档（Workbench 侧 18 个探针、`scripts/dsh-workbench-probes.mjs`、边界规则、打包与 CDP 审计）。

**明确不在范围**：
- 不把 DSH 表面替换成 Cursor Chat 像素/信息架构；不照搬 Cursor Chat chrome。
- 不把 Workbench 重写成新框架；不合并五层、不新增模块/微前端/模块联邦。
- 不改 Host 内核/契约（Host 侧见 18/19）；跨模块只走 C1/C2/C3 或已登记的 C4 既有门面，互不 import 内部代码。
- 不 `git commit`（除非用户明确要求）；不伪造用户手动真机 UI 验收。

**当前状态（2026-12-20）**：
- Host 模块 H1–H27 方案与波 0–波 4 执行已落盘（见 18/19），基线 commit `fe6422ac`（2026-12-20），用户手动真机 UI 验收未做。
- Workbench 讨论已定 WB-Q1–WB-Q16、WB-Q20–WB-Q31；**21 号契约基线已确认 v1.0**，波 3 前置收口口径已冻结（WB-Q30/WB-Q31）。
- 阶段 0、波 0–波 5 已完成并全绿；波 2 后分叉账本为 13 包 / 47 文件（41 patch + 6 fork）；2026-12-20 删除 Preview Notice 后为 14 包 / 54 文件（44 patch + 6 fork + 4 delete）。波 3 完成 surface 独立化、M5 30/40/50 搬迁、构建期路由对账、17 项门禁与 3 轮性能实测；波 4 完成编辑器 AI 表面收敛（统一 `dsh.addToSession`、选区单引用、退场 Inline Edit 浮窗/终端 Cmd+K、设置第二槽改「单次生成」）、DEF-24/25/27/30/31 等根治、typed 错误码、上传钩生命周期与 3 项单变量性能优化（bundle JS −6,251 B / CSS −1,258 B），18 项门禁与 3 轮连接态实测；波 5 完成 B1/B2/B3 共存探针复核、桥接依赖评估（保留 Host 组合根）、tgz 路径指纹清洗与重打、文档/提示词归档、最终门禁 ×2（记录见 22）；波 3/4 已提交 `e3947393`；真机手动验收 open。
- 现有路线基础（R-19）：被改包标为 `in-tree` 并随包；未改包标为 `host` 借用宿主；staged `app/` 只放 in-tree 包。自动改动检测、打包门禁、Host 版本门禁与加载优化已随波 0/1/2 落地并持续维护。

---

## 2. 已锁定决策（WB-Q1–WB-Q31）

| 编号 | 结论 | 要点 |
|---|---|---|
| WB-Q1 | A | 保留 Code-OSS Workbench 骨架，原地重写 DSH 自有产品面（`platform/dsh`、`services/dsh*`、`contrib/dsh`）、`dsh/client` 整合面、装配根及对应构建/探针；stock 五层机制不动；做 M5 跨模块归属复审。Q1-C/C1 探针路线关闭。 |
| WB-Q2 | A | 在 `packages/workbench/src/vs/` 新增 `dsh/` 产品层；只允许 `dsh → workbench` 单向依赖，**`workbench` 绝不反向 import `dsh`**；仍属 Workbench 模块，不新增包/模块。 |
| WB-Q3 | 现行路线：overlay 混合借用；注入路线放弃 | 保留带 overlay 的当前路线：**被改动的不借用宿主自带，未改动的借用宿主自带**。放弃“只用官方 Slot + 运行时注入 + 插件包不带 DSH 前端 asar”的路线；WB-Q17–WB-Q19 作废。 |
| WB-Q4 | 真宿主布局根 | DSH 表面重写为真正的宿主布局根：宽高/折叠来自实际 Part/ViewPane/EditorPane；用 container query / ResizeObserver / CSS 变量；不再伪造 `viewportWidth`，不再 portal 到隐藏宿主，所有 DSH 表面统一走该布局根。 |
| WB-Q5 / Q11 / Q12 | A | DSH 自带右侧栏等表面拆开，让用户可自由组装；做成**启动装配清单**：每个 DSH 表面包是独立插件，清单决定不装 / 装上但关闭 / 启用并挂到哪个插槽或区域，改清单重启生效、不重打包；修订《形态重构》§0.3 壳所有权规则：IDE 原生与 DSH 表面都是合法可选模块，不再互斥禁止；默认预设只开一套避免同屏重复。启动清单形态见 WB-Q22（A）。 |
| WB-Q6 | A | 编辑器 AI 表面跟 Cursor 3.28 收敛：保留 Tab 幽灵补全（单次 `ctx.llm` 薄管线）；退场独立 Inline Edit 浮窗与终端 Cmd+K 提示条；Cmd+K / 选区 / 诊断 / 终端内容统一「加入当前 DSH 会话」；Fix / 提交信息等单次生成仍可走 `ctx.llm` 薄管线但无独立浮窗；DEF-24 选区附加定为「一个带行号的引用」，不再文件 Chip + Quote 双胶囊。WB-Q24 修订实现方式（见下）。 |
| WB-Q7 | A | VS Code 继续冻结 `1.148.0`（`1.152` 只作机制参照）；DSH Client 分叉区先同步到 `0.3.0-rc.4`（上游 commit `9e7a0955...`），同步后构建/现有探针/overlay 校验先全绿再重写。 |
| WB-Q8 | A | 主目标：架构 + 一体感 + 缺陷根治优先；性能/体积/资源为不退化硬指标；波 0 记录启动耗时、开窗稳态进程/内存/句柄、包体/asar、空闲成本，后续持平或更好。 |
| WB-Q9 | A | 波 0 从 git 恢复被删旧真源逐条对账（已修关掉，未修进重写清单），收口进本方案/记录；建立 Workbench 专属波次门禁（见 §4.3）。旧真源已归档到 `docs/archive/workbench-pre-rewrite/`。 |
| WB-Q10 | C1 关闭 | 探针路线 C1 关闭。 |
| WB-Q13 | A | 布局分层单主：整窗外壳（窗口 chrome、Part 划分、拖拽、最大化、面板还原与持久化）归 Workbench；DSH `ui-layout` AppFrame 以「嵌入式宿主盒」模式运行在 Workbench 分配的容器内，盒子内部列/栏由 DSH 自己管，盒子外不归 DSH。否决 B（Workbench 拆散 DSH 各列）与 C（DSH AppFrame 当整窗外壳）。 |
| WB-Q14 | A | 彻底剥离 VS Code 原生 Chat/AI 栈（Chat / Chat Sessions / Inline Chat / Agent Host Connections / Chat Entitlement 及贡献点）；受影响外部契约写《行为变化评审表》。否决留死代码或保留第二套 AI 界面。边界见 §3.5 + WB-Q24。 |
| WB-Q15 | A | 主题以 Workbench `IThemeService` 为唯一真源，DSH theme presenter 订阅生成 tokens；快捷键以 Workbench `IKeybindingService` 为唯一全局派发，DSH 输入框内局部 scope 优先，DSH 快捷键映射注册成 Workbench 命令；焦点由 Workbench part 追踪 + DSH focus delegate。 |
| WB-Q16 | A | 波 0 做跨模块归属审计（只出清单与接口建议，不大搬家），按 M5 落位三问裁决 `packages/host/catalog/src`（7 个 TS 文件）与 workbench DSH 层的归属；跨模块只走 C1/C2/C3；需搬到后续波次执行。 |
| WB-Q17–Q19 | 作废 | 原注入路线约束（只走 Host HTTP 广告资源不读 app.asar / 无公开缝停下上报 / 产品包不带 DSH 前端只留类型基线）随注入路线放弃而失效；其中版本兼容约束由 WB-Q21 承接。 |
| WB-Q20 | A | 改动识别机制**不进入打包**：开发/构建期用上游基线哈希对比 live 源码，输出到 `.build/`（gitignore）；构建/stage 以检测结果为准并 fail-closed；进包的只有改过包的 `lib/**` 与 stage 现场生成的极简 `lib-manifest.json`（仅本地包名，运行时选路）；打包门禁禁止 baseline / overlay registry / change report / `lib-stamp` 等开发资料进入 `app/` 和 tgz。细节见 §5。 |
| WB-Q21 | A | 借用宿主前端的版本门禁：启动时比对 Host DSH 前端版本/commit 与 `dsh/client/SOURCE.md` 基线，不一致 fail-closed 报错，不静默混用不同版本包。 |
| WB-Q22 | A（已确认 v1.0） | 启动装配清单与 surface 形态：每个表面独立目录 `src/vs/dsh/surfaces/<id>/` + `surface.json` + 独立入口（内部逻辑插件，不新增 npm 包）；内置默认清单 + `<用户数据目录>/dsh-ide/surfaces.json` 用户覆盖（JSONC，重启生效）；三态（不装 / 装上但关闭 / 启用）+ 无 `openOnStartup`，`editorTab` 一律按需打开；slot 枚举 v1 仅 `auxiliaryBar`/`editorTab`，`auxiliaryBar` 最多一个 enabled surface、`editorTab` 可多 surface 共槽；非法清单启动表现为 IDE 正常打开但所有 DSH surface 不装配并阻塞报错（B）；零启用 surface 不启动 DSH 前端 runtime。细节见 21 号契约基线 v1.0 §3/§6。 |
| WB-Q23 | A（已确认 v1.0） | 默认产品布局预设：左 Activity Bar + Explorer、中 Editor、下 Terminal 默认收起、右侧全高 Auxiliary Bar（slot `auxiliaryBar`）放 DSH 宿主盒（Conversation 常驻、会话列表内部按需展开）；Settings 按需作为编辑器页（`editorTab`）打开、不默认自动弹出；rightbar / plugin-manager 默认 installed + disabled（启用时默认 `editorTab`）；默认只开一套 AI 会话界面。细节见 21 号契约基线 §3.5。 |
| WB-Q24 | A + 大改特改现有实现 | 保留编辑器 inline completions 通用承载机制（显示/接受/取消幽灵文字的渲染与交互），但**不推倒重写**，而是对现有机制**大改特改**；若不需要额外薄管线层则直接去掉，让现有机制直接承载 DSH Tab 调用；同时按 WB-Q14 去掉 VS Code 自带 AI provider / Chat / Inline Chat / Agent Host / Copilot 入口。 |
| WB-Q25 | A（已确认）+ 持续极致优化 | 性能/体积/资源门禁：波 0 实测 3 次中位数基线（冷启动到窗口 ready/DSH 表面可用、稳态进程/内存/句柄、空闲成本、staged app/asar/in-tree 包字节/内置扩展）；确定性指标严格不增，噪声指标按波 0 实测噪声校准容差；仅显式 `--record` 刷新基线并留原因/机器指纹。**同时：性能/体积/资源极致优化是本插件长期持续事项，不是只做不退化门禁；每波都要找实测热点、做单变量优化并记录前后对比，未改善也要写原因和下一杠杆，在架构约束内持续推进。** |
| WB-Q26 | 逐波放行 + 检测全登记 | **当前状态（2026-12-20）**：阶段 0、波 0、波 1、波 2 已完成并全绿；波 3 前置收口已执行、自动化门禁全绿；停上等用户手动验收与明确放行波 3，不自动进入产品搬迁。所有检测事项继续记录保管（本方案 §4 登记册 + 21 号契约 + 台账 + 归档旧真源），不得丢失或凭记忆重来。 |
| WB-Q27 | 文档彻底整理（已完成） | 新方案/开工提示词/后续记录落点固定；旧五份真源恢复到 `docs/archive/workbench-pre-rewrite/` 只读留档；更新索引、台账、分叉登记、`AGENTS.md` 及包文档失效引用；新文档作为唯一真源。见 §7。 |
| WB-Q28 | A（已确认） | 第一版拆 4 个顶层 surface：`conversation`（会话主界面，含 DSH 盒内会话列表/输入/消息流/模型选择）、`settings`（DSH 设置编辑器页）、`rightbar`（DSH 右侧工具面板 dock）、`plugin-manager`（DSH 插件管理面板）；workspace picker、附件、审批卡片、模型选择等留在所属 surface 内部，不单独拆；后续可按 `surface.json` 增加表面。细节见 21 号契约基线 §3.1。 |
| WB-Q29 | A（已确认 v1.0） | 契约工作包 4 项：跨模块契约（Host↔Workbench 接口面/类型/禁止项 + M5 审计输入）、表面装配契约（surface.json/槽位枚举/生命周期/错误隔离/状态保存）、行为变化评审表（WB-Q14/Q6/Q24 影响的命令/设置/快捷键/贡献点）、机械门禁契约（`vs/dsh` 依赖方向、overlay/改动检测/打包禁入、Host 版本门禁、18 探针替换登记规则）；交付正式契约文档 21 号 v1.0（已确认）+ 类型/探针门禁；先执行契约落地小包，全绿后由用户放行波 0。 |
| WB-Q30 | C4 分阶段正式归类（已确认） | `__DSH_IDE__` 单列为 C4 Host → Workbench 桥接门面/桥接 DTO，不混入 C1/C2/C3。波 3 前置阶段只归类、冻结现状、清点提供/消费方与字段方法；类型签名、错误态、生命周期、调用权限留波 4 补全；移除评估留波 5。波 3 禁止扩 C4 字段/方法/事件；缺口先上报，可用 Workbench 适配层隔离。 |
| WB-Q31 | 波 3 前置收口顺序与边界（已确认） | 基线清单 → 门禁复核 → 连接态性能基线 → 5 项回归探针 → 旧布局恢复核验 → C4 现状登记；全绿停上等放行。M5 `30/40/50` 按职责拆搬；路由常量构建期单一真源；波 3 不动旧 `send*`/Inline Edit/终端 Cmd+K；stock Chat 残留只登记清单；四个顶层 surface 独立拆分。 |

---

## 3. 目标形态与职责边界

### 3.1 Workbench 模块分层（WB-Q2）

```text
packages/workbench/src/vs/
├─ base / platform / editor / workbench / code   # stock 五层机制不动（WB-Q1）
├─ platform/dsh/                                 # L0 控制面：Link / Origin / boot / main IPC
├─ services/dsh*/                                # 连接 / 壳 / Surface / Account / Editor AI
├─ contrib/dsh/                                  # 命令 / 能力 / 宿主 / 布局贡献（待重写）
└─ dsh/                                          # 新增产品层（WB-Q2）
   ├─ assembly/                                  # 启动装配根 + 清单加载（WB-Q5/Q11/Q12/WB-Q22）
   ├─ surfaces/                                  # 各 DSH 表面独立模块（WB-Q22/WB-Q28：conversation/settings/rightbar/plugin-manager）
   ├─ layout/                                    # 真宿主布局根（WB-Q4/Q13/Q23）
   ├─ theme/ keybindings/ focus/                 # Workbench 唯一权威适配（WB-Q15）
   └─ ...                                        # 其他 Workbench 侧 DSH 产品适配
```

依赖纪律（机械门禁，波 0 补规则）：
- 允许 `vs/dsh/** → vs/workbench/**`、`vs/dsh/** → vs/platform/**`、`vs/dsh/** → vs/base/**`、`vs/dsh/** → vs/editor/**`（以及 `vs/code` 装配根）。
- **禁止** stock `workbench` 层反向 import `vs/dsh/**`；Workbench 侧通过服务接口/注册表暴露挂载点，由装配根接线。
- 不跨模块 import Host 内部代码；跨模块只走 C1/C2/C3。

### 3.2 布局分层（WB-Q4 + WB-Q13）

- 整窗外壳唯一归 Workbench：窗口 chrome、Part 划分（Activity Bar / Side Bar / Editor / Panel / Auxiliary Bar）、拖拽、最大化、面板还原与持久化。
- DSH `ui-layout` AppFrame 以**嵌入式宿主盒**运行在 Workbench 分配的容器内，盒子内部列/栏由 DSH 自己管；盒子外的布局不归 DSH。
- DSH 表面不再伪造 `viewportWidth`、不再 portal 到隐藏宿主；尺寸/折叠来自实际 Part/ViewPane/EditorPane（container query / ResizeObserver / CSS 变量）。
- 默认布局预设按 WB-Q23（已确认 A）：左 Activity Bar + Explorer、中 Editor、下 Terminal 默认收起、右侧全高 Auxiliary Bar 放 DSH 宿主盒；Settings 按需作为编辑器页打开；DSH 自带右侧栏默认不单独开启；默认只开一套。

### 3.3 表面装配与壳所有权（WB-Q5/Q11/Q12/Q22/Q28）

- 每个 DSH 表面包是独立逻辑插件（具体形态按 WB-Q22 A：独立目录 + `surface.json` + 独立入口，不新增 npm 包），清单决定不装 / 装上但关闭 / 启用并挂到哪个插槽或区域；改清单重启生效、不重打包；第一版 4 个 surface 见 WB-Q28 与 21 号契约基线 §3。
- 槽位与同槽规则（21 号 v1.0）：slot v1 仅 `auxiliaryBar` / `editorTab`；`auxiliaryBar` 最多一个 enabled surface（冲突 fail-closed），`editorTab` 可多 surface 共槽；不新增 `openOnStartup`，`editorTab` 一律按需打开；非法清单时 IDE 正常打开但所有 DSH surface 不装配并阻塞报错；零启用 surface 不启动 DSH 前端 runtime。
- IDE 原生表面与 DSH 表面都是合法可选模块，不再互斥禁止；默认预设只开一套，避免同屏重复（默认布局按 WB-Q23 A，映射见 21 号契约基线 §3.5）。
- 修订旧《形态重构》§0.3 壳所有权规则；归档旧文照旧保存，施工时逐条写对账结论。

### 3.4 主题 / 快捷键 / 焦点（WB-Q15）

- 主题：Workbench `IThemeService` 唯一真源；DSH theme presenter 订阅生成 tokens；`__DSH_IDE_THEME__` 根只作主题写入/浮层根通道。
- 快捷键：Workbench `IKeybindingService` 唯一全局派发；DSH 输入框内局部 scope 优先；DSH 快捷键映射注册为 Workbench 命令。
- 焦点：Workbench part 追踪 + DSH focus delegate。

### 3.5 编辑器 AI 与 stock AI 剥离（WB-Q6 + WB-Q14 + WB-Q24）

- **保留**：编辑器 inline completions 通用承载机制（幽灵文字的显示、接受、取消、撤销/重做语义）；**大改特改现有实现，不推倒重写**；若不需要额外薄管线层，直接去掉该薄管线层，让现有机制直接接 DSH 调用。
- **删掉**：VS Code 自带 Chat / Chat Sessions / Inline Chat / Agent Host Connections / Chat Entitlement / 自带 AI provider / Copilot 扩展与全部入口、命令、菜单、设置和内置扩展；不留死代码，不留第二套 AI 界面。
- **产品行为**：
  - 保留 Tab 幽灵补全（单次 `ctx.llm` 调用）；
  - 退场独立 Inline Edit 浮窗与终端 Cmd+K 提示条：删除旧命令/菜单/按钮/组件（`dsh.inlineEdit`、`dsh.terminalGenerate`），默认不保留旧别名；新增统一「加入当前 DSH 会话」命令（id 波 4 定稿）；`dsh.fixWithSession` 保留 id（若仍保留单次修复语义）仅去掉独立浮窗；所有删除/替代进 21 号 §4 评审表；
  - Cmd+K / 选区 / 诊断 / 终端内容统一为「加入当前 DSH 会话」；
  - Fix / 提交信息等单次生成走 `ctx.llm`，无独立浮窗；
  - DEF-24 选区附加 = 「一个带行号的引用」，不再文件 Chip + Quote 双胶囊；
  - 受影响外部契约形成《行为变化评审表》（21 号 §4 已列 v1.0 已知行，波 0 机器清单补齐）。

### 3.6 布局根之外的测试/构建（波 0 已展开）

- DSH Client 同步到 `0.3.0-rc.4` 后先全绿（构建、现有探针、overlay 校验）；同步方式使用既有 `scripts/sync-dsh-client.ps1` + 基线/overlay 流程并保留差异报告。
- Workbench 构建/测试入口以仓内 `package.json` scripts 为准，施工波 0 记录实际命令与结果。**波 0 实测（2026-12-18）**：同步走 `fetch-dsh-upstream` + `materialize-dsh-client`（overlay 重放，非 `sync-dsh-client.ps1` 覆盖式拷贝，以保留 48 个分叉）；命令矩阵与结果见 22 号 §1.4.6（`dsh:quality` exit 0 = 109 offline + 18 workbench；`typecheck-client` 0 error；`build-dsh-client` exit 0 14 包；`dsh:build-plugin` exit 0 tgz 38,380,678 B；18 探针×2 全过；delta/freshness/borrow/overlay/ledger 全 exit 0）。

---

## 4. 检测与核对登记册（WB-Q26：全部记录保管）

> 本节是 Workbench 施工的“不许丢项”清单。开工前所有检测项都要落盘/可复跑；施工中每波更新状态与证据路径。

### 4.1 旧真源归档与逐条对账登记

归档目录：[`../archive/workbench-pre-rewrite/`](../archive/workbench-pre-rewrite/)（导出自 `629d32b6^`，只读；统一归档头说明替代关系）。

| 旧真源 | 规模/标识（归档时点） | 对账要求 | 当前状态 |
|---|---|---|---|
| 形态重构-Cursor对齐 | M0–M6、G1–G17 映射、§0.3 壳所有权、§5 禁止项 | 逐条标注「已关闭 / 保留进清单 / 被 WB 决策取代」；WB-Q5/Q11/Q12 已修订壳所有权 | **对账完成（波 0）**：M0–M6 7（关 1/留 5/取代 1）；G1–G17 17（关 4/留 11/取代 2）；§0.3 12（关 3/留 6/取代 3）；§5 11（关 2/留 7/取代 2）。逐条：`.build/wave0/reconcile/reconciliation.md` §1；冲突以 WB-Q5/Q11/Q12/Q14 等现行决策为准 |
| 缺陷根因清单 | 33 项 `IDE-DEF-*`（编号 `IDE-DEF-01`–`34`，缺 28） | 每条缺陷归波、给可重复断言/探针；已修关掉的记录证据，不再重做 | **对账完成（波 0）**：关 9 / 保留 13（含代码已落余用户手动真机）/ 开放 7 / 被 WB 决策取代 4；每条归波 + 探针名：`.build/wave0/reconcile/reconciliation.md` §2（未核验项在该文 §7 列明） |
| known-issues | 51 个 `WI-*`、17 个 `DSH-*` 标识 | 逐条对照现状与最新决策；保留唯一状态口径，不重复造第二本 issue 账 | **对账完成（波 0）**：WI 51（关 42/开 3/被取代 5/归档 1）；DSH 17（关 13/开 2/部分 1/被取代 1）；逐条：`.build/wave0/reconcile/reconciliation.md` §3；归档仍是唯一历史 ledger |
| 编辑器耦合 | §3 显式附加、§4 编辑器 AI、§7 已落地、§8 only G table | 对照 WB-Q6/Q24 标出保留/退场/改造项；G 表归入波次验收 | **对账完成（波 0）**：显式附加 7（留 5/改 2/退 0）；编辑器 AI 8（留 3/改 2/退 3）；已落地 5（关 4/改 1）；G 表 17 同形态 G 映射；逐条：`.build/wave0/reconcile/reconciliation.md` §4 |
| 给DSH补充能力 | §2–§3 HOST-TOOL / IDE-CAP / DROP | 能力通道裁决继续生效性复核；与 Host 模块 18/19 的现行实现对齐 | **对账完成（波 0）**：HOST-TOOL 14（留 8/改 4/退 2）；IDE-CAP 17（留 10/待建或未核验 6/冲突 1）；DROP 11（留 10/冲突 1）；与现行 Host `agent-tools.ts`（仅 `scm_status`）等核对，逐条：`.build/wave0/reconcile/reconciliation.md` §5–§6 |

### 4.2 现有 Workbench 探针登记（18 个，波 0 基线 `×2` 全绿）

位置：`packages/workbench/test/dsh-probes/`；运行入口 `scripts/dsh-workbench-probes.mjs`（已接入 `dsh:quality` / `probe-groups` / `gen-ledgers`）。基线数据：`w4-immutable-contract.baseline.json`。

1. `probe-accounts-gesture.test.mjs`
2. `probe-attach-depth.test.mjs`
3. `probe-attach-p1-gaps.test.mjs`
4. `probe-bus-workbench.test.mjs`
5. `probe-chat-pane-height.test.mjs`
6. `probe-compose-surface.test.mjs`
7. `probe-dsh-shell-contract.test.mjs`
8. `probe-dsh-shell-regression.test.mjs`
9. `probe-dsh-window-restore.test.mjs`
10. `probe-extension-resource-loader.test.mjs`
11. `probe-g16-workspace-push.test.mjs`
12. `probe-g6-tab-multiline.test.mjs`
13. `probe-g8-workspace-menus.test.mjs`
14. `probe-idle-cost.test.mjs`
15. `probe-packaged-boot-assets.test.mjs`
16. `probe-persisted-view-ids.test.mjs`
17. `probe-q52-trim.test.mjs`
18. `probe-w4-immutable-contract.test.mjs`

管理规则：每波开跑前登记基线（两次全绿）；因架构变更需改写/替换探针时，先在 22 号记录里写「原断言语义 → 新断言/替代探针」，不得静默删除；18 个探针与相应 VS Code 单测共同进波次门禁。

**波 1 新增探针（不替换上述 18 个；2026-12-19）**：
- `packages/workbench/test/dsh-probes/probe-dsh-shell-assets.test.mjs`（dshNativeShell 资产选路接线：完全 clean 的 combo 整批单次加载；含 in-tree 包的 combo 按条拆分且本地候选失败 degrade `DSH_IDE_CLIENT_ASSET_MISSING` 不回退 Host；Host release 与 in-tree baseline 门 fail-closed）。
- `packages/workbench/test/dsh-probes/probe-workbench-authority.test.mjs`（WB-Q15：主题 = Workbench `IWorkbenchThemeService` + `__DSH_IDE_THEME__` 桥；快捷键 = Workbench 注册表 + Host ShortcutsService dispatch fence；焦点 = ViewPane/EditorPane part 追踪 + `__DSH_IDE__.focus()` DSH focus delegate）。
- `scripts/probe-workbench-surface-assembly.test.mjs`（surfaceCatalog 与 `scripts/workbench-surfaces/validate.mjs` 一致；四 surface 三态、auxiliaryBar 单槽冲突列出 id、editorTab 多槽、非法清单 fail-closed、最小覆盖模板）。

运行结果（2026-12-19 波 1 中段）：`dsh-workbench-probes.mjs` 19 个探针 passed（18 原有 + probe-dsh-shell-assets + probe-workbench-authority）；`dsh:quality` exit 0，新增 `shell-assets` / `workbench-authority` 步骤及 `probe-workbench-surface-assembly` 在脚本探针组内。

**波 2 新增探针（不替换上述 18 个；2026-12-20）**：
- `packages/workbench/test/dsh-probes/probe-dsh-layout-root.test.mjs`（7 组：AppFrame 恢复上游 grid + 真实 ResizeObserver → setViewportWidth + rightbar-only portal；DshSurfaceService 单宿主/零盒停车/宿主子树 block 发布/无 1024×768/无 main/sidebar 画布/DEF-26 push 先于 Ready + startBoot 单飞 + ensureOfflineChrome 不叠树 + vscode-file 本地资产不转发 Host；薄 AuxBar ViewPane 无 split/sash/加宽且转发 sidebar.left.toggle；DEF-18 撤回强制零宽；主题 mirrorRoots；WB-Q23 默认 AuxBar 可见/Terminal 折叠/DEF-29；rightbar 编辑器页签往返与 dispose 折叠）。
- 改写断言（原语义 → 新断言，均保留探针文件）：`probe-dsh-shell-contract` / `probe-dsh-shell-regression`（`__DSH_IDE_BLOCKS__` 六槽 portal + park host → `__DSH_IDE_CANVAS__` rightbar-only portal + 真盒测量）；`probe-launch-hygiene`（side-by-side 宽度算法 → 360/120 常量）；`probe-gate3-artifacts`（已删设置键 → `dsh.toggleSidebar`）；`probe-workbench-packaging-gates`（≥13 包，含 ui-layout、不含 ui-sidebar）。
- 运行结果（2026-12-20 波 2）：`dsh-workbench-probes.mjs` 21 个探针 passed（18 原有 + 波 1 两个 + probe-dsh-layout-root）；`dsh:quality` exit 0，109 offline + 21 workbench + boundary/surface 等步骤全绿；运行时审计见 22 号 §2。


**阶段 0 新增契约探针（不替换上述 18 个；`scripts/` 下，由 `dsh:quality` 直接运行，`probe-groups` 自动分组，`gen-ledgers` 第 10 类 `workbench-boundary` 登记）**：
- `scripts/probe-workbench-boundary.test.mjs`（vs/dsh 依赖方向静态扫描 + 11 self-test）
- `scripts/probe-workbench-surface-manifest.test.mjs`（surface/surfaces 清单校验 21 cases）
- `scripts/probe-workbench-packaging-gates.test.mjs`（staged manifest / build-plugin 门禁 / asar 扫描 6 cases）
- `scripts/probe-dsh-host-release.test.mjs`（`checkDshHostRelease` 11 cases；另有同覆盖 mocha 单测 `packages/workbench/src/vs/workbench/services/dshShell/test/common/dshHostRelease.test.ts`）

### 4.3 Workbench 波次门禁与验收项（WB-Q9）

- `workbench tsc`：0 error。
- Workbench 探针：18 个 ×2 全绿；新增探针同步 `gen-ledgers --check` / `probe-groups --check`。
- 相关 VS Code 单元测试（受影响范围）全绿。
- 打包 / 隔离真 Host smoke：staged app 可启动、连接、打开核心表面；`probe-packaged-boot-assets` 等保持绿。
- CDP 审计：`dsh:audit-adaptive`、`dsh:audit-settings`、`dsh:perf-resize`（需要 IDE 带 `--remote-debugging-port=9229`）。
- 新增边界规则：`vs/dsh` 依赖方向（只允许 dsh → workbench/platform/base/editor，反向禁止）；`dsh` 表面不得反向渗入 Host 平面；overlay 改动登记与基线一致。
- 全量回归：`dsh:quality`（含 Host 离线探针与 18 个 Workbench 探针）保持全绿；Host 侧契约探针不因 Workbench 改动破坏。
- 用户手动真机 UI 验收（质量纲领口径 §3.2）：不得伪造；AI/自动化只交证据与待验清单。
- 未 git commit（除非用户明确要求）。

### 4.4 性能 / 体积 / 资源基线与指标（WB-Q8 / WB-Q25 已确认 + 持续极致优化）

波 0 实测并保管下列数据（具体测量脚本/机器指纹记录在 22 号记录；不在本文件写死未实测阈值）：
1. 启动耗时：冷启动到窗口 ready；冷启动到 DSH 表面可用。
2. 稳态资源：打开一个文件夹并打开会话后——进程数、内存、句柄数；空闲 CPU / 内存。
3. 包体：staged app 总体积、asar 体积、`dsh/client` in-tree 包数量与总字节、内置扩展体积。
4. 门禁形态（WB-Q25 A，已确认）：三次中位数相对基线、按实测噪声校准的容差；稳态进程数不增加、内存不超基线+校准容差；staged app 体积与 in-tree 包数只减不增；仅显式 `--record` 刷新基线并在记录中说明原因、机器指纹和原始输出。
5. **持续极致优化（用户追加，长期制度）**：性能/体积/资源极致优化是本插件的持续事项，不只是“不退化门禁”。每波必须：(a) 用同一套可重复测量记录改动前/后数据；(b) 找出实测热点并做单变量优化（启动路径、服务实例化、renderer/main 内存、句柄、空闲 CPU、包体/asar、in-tree 包字节）；(c) 指标改善要落到记录，受架构/正确性约束无法改善时写明原因与下一杠杆；(d) 不得为了指标静默放宽门禁或写死未实测常量。

### 4.5 改动识别 / 混合借用检测（WB-Q20 / WB-Q21 与 §5 绑定）

必须纳入仓库/门禁的检测项：
- `dsh/client/client-baseline.json`：上游 `src` 文件 sha256 基线 + `SOURCE.md` 固定 commit（只开发期使用，不进 app/tgz）。
- 开发/构建期检测器：逐文件对比 live `dsh/client/**/src` 与基线，报告 M / A / D 文件与受影响包；报告写 `.build/dsh-client-change-report.json`（不进包）。**阶段 0 已落地**：`scripts/dsh-client-delta.mjs`（M/A/D + 受影响包，`--check` 对齐 overlay 副本/注册表；旧 `.build/dsh-client-changes.json` 已统一改名并删除残留）。
- 对齐门禁：改动包必须 `in-tree`；`client-overlays.json`、overlay 副本、`lib-stamp.json` 与检测结果不一致即失败。**波 2 后核验**：`dsh-client-delta --check`、`probe-client-lib-freshness`、`audit-borrow` 均 exit 0（13 in-tree / 39 host）。
- stage 门禁：`app/dsh/client` 只含 in-tree 包；host 包禁入；staged 极简 `lib-manifest.json` 由 stage 现场生成（仅 `schema`/`packages`/`baseline{dshTag,dshCommit,dshVersion}`，`stagedAt`/`stagedMethod` 不写入）。**阶段 0 已落地**：`scripts/dsh-stage-client-runtime.mjs` + `scripts/dsh-staged-manifest.mjs` 写前校验 fail-closed；`scripts/probe-workbench-packaging-gates.test.mjs` 用临时 appDir 实跑验证（fixture 6 cases 全过）。
- 打包门禁：`app/`、asar、tgz 内禁止出现 baseline / overlay registry / change report / `lib-stamp.json` / `SOURCE.md` 等开发资料。**阶段 0 已落地**：`packages/host/scripts/build-plugin.mjs` 调 `scripts/dsh-scan-packaged-artifacts.mjs`（磁盘 + 全部 `*.asar`，仓内 `asar` 3.0.3 无新依赖）+ tgz 禁入清单扩展；fixture 验证通过。
- Host 前端版本门禁（WB-Q21，2026-12-18 D1 裁决）：源码 commit 与发布构建标识分两命名空间——Host `release.commit` 与 baseline `dshCommit` 都是源码 commit 时按 ≥7 位前缀/全等匹配；否则 Host `release.commit` 命中 `acceptedReleaseBuildIds` 白名单**且** `release.version` 与 `dshVersion` 完全一致才放行；未知标识/版本不一致/空清单/非法格式/重复项 fail-closed。白名单来源：开发期 `dsh/client/RELEASE-PROVENANCE.json`（构建 ID、version、通道、tarball/安装包 sha512/sha1、与 tag 源码 sha256 比对、核验日期），由 stage 写入 staged `lib-manifest.json` 的 `baseline`，运行时不硬编码；保留既有「Host 未发布 commit 时按版本 fallback」。白名单只承担官方发布构建被误判为版本不匹配的兼容判断，不证明字节未篡改、不新增签名校验。**阶段 0 fixture**：`dshHostRelease` 单测与探针（D1 后扩展）。
- 既有相关探针/脚本继续复用：`verify-client-overlays`、`probe-client-lib-freshness`、`audit-borrow`、`probe-packaged-boot-assets`。
- 当前 R-19 现状基线（2026-12-20 删除 Preview Notice 后）：14 包 / 54 文件 in-tree（44 patch + 6 fork + 4 delete），38 包 host（`dsh/client/lib-manifest.json` sources 共 52 条）；后续每波重测并记录新数字。
- **阶段 0 新登记探针（已接入 `scripts/dsh-quality.mjs` / `probe-groups` / `gen-ledgers` 第 10 类 `workbench-boundary`）**：`scripts/probe-workbench-boundary.test.mjs`（静态 import 边界，11 self-test + 真实扫描 6513 文件 0 违规）、`scripts/probe-workbench-surface-manifest.test.mjs`（21 cases）、`scripts/probe-workbench-packaging-gates.test.mjs`（6 cases）、`scripts/probe-dsh-host-release.test.mjs`（11 cases）。证据见 22 号 §0.3，最终 `dsh:quality` exit 0（`.build/contract-landing/raw/dsh-quality-stage0-final.log`）。

### 4.6 跨模块归属审计（WB-Q16 / M5）

- 波 0 只读审计 `packages/host/catalog/src`（7 个 TS 文件）与 Workbench DSH 层的归属，按 M5 落位三问出清单与接口建议，不在波 0 搬家。
- 产出：逐文件归属建议表 + 跨模块接口建议（只走 C1/C2/C3 或已登记 C4 既有门面）；需搬迁项在后续波次执行并留记录。
- **波 0 审计结果（2026-12-18，只读）**：`.build/wave0/m5/ownership-audit.md`。`packages/host/catalog/src` 7 个 TS 文件：**留 Host 4**（`00-prelude.ts` 53 行、`10-i18n.ts` 80、`20-workspace-launch.ts` 194、`60-bridge-apply.ts` 438）；**后续波拆分搬迁 3**（`30-catalog-ui.ts` 534、`40-composer.ts` 503、`50-face-dnd.ts` 465 — 纯浏览器 UI/DOM/组件归 Workbench，依赖搬迁波 1/2 的 `vs/dsh/` 装配后执行，波 0 不搬家）；DROP 0；整文件留 Workbench 0。Workbench DSH 层（`platform/dsh` 24 TS/2669 行、`services/dsh*` 39 文件、`contrib/dsh` 58 文件）已在 Workbench 侧正确位置，后续按 WB-Q1/Q2 迁入 `vs/dsh/` 不改归属。双向 import 扫描：运行时越界 import **0**（仅两处注释提及）。接口建议只走 C1/C2/C3/C4 既有门面；后续波搬迁清单见审计文 §5。

### 4.7 已确认与作废项（防止误当未定）

- **已确认**：WB-Q22 装配清单 A、WB-Q23 默认布局 A、WB-Q25 性能门禁 A（+ 持续极致优化）、WB-Q28 第一版 4 个 surface A、WB-Q29 契约工作包 A，均已于 2026-12-18 回填 §2 与台账；[`21-Workbench契约基线.md`](./21-Workbench契约基线.md) 已确认 v1.0（含 Q1–Q8 最终口径与 §4 行为变化已知行）。
- **阶段 0、波 0、波 1、波 2 已完成（2026-12-20）**：契约落地小包、基线冻结与对账、`vs/dsh` 产品层与 stock AI 入口剥离、单宿主盒布局根与默认预设均已落地；波 2 最终 `pnpm run dsh:quality` exit 0，隔离真 Host CDP 审计全 clean。记录见 [`22-Workbench模块全量重写记录.md`](./22-Workbench模块全量重写记录.md) §0/§1/§2。
- **作废**：WB-Q17–WB-Q19（注入路线问题，已随路线放弃失效）。
- **前置依赖（WB-Q26/WB-Q31）**：波 3 前置收口清单已冻结（基线清单、门禁复核、连接态性能基线、5 项回归探针、旧布局恢复核验、C4 现状登记）；按 [`开工提示词-Workbench波3前置收口.md`](../archive/workbench-rewrite/开工提示词-Workbench波3前置收口.md) 执行，全绿并写 22 号记录后停下等用户明确放行波 3，前置阶段不进入波 3 产品搬迁。

---

## 5. 现行 overlay / 混合借用路线与优化清单

### 5.1 路线定义（WB-Q3 + WB-Q20 + WB-Q21）

- 保留当前 overlay 路线；**改动过的包不借宿主，未改动的包借宿主**。
- 最小替换单位是**包**：一个包内任一文件被改，整包使用本仓构建的 `lib`；完全未改的包运行时向 Host 请求。不能按文件混用同一包（Host 以包/组合 bundle 提供，模块注册按包整体）。
- 开发期识别机制不进包：基线哈希 + 检测脚本 + `.build` 报告；包内只留改过包的 `lib/**` 与 stage 生成的最小 `lib-manifest.json`（仅 `schema`、`packages`、`baseline{dshTag,dshCommit,dshVersion}`；`stagedAt`/`stagedMethod` 不写入；`baseline` 只作 WB-Q21 运行时版本门禁的版本指针，不是开发检测基线）。
- 越权/失配 fail-closed：改了但检测/overlay 不同步直接失败；Host 版本不匹配直接失败。

### 5.2 当前 R-19 实现事实（仓库现状，施工前复核）

- `build-dsh-client.mjs`：按 `client-overlays.json` 的包集合决定 `sources`；2026-12-20 删除 Preview Notice 后当前 14 包 `in-tree`、其余 38 包 `host`；`packages` 只列 in-tree。
- `dsh-stage-client-runtime.mjs`：清空目标后只复制 `packages`（当前 14 包）与 manifest；`app/dsh/client` 只有 in-tree 包。
- `dshNativeShell.ts`：in-tree 包走本地 URL 候选；纯 Host combo 整批加载，混入 in-tree 包的 combo 按包拆分；in-tree 本地候选失败不再回退 Host；启动时通过 `checkDshHostRelease` 比对 Host boot manifest release 与 `lib-manifest.json` 的 `baseline`（fail-closed）。**2026-12-18 阶段 0 前置裁决 Q1=A：上述 `dshHostRelease.ts` / `dshNativeShell.ts` / `dshProtocol.ts` 注释改动为阶段 0 前已落盘基线，不计作阶段 0 新写产品代码；阶段 0 已补单测/探针（各 11 cases）、在 22 号 §0.1 登记并完成 `gen-ledgers` 刷新（仅吸收期望路径）。**
- **阶段 0 已完成项（2026-12-18，见 22 号 §0）**：报告输出名统一为 `.build/dsh-client-change-report.json`（`dsh-client-delta.mjs`，旧名残留已删）；asar 内部开发资料扫描门禁（`scripts/dsh-scan-packaged-artifacts.mjs` + `build-plugin.mjs` 接入）；stage manifest 精简为 `schema`/`packages`/`baseline{dshTag,dshCommit,dshVersion}`（去掉 `stagedAt`/`stagedMethod`，`build-plugin` 门禁同步，`scripts/dsh-staged-manifest.mjs` 共享校验）；`checkDshHostRelease` 测试/fixture（单测 + 探针）；`gen-ledgers` 刷新（`stock-changes` 143 / `runtime-mounts` 29 / 新第 10 类 `workbench-boundary` 4）后 `pnpm run dsh:quality` 基线全绿（exit 0，`.build/contract-landing/raw/dsh-quality-stage0-final.log`）。

### 5.3 优化清单（按波次执行，不改变 WB-Q3 路线）

1. **自动改动检测 + fail-closed 门禁**（§4.5 / §5.1）：消除“改了文件但名单未更新→静默借宿主顶掉改动”的漏洞；删除文件纳入识别；基线/overlay 不一致直接失败。
2. **Host combo 整批加载**：combo 内没有任何 in-tree 包时，直接加载 Host 原始 combo URL 一次；只要混入 in-tree 包才按包拆分。未知包 id 不静默跳过，按 fail-closed/明确报错处理。
3. **只复制/stage/提交 in-tree 包**：全量编译可保留用于类型/依赖检查，但 `dsh/client` 与 staged app 不保留未改包 `lib`；host 包目录禁止出现在 `app/dsh/client`。
4. **减少分叉面（随重写波次）**：复核当前 54 文件/14 包中可由官方扩展点替代或架构变化后不再需要的项（例如 WB-Q13 单宿主盒后 `ui-layout` 旧整壳 fork 已撤回；`ui-sidebar-right` 等剩余 fork 逐项评估；`connection`、`ui-theme`、`ui-plugin-manager` 等继续复核）。每减少一个 in-tree 包，即少带一个完整 bundle。
5. **DSH Client 升级同步**：WB-Q7 同步到 `0.3.0-rc.4` 后重封基线、重放/复核 overlay，记录新的包数/文件数/体积。
6. **版本兼容门禁**：WB-Q21 启动前比对 Host DSH 版本/commit 与基线；不一致 fail-closed，不允许旧 in-tree + 新 host 混跑。

---

## 6. 波次计划（契约落地小包完成 + 用户放行后启动，WB-Q26）

> 当前状态（2026-12-20）：**阶段 0、波 0–波 5 全部完成并全绿；波 3/4 已提交 `e3947393`，波 5 收口已提交 `174cb2fb`；真机手动验收 open（用户手动）。** 波 3 产品搬迁/surface 拆分/M5 拆搬、波 4 编辑器 AI 收敛与 DEF 根治、波 5 共存/可移植/文档收口均已完成，记录见 22 号。

| 波次 | 范围 | 主要出口 |
|---|---|---|
| 波 0 | 基线冻结与对账：恢复旧真源逐条对账（§4.1）、M5 归属审计（§4.6）、DSH client 同步 `0.3.0-rc.4` 并全绿、记录性能/体积/资源基线（§4.4）、现有 18 探针×2、自动改动检测器/不打包门禁方案落盘（§4.5） | 基线数据与对账表落盘；门禁基线全绿；不改产品代码或仅低风险工具脚本 |
| 波 1 | 换骨架：建 `vs/dsh/` 产品层 + 启动装配清单/独立 surface 框架（WB-Q22/WB-Q28、21 号契约 §3）、主题/快捷键/焦点单主（WB-Q15）、彻底剥离 stock AI 栈（WB-Q14/Q24 边界）、旧 DSH 集成迁入新层、边界门禁加规则 | workbench tsc 0；18 探针×2（含已登记的替换）；相关单测；新边界规则通过 |
| 波 2 | 布局：真宿主布局根（WB-Q4/Q13）、默认布局预设（WB-Q23 A）、浮层/Settings 宿主适配、CSS/container query/ResizeObserver 收口 | 布局/探针/单测绿；CDP `dsh:audit-adaptive`/`audit-settings`/`perf-resize` |
| 波 3 | 表面拆分与组装：DSH 表面独立插件化 / 按清单挂载（WB-Q5/Q11/Q12/WB-Q22/WB-Q28）、移除旧整壳/重复界面、按 M5 审计做跨模块搬迁（只走 C1/C2/C3/C4 既有门面；C4 分阶段补全） | 前置收口全绿并放行后：装配清单可切换表面；打包/smoke；探针×2；C4 现状登记不扩口 |
| 波 4 | 编辑器 AI 与体验收敛：WB-Q6 + WB-Q24（现有 inline completions 大改特改、去薄管线层若可行）、已知缺陷根治、overlay 减面与 §5.3 性能优化 | AI/缺陷/性能/体积门禁与 CDP 审计全绿 |
| 波 5 | 收口：全量门禁、打包与隔离真 Host smoke、文档收口（22 号记录、台账、索引）、用户手动真机 UI 验收 | 全量门禁绿；文档齐；用户手动验收记录（不得伪造） |

每波出口统一包含：`dsh:quality` 全绿、`workbench tsc` 0 error、18 探针×2、相关 VS Code 单测、边界规则、必要 CDP 审计；新探针/台账同步生成；阻断项先停下上报，不绕路不兜底。

**持续优化要求（WB-Q25 追加）**：波 0 建立基线后，每一波都要附「性能/体积/资源 改动前 vs 改动后」实测（与基线同方法、同机器指纹）：至少跟踪启动耗时、稳态进程/内存/句柄、空闲成本、staged app/asar 体积、in-tree 包数与字节；主动找热点做单变量优化，不能只满足于不超容差；若因架构或上游限制没有改善，记录证据与下一杠杆。

---

## 7. 文档落点与整理规则（WB-Q27）

- 新方案真源：本文件 `docs/方案/20-Workbench模块全量重写方案.md`。
- 契约基线：`docs/方案/21-Workbench契约基线.md`（已确认 v1.0；WB-Q29 落地，WB-Q30/Q31 已回填）。
- 开工提示词（已归档到 `docs/archive/workbench-rewrite/`）：`开工提示词-Workbench模块全量重写.md`（早期总提示词，历史口径）、`开工提示词-Workbench波0.md`、`开工提示词-Workbench波1至波5.md`、`开工提示词-Workbench波3前置收口.md`、`开工提示词-Workbench阶段0续工.md`；波 3 起须逐波等用户明确放行。
- 施工记录：`docs/方案/22-Workbench模块全量重写记录.md`（阶段 0、波 0/1/2 已完成；波 3 前置收口已执行）。
- 决策台账：`docs/笔记/重写决策台账.md` 追加「Workbench 模块全量重写决策（WB-Q1–WB-Q31）」。
- 旧五份真源：`docs/archive/workbench-pre-rewrite/`（只读归档 + 归档说明 `docs/archive/README.md`）。
- 更新索引与引用：`docs/README.md`、`docs/方案/README.md`、根 `README.md`、`AGENTS.md`、`packages/host/README.md`、`packages/host/LAYERS.md`、`docs/前端分叉登记.md`、`dsh/client/SOURCE.md`、`dsh/client/README.md`、`docs/architecture/02-目标架构范式.md` 中的失效引用与旧状态。
- 本文件与台账冲突时以台账最新决策为准；新决策先回填台账与本文 §2，再进入施工。

---

## 8. 变更记录

- 2026-12-18：整理落盘 Workbench 重写方案（WB-Q1–WB-Q27）、检测与核对登记册、归档旧五份真源、开工提示词与全部文档索引/失效引用清理；施工按 WB-Q26 暂缓，WB-Q22/Q23/Q25 待确认。
- 2026-12-18（后续整理）：`docs/方案/` 瘦身，已结束地基阶段 01/02/04–17 与已执行提示词共 31 份迁入 `docs/archive/foundation-phase/`；本目录只留活跃文档（见 `docs/方案/README.md`）。
- 2026-12-18（WB-Q22/Q23/Q25/Q28/Q29 确认）：用户确认 Q22=A、Q23=A、Q25=A（并追加“极致优化是插件长期持续事项”）、Q28=A（第一版 4 个 surface）、Q29=A（契约工作包 4 项）；新增 21 号契约基线草案（待确认），施工记录编号顺延为 22；开工仍暂缓（WB-Q26）。
- 2026-12-18（契约 v1.0 确认 + 文档整理）：用户确认 21 号契约 Q1–Q8 最终口径（slot v1 仅 `auxiliaryBar`/`editorTab`、`auxiliaryBar` 单 enabled surface 互斥、三态无 `openOnStartup`、非法清单表现 B、零 surface 懒启动、`dsh.surfaces.openManifest`、旧命令不保留别名、契约落地小包 5 项），21 号升为已确认 v1.0；旧历史笔记/评估迁入 `docs/archive/notes-history/`，文档索引同步；下一步只执行契约落地小包，全绿后等用户放行波 0。
- 2026-12-18（阶段 0 阻断裁决 Q1/Q2）：用户确认 Q1=A（承认阶段 0 前已落盘的 `dshHostRelease.ts` / `dshNativeShell.ts` / `dshProtocol.ts` 注释改动为阶段 0 前基线，补登记/测试/刷新 `stock-changes` 与 `runtime-mounts` ledger）与 Q2=A（staged `lib-manifest.json` 仅允许 `schema`/`packages`/`baseline` 版本指针，禁用开发检测资料）；B4 报告名与 asar 扫描门禁纳入阶段 0。新增阶段 0 续工提示词。
- 2026-12-18（阶段 0 契约落地小包完成）：四项 stage-0 探针（boundary 11 self-test / surface-manifest 21 cases / packaging-gates 6 cases / dsh-host-release 11 cases）+ mocha 单测 `dshHostRelease.test.ts`；`scripts/workbench-surfaces` 校验与 schema；`dsh-client-delta` 报告名统一为 `.build/dsh-client-change-report.json`；staged manifest 三键化（`schema`/`packages`/`baseline`）与 `build-plugin`/`asar` 扫描门禁；`gen-ledgers` 十类（`stock-changes` 143、`runtime-mounts` 29、`workbench-boundary` 4）；最终 `pnpm run dsh:quality` exit 0；记录 22 号 §0；等待用户放行波 0
- 2026-12-18（波 0 阻断）：用户放行波 0 后开工基线全绿（dsh:quality exit 0、tsc 0 error、delta/freshness/borrow/sync-package-list OK），实测上游 rc.4 tag=22a53e17… / master=9e7a0955…，但本机安装的 Desktop Host 0.3.0-rc.4 的 client build commit=63fc956（安装 asar 的 dsh-client-modules/lib/index.js 硬编码，上游无法核验，API 422/页面 404/搜索 0）。checkDshHostRelease 对 tag 与 master 均返回 DSH_IDE_HOST_VERSION_MISMATCH，按 WB-Q21 启动即拒绝；未执行 dsh/client 同步/overlay 重放/打包/性能实测/对账落盘，波 0 阻断停下上报，见 22 号 §1 与 .build/wave0/blocker-report.md。未改 Workbench/Host 产品运行时源码，未 git commit。。
- 2026-12-18（波 0 完成）：用户批准 D1（全部推荐 Q1–Q6）后解除 rc.4 阻断：`dshHostRelease.ts` 增 `acceptedReleaseBuildIds` 命名空间（须版本等值，不跨命名空间前缀匹配，未知/非法/空/重复 fail-closed）；`RELEASE-PROVENANCE.json` 记录官方 rc.4 build id `63fc956` 的 win-x64 Desktop feed + npm 证据（sha512/sha1、15 包 817 文件 sha256 相等 diff 0），stage 脚本写入 `baseline.acceptedReleaseBuildIds`（运行时不硬编码）；探针 19 cases、单测 18 tests。rc.4 同步完成（tag `22a53e17…`；上游 alpha.1 与 rc.4 均 82 包，**无新增包**——旧「30 个新增」表述有误已更正）；48 分叉文件全保留，HoverCard 按 rc.4 上游重放同一 patch，其余 41 patch 上游未变、6 fork 上游无同名文件。构建 14 包、staging/asar 扫描 exit 0、真实打包 tgz 38,380,678 B（sha256 `9bc20fde…`）/2870 files、隔离真 Host 验收 ok=true；性能体积实测（窗口 ready 中位 437ms；staged app 140,951,625 B；in-tree lib 15,277,279 B；「DSH 表面可用」「已连接稳态」如实记为未实测）；旧真源对账与 M5 审计交付；最终 `dsh:quality` exit 0（109+18）、typecheck 0 error、18 探针×2、全部 ledger/overlay/delta/freshness/borrow 门禁通过。波 0 完成，等待放行波 1，未 git commit。
