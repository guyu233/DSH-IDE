# 开工提示词・Workbench 波 1–波 5 产品重写

> **归档（2026-12-20）**：Workbench 重写阶段 0 与波 0–波 5 已全部完成，本提示词已从 `docs/方案/` 迁入 `docs/archive/workbench-rewrite/`，仅作历史追溯，不作为现行约束。现行入口：[docs/README.md](../../README.md)、[docs/方案/README.md](../../方案/README.md)、[22 号施工记录](../../方案/22-Workbench模块全量重写记录.md)。

> 用途：整段转给施工智能体。本文件覆盖波 1–波 5 的施工顺序、边界、任务、门禁与记录落点。
>
> **执行纪律（WB-Q26）：本提示词不自动链式放行。** 默认每完成一波必须停下手，写清出口结果、未测项、遗留风险与原始证据，等待用户明确放行下一波；只有用户在放行当前波时明确书面授权“连续执行后续波”，才允许进入下一波。未获放行前，不得开工下一波产品代码。
>
> **当前前置状态（2026-12-20，以 22 号波 1/波 2 记录为准）：** 阶段 0、波 0、波 1、波 2 已完成并全绿；DSH client 基线为上游 tag `dsh-v0.3.0-rc.4` = `22a53e17f6b4c38096bfa655da76c46f2f9887b3`；运行时门禁按 D1 接受已核验官方 release build id `63fc956`，且必须版本等值。波 3 前置收口（见 [`开工提示词-Workbench波3前置收口.md`](./开工提示词-Workbench波3前置收口.md)）尚未执行；前置全绿并经用户明确放行后，才允许进入波 3 产品搬迁。当前工作树未 `git commit`。

---

## 0. 角色与总原则

你是 DSH-IDE 项目的 Workbench 施工智能体。目标是在保留 Code-OSS Workbench 骨架机制的前提下，原地重写 DSH 自有产品面；不平行替换成 stock ChatViewPane / Cursor Chat 视觉，不新增第二个 Agent harness，不拆成独立远程服务。

动手前先按顺序读真源与当前证据；证据不足时标注【待确认】，不得凭印象补 commit、版本、命令 id、探针结果或性能数字。阻断先停下上报，不绕路、不兜底、不删断言换绿、不伪造用户手动真机验收。

### 0.1 强制阅读顺序

1. `docs/方案/20-Workbench模块全量重写方案.md`：WB-Q1–WB-Q31、§4 检测登记册、§5 overlay/混合借用、§6 波次计划、§7 文档落点。
2. `docs/方案/21-Workbench契约基线.md` v1.0：§2 跨模块 C1/C2/C3/C4、§3 surface 契约、§4 行为变化评审表、§5 机械门禁、§6 Q1–Q8 与 WB-Q30/Q31 裁决。
3. `docs/方案/22-Workbench模块全量重写记录.md` §0、波 1、波 2 与“波 3 前置收口决策”：阶段 0/波 0/1/2 实测基线、门禁证据、遗留项。
4. `docs/笔记/重写决策台账.md` §10：WB-Q1–WB-Q31 与 D1/WB-Q30/Q31 补充裁决；台账与方案冲突时先回台账。
5. 波 0 只读交付：
   - `.build/wave0/reconcile/reconciliation.md`：IDE-DEF、WI、DSH、M/G/耦合/通道逐条对账。
   - `.build/wave0/m5/ownership-audit.md`：Host catalog 7 个 TS 文件归属与后续搬迁清单。
   - `.build/wave0/perf-baseline.json`、`.build/wave0/raw/`：性能/体积/资源基线与原始输出。
6. 架构与骨架：`docs/architecture/02-目标架构范式.md`、`docs/architecture/03-骨架与触点.md`、`docs/方案/03-补丁台账.md`。
7. 客户端与打包真源：`dsh/client/SOURCE.md`、`dsh/client/README.md`、`dsh/client/RELEASE-PROVENANCE.json`、`dsh/ide-overlays/client-overlays.json`、`docs/前端分叉登记.md`、`dsh/client/lib-manifest.json`、`packages/host/app/` 当前 staging。
8. 现有脚本与探针：`scripts/dsh-quality.mjs`、`scripts/dsh-client-delta.mjs`、`scripts/dsh-stage-client-runtime.mjs`、`scripts/dsh-scan-packaged-artifacts.mjs`、`scripts/gen-ledgers.mjs`、`scripts/probe-groups.mjs`、`scripts/workbench-boundary-scan.mjs`、`scripts/workbench-surfaces/validate.mjs`、`packages/workbench/test/dsh-probes/`、`packages/host/scripts/build-plugin.mjs`。

### 0.2 外部对照硬约束

凡涉及架构、布局、表面装配、命令、主题/快捷键/焦点、stock AI 剥离、编辑器 AI 收敛的结论，必须对照：

- VS Code GitHub 默认分支最新代码与文档；
- deepseek-harness GitHub 默认分支最新代码与文档；
- Cursor 最新版本公开机制说明。

记录中必须引用具体文件、commit/版本、日期；不凭记忆写版本号。默认只对标 Cursor；Trae、CodeBuddy 不作为参照。WorkBuddy Code 5.0 仅是 2026-12-18 契约讨论的单次补充输入，不改变默认对标口径。

### 0.3 不变量

- DSH Host 是唯一 Agent 运行时；IDE 侧不建第二套 ChatService、第二套 harness 或本地 agent 进程。
- Workbench 保留 stock 五层机制：`base / platform / editor / workbench / code`；DSH 产品层新增在 `packages/workbench/src/vs/dsh/**`。
- 依赖方向：`vs/dsh/**` → `vs/workbench/**`、`vs/platform/**`、`vs/base/**`、`vs/editor/**`、`vs/dsh/**`；stock 层不得反向 import `vs/dsh/**`。
- 跨模块只走 C1 EditorPeer、C2 IDE 命令总线、C3 DSH 连接面，或已登记 C4 既有门面；不新增第四类运行时通道、不新增协议 schema、不修改既有信封。
- Host 插件保持加性：装插件后 Desktop DSH、第三方兄弟插件、IDE 内 DSH 表面同时可用（B1/B2/B3）。
- 包内只带运行时需要的资产；开发检测资料、overlay registry、change report、baseline/hash 资料不进入 `app/`、asar、tgz。
- 语言边界：DSH 插件层只允许 TS/JS；Rust 只能编译成 NAPI 或独立 sidecar 由 JS 调用，不能直接当插件主体。
- 不伪造真机验收；CDP、隔离启动、用户手动 UI 验收必须分别标注证据类型。

### 0.4 前置未决项（开工对应代码前先回到契约/台账）

1. **`__DSH_IDE__` 桥的契约归类（WB-Q30 已裁决）**：单列为 C4 Host → Workbench 桥接门面/桥接 DTO。波 3 前置阶段只登记提供方、消费方、字段/方法/事件与调用点；类型签名、错误态、生命周期与调用权限留波 4 补全；未登记前不扩大字段、不新增方法、不改信封。
2. **WB-Q24 与 catalog 设置行冲突**：`30-catalog-ui.ts`、`10-i18n.ts` 中 Inline Edit / 终端生成设置与文案，在波 4 是删除、改名还是保留为通用 `ctx.llm` 槽，需先在台账/契约定案。
3. **C1 路由常量来源**：catalog 硬编码 `/dsh-ide/launch`、`/startup`、`/editor-ai` 与 `dshProtocol.ts` 单一真源的对账方式；波 3 只做构建期生成/校验，不改运行时通道。
4. **WI-041**：`isLive`/`snapshot` 是否为死代码，需只读核验调用链后再决定删除或保留，不裸 grep 下结论。
5. **DSH-006**：Desktop profile 是否安装 dsh-ide 属仓外用户状态；施工侧不假装已安装，探针 SKIP 条件要如实记录。

### 0.5 子智能体使用方式

- 只读调查、证据清点、外部对照、缺陷映射可以拆给子智能体并行；主智能体负责契约、边界、diff 与最终验收。
- 实现按模块/surface 切片并行时，必须先冻结接口与文件归属；每个切片只改自己的目录和已登记 HOOK。
- 子智能体不得新增跨模块通道、弱化探针、改契约口径、刷新性能基线、执行 `git commit` 或删除既有断言。

---

## 1. 每波通用出口门禁

每波结束前必须完成并保存原始输出；任何一项失败，不得宣称该波完成。

### 1.1 静态与类型

- `pnpm run typecheck-client`：0 error。
- `pnpm run dsh:quality`：exit 0；包含 Host 离线探针、既有 Workbench 探针、boundary/surface/packaging/host-release 等接入组；新增探针必须进入注册表、分组与 ledger。
- `node scripts/workbench-boundary-scan.mjs` 或对应 quality 入口：0 违规；新增 `vs/dsh` 文件必须通过依赖方向规则。
- `node scripts/workbench-surfaces/validate.mjs`：surface 清单与 schema 合法。
- `node scripts/dsh-client-delta.mjs --check`：改动集合与已登记 overlay/fork 一致。
- `node packages/host/scripts/probe-client-lib-freshness.test.mjs`：in-tree lib 与源码新鲜一致。
- `node scripts/audit-borrow.mjs`：in-tree/Host 借用清单与 manifest 一致。
- overlay、materialize、gen-overlays、sync overlays、gen-sync-package-list、ledger、probe-groups 按既有入口跑通。
- 受影响的 mocha/浏览器/Node 单测与新增探针通过。

### 1.2 打包与隔离验证

- 重建 staging，确认 `packages/host/app` 的 `lib-manifest.json` 只含 `schema`、`packages`、`baseline`；`baseline` 含 `dshTag`、`dshCommit`、`dshVersion`、`acceptedReleaseBuildIds`。
- `node scripts/dsh-scan-packaged-artifacts.mjs`：exit 0；asar 与 tgz 不含开发检测资料。
- `pnpm run dsh:build-plugin`：exit 0；记录 tgz 字节数、文件数、sha256。
- 可自动化的隔离真 Host 启动/关闭/残留检查按现有入口执行；必须真实 Desktop 窗口或人工操作的项目，明确列为用户手动项，不代签。

### 1.3 性能、体积、资源

- 每波记录改动前 vs 改动后同方法实测；耗时/内存/句柄/CPU 类至少 3 次取中位数。
- 确定性指标：稳态进程数、in-tree 包数量、staged app 总体积、asar 体积持平或变小；变大即失败，需用户明确批准并记录原因。
- 有噪声指标对照波 0 基线与实测波动容差；超限失败并保留原始输出。
- 仅显式 `--record` 才刷新基线；刷新必须记录原因、机器指纹、命令、原始输出。禁止静默改基线、写死假数据或用放宽门禁换指标。
- 波 0 未实测的「冷启动 → DSH 表面可用」「已连接稳态进程/内存/句柄/空闲 CPU」，在波 1 起具备真实 Host 加载窗口时优先补测；测不到要如实标注阻塞原因。

### 1.4 探针、文档与记录

- 既有 18 个 Workbench 探针不得静默删除或弱化；因架构变更需替换时，在 22 号记录登记「原断言语义 → 新断言/替代探针 + 原因」，并同步 `gen-ledgers --check`、`probe-groups --check`。
- 新增探针必须进注册表/台账/分组，不私加测试。
- 命令 id、设置键、快捷键、`when` 条件、视图状态 JSON 键或格式发生删除/改名/替代时，同波更新 21 号 §4 行为变化评审表、03 补丁台账、前端分叉登记与相关文档。
- 每波结束在 22 号记录追加：范围、改动文件、接口/契约变化、命令与原始输出路径、性能体积前后对比、遗留未测项、下一波依赖。
- 不执行 `git commit`，除非用户明确要求；当前未提交基线是否先单独落一个 commit，由用户决定。

---

## 2. 波 1：产品层骨架、装配根与 stock AI 剥离

> **状态：已完成（22 号波 1 记录）；本节保留为历史施工口径与遗留项追溯，不再重复开工。**

**目标（WB-Q1/Q2/Q14/Q15/Q22 骨架部分）：** 建立 `vs/dsh/` 产品层与 surface 装配框架；把现有 Workbench DSH 触点按新方向迁入或接线；剥离 stock Chat/AI 栈；主题、快捷键、焦点以 Workbench 服务为唯一权威。本波不完成 M5 Host catalog 文件搬迁，不做最终布局根细调。

### 2.1 施工范围

1. **新增 `packages/workbench/src/vs/dsh/**` 产品层**
   - 参照 VS Code `vs/sessions` 这类模块内分层方式，在 Workbench 模块内新增层，不新增 npm 包/独立模块。
   - 先定目录骨架：`assembly`（装配根/入口注册）、`surfaces`（四个 surface 的占位/入口）、`layout`（宿主盒边界与布局接口）、`services` 或复用现有 `services/dsh*` 的迁移路线。
   - 迁移顺序必须先低风险只读映射：现有 `platform/dsh`、`services/dshAccount`、`services/dshConnection`、`services/dshEditorAi`、`services/dshShell`、`services/dshSurface`、`contrib/dsh` 的职责、依赖、入口与生命周期逐项落表，再移动代码。
   - 所有 stock 文件对 `vs/dsh` 的引用只能来自已登记 HOOK/入口清单；边界探针必须能识别新层。

2. **Surface 装配框架落地（WB-Q22）**
   - 建立 surface 目录约定：`src/vs/dsh/surfaces/<id>/`，每个 surface 带 `surface.json` 与独立入口。
   - 第一版四个顶层 surface：`conversation`、`settings`、`rightbar`、`plugin-manager`。
   - 实现/接线三态：`installed:false` 不加载入口、不注册视图/编辑器/命令；`installed:true, enabled:false` 只登记目录，不建容器、不恢复、不开放可执行入口；`installed:true, enabled:true` 才允许装配。
   - 实现零启用 surface 时不启动 DSH 前端 runtime；有启用 surface 时，按第一个 DSH surface 真正挂载按需初始化；`conversation` 随窗口启动可见，`settings`/`rightbar`/`plugin-manager` 按需打开。
   - slot v1 只保留 `auxiliaryBar`、`editorTab`；`auxiliaryBar` 最多一个 enabled surface，冲突时 fail-closed 并指出冲突 id；`editorTab` 允许多个 surface 共槽。
   - 清单非法时：Workbench/IDE 正常打开，Explorer/Editor/Terminal 可用；所有 DSH surface 不装配，弹阻塞式错误提示，写明文件路径、出错条目、原因；不静默回退默认、不半装配。
   - 接线 `dsh.surfaces.openManifest`：已有清单直接打开；不存在则创建最小覆盖文件后打开；不快照全部内置默认；保存后重启窗口生效，v1 不热重载。

3. **主题、快捷键、焦点单主（WB-Q15）**
   - 主题以 Workbench `IThemeService` 为唯一真源；DSH theme presenter 订阅生成 tokens，不另建全局主题根。
   - 快捷键以 Workbench `IKeybindingService` 为唯一全局派发；DSH 输入框内局部 scope 优先；DSH 快捷键映射注册成 Workbench 命令。
   - 焦点由 Workbench part 追踪 + DSH focus delegate；不新增全局焦点旁路。

4. **剥离 stock Chat/AI 栈（WB-Q14）**
   - 彻底移除 VS Code 原生 Chat、Chat Sessions、Inline Chat、Agent Host Connections、Chat Entitlement 及相关贡献点作为产品主路径；不留死代码、不保留第二套 AI 界面。
   - 删除/替代的命令、菜单、设置、快捷键、视图、入口 contribution 逐条进 21 号 §4 行为变化评审表。
   - 保留 DSH 自己的 Agent 入口与既有 C1/C2/C3/C4 门面；不把 stock AI DnD、provider 或会话服务接进 DSH surface。
   - 编辑器 inline completions 通用承载机制本波只做保留与接线评估；大改特改留波 4，避免波 1 越界。

5. **现有 DSH 集成迁入与接线**
   - 账户手势、连接状态、surface runtime、shell/ModuleLoader、native shell 资产选路按新产品层接线；保持 C3 连接面与 Host bridge 契约不变。
   - `dshNativeShell` 的 combo 整批加载、in-tree 本地失败不回退、baseline 接线补可自动化测试或启动验证；若必须改运行时行为才能补测，停下上报。
   - 不搬迁 Host catalog `30/40/50` 三个文件；那是波 3 范围。

### 2.2 波 1 对应遗留项

- G15 Accounts 头像/双击手势回归；M1 工作区身份同步在新装配根下回归。
- 清理 stock AI 入口时复核 G4：tip/watermark 不得再链 `chat.open*`。
- DEF-15 已关闭项只守回归，不重做旧实现。

### 2.3 波 1 出口必须回答

- `vs/dsh` 目录与入口清单是否被边界探针覆盖？
- 四个 surface 的三态、slot 规则、非法清单、零启用懒启动是否有可重复断言？
- stock Chat/AI 贡献点是否从入口清单移除？剩余引用是否登记为必要机制或测试 fixture？
- 主题/快捷键/焦点是否只剩 Workbench 服务权威？
- 补测了哪些波 0 未测的连接态/表面可用指标；哪些仍未测及原因。

---

## 3. 波 2：布局根、默认布局与宿主盒几何

> **状态：已完成（22 号波 2 记录）；本节保留为历史施工口径与遗留项追溯，不再重复开工。**

**目标（WB-Q4/Q13/Q23）：** 把 DSH 表面改成真正的宿主布局根；宽高/折叠来自实际 Part/ViewPane/EditorPane，不再伪造 `viewportWidth`，不再 portal 到隐藏宿主；落地默认产品布局预设。

### 3.1 施工范围

1. **真实宿主布局根**
   - DSH `ui-layout` AppFrame 以嵌入式宿主盒模式运行在 Workbench 分配的容器内；盒子内部列/栏由 DSH 自管，盒子外归 Workbench。
   - 用 container query、ResizeObserver、CSS 变量或 Workbench 布局 API 获取真实容器几何；禁止基于 `viewportWidth≥1200` 之类窗口宽伪造面板宽度。
   - 消除隐藏宿主、一次性加宽、overflow 遏制、只修 Conversation 面板的临时做法；布局根统一覆盖所有 DSH surface。

2. **默认布局预设（WB-Q23）**
   - 默认：左 Activity Bar + Explorer、中 Editor、下 Terminal 默认收起、右侧全高 Auxiliary Bar 放 DSH 宿主盒；Conversation 常驻，会话列表在盒内按需展开。
   - Settings 按需作为编辑器页 `editorTab` 打开，不默认自动弹出。
   - `rightbar`、`plugin-manager` 默认 installed + disabled；启用时默认 `editorTab`。
   - 默认只开一套 AI 会话界面；不恢复多 workspace 台，不新增 Rightbar Files/Terminal/preview/changes-review。

3. **布局相关缺陷收口（对账表归波 2 项）**
   - DEF-04：archive 宽 Modal 主题/portal 根。
   - DEF-06：`createDocumentPortal` 固定挂 body。
   - DEF-09：字号/字体辅助读 `document.body`。
   - DEF-17：workspace rename/delete 菜单隐藏回归（G8）。
   - DEF-18：Session panel overlay 与 probe 置 0 口径复核。
   - DEF-26：warmAttach 与 pushWorkspace 顺序，补可重复断言；运行期顺序未核验前不宣称关闭。
   - DEF-29：Settings 隐藏后 Host 仍挂、reveal 缺失；补 hostInstall 清理与 reveal 回归。
   - DEF-20 floating theme root 真机/静态复核。
   - DEF-02/03 已关闭项只做新布局根下回归，不回退旧口径。

4. **布局探针与 CDP 审计**
   - 新增/更新宿主盒几何、折叠、辅助栏、editor tab、portal root、主题根相关探针。
   - 跑 `dsh:audit-adaptive`、`dsh:audit-settings`、`dsh:perf-resize`；需要 CDP 时按 `--remote-debugging-port=9229` 启动，保存截图/命令输出；人工视觉项标注用户手动。

### 3.2 波 2 出口必须回答

- 所有 DSH surface 的宽高来源是否可追溯到真实 Part/ViewPane/EditorPane？
- 默认布局与 slot 映射是否符合 WB-Q23？
- 残留隐藏宿主、body portal、viewport 宽伪造、临时加宽是否有静态/探针证据？
- 归波 2 的 DEF 项哪些关闭、哪些仍需用户手动真机、哪些遗留到波 4？

---

## 4. 波 3：Surface 拆分、组装与跨模块归属搬迁

> **状态：未开工。** 必须先按 [`开工提示词-Workbench波3前置收口.md`](./开工提示词-Workbench波3前置收口.md) 完成基线清单、门禁复核、连接态性能基线、5 项回归探针、旧布局/状态恢复核验与 C4 现状登记；前置全绿并经用户明确放行后，本节才允许进入产品搬迁。

**目标（WB-Q22/Q28/Q16/M5 清单）：** 把四个 surface 拆成独立目录/入口/装配；按 M5 审计把纯浏览器 UI、composer DOM、IDE DnD 适配迁入 Workbench；Host 生命周期、launch、组合根、Desktop 壳继续留 Host。

### 4.1 施工范围

1. **四个 Surface 独立化**
   - `conversation`：会话主界面，含盒内会话列表、输入、消息流、模型选择；会话并行是 surface 内部能力，不是多个 conversation surface。
   - `settings`：DSH 设置编辑器页，仅 `editorTab`。
   - `rightbar`：DSH 右侧工具面板 dock。
   - `plugin-manager`：DSH 插件管理面板。
   - workspace picker、附件、审批卡片、模型选择等留在所属 surface 内部，不单独拆 surface。
   - 内置默认清单 + 用户覆盖 `<用户数据目录>/dsh-ide/surfaces.json`（JSONC，重启生效）；清单 schema、默认映射、冲突规则由 21 号契约冻结。

2. **Host catalog 搬迁（M5 后续波清单）**
   - `30-catalog-ui.ts` 的 Settings / Editor AI 行：纯 React/DOM 部分迁入 Workbench `settings` surface；Desktop 菜单壳留 Host。
   - `40-composer.ts` 的 chips / quote / composer DOM 辅助迁入 Workbench conversation surface；桥接壳暂留 Host。
   - `50-face-dnd.ts` IDE MIME DnD adapter 迁入 Workbench conversation surface，与 Workbench DnD MIME 生产者同模块。
   - `20-workspace-launch.ts` 只迁嵌入式 UI 触发点；launch/startup 权威仍留 Host，不搬配置/生命周期。
   - `10-i18n.ts` 文案镜像到 Workbench nls；Host 文件保留供 Desktop。
   - `00-prelude.ts` 路由常量做来源对账；优先构建期复用生成表/boot manifest，不新增运行时路由。
   - `60-bridge-apply.ts` 组合根/卸载契约本波不搬迁；是否条件化收口留波 5 条件评估。

3. **跨模块接口纪律**
   - 只走 C1 现有路由、C2 既有 bus 信封、C3 连接面；不新增 capability、不改九码闭集、不改超时/取消语义。
   - Workbench 内部 DnD/设置改为模块内 `ICommandService` 调用；Desktop 侧仍经既有 C2 调用。
   - 迁移后必须保证 B1 Desktop DSH 入口不丢；同屏不得出现重复设置面/重复 DSH 盒。
   - 任何对 C4 `__DSH_IDE__` DTO 的字段/方法/事件改动，必须先完成前置收口的 C4 现状登记；波 3 不扩口，类型/错误态/生命周期留波 4。

4. **装配与状态保存**
   - 每个 surface 的启用/禁用、槽位、页签恢复、错误隔离、生命周期 dispose 有独立测试。
   - surface 卸载/隐藏时清理 DOM、订阅、DnD 适配器、portal、焦点与轮询；不得残留 Host catalog 注册。
   - 工作区身份、surface 状态、会话列表状态与既有存储键对齐；不得静默改视图状态 JSON 格式。

### 4.2 波 3 出口必须回答

- 四个 surface 目录、入口、manifest、slot 与三态是否全部独立可测？
- M5 三个搬迁文件的哪一部分迁入、哪一部分留 Host、接口边界是什么？
- 迁移后 Desktop 壳、Host launch/startup、C1/C2/C3/C4 既有门面是否保持原契约？
- 是否有新增跨模块通道、未登记 capability 或 DTO 字段；若有，必须回滚并上报。

---

## 5. 波 4：编辑器 AI 收敛、缺陷根治与性能热点

> **状态：未开工。** 波 3 前置收口与波 3 产品搬迁完成并全绿、用户明确放行后才进入；不得提前调整旧 `send*`、Inline Edit 或终端 Cmd+K。

**目标（WB-Q6/Q24）：** 保留 Tab 幽灵补全的单次 `ctx.llm` 薄管线；退场独立 Inline Edit 浮窗与终端 Cmd+K 提示条；把 Cmd+K、选区、诊断、终端内容统一到“加入当前 DSH 会话”；收口对账表中归波 4 的缺陷、探针与性能热点。

### 5.1 施工范围

1. **编辑器 AI 表面收敛**
   - 保留 inline completions 通用承载机制（幽灵文字显示/接受/取消渲染交互），不推倒重写；对现有机制大改特改。
   - 若不需要额外薄管线层，去掉该层，让现有机制直接承载 DSH Tab 调用；判断必须有调用链与类型证据。
   - 删除独立 Inline Edit 浮窗、终端 Cmd+K 提示条、旧 `dsh.inlineEdit`、`dsh.terminalGenerate` 命令/菜单/按钮/浮窗；不保留旧别名。
   - Cmd+K、选区、诊断、终端内容统一走新增/既定“加入当前 DSH 会话”命令；命令 id 在本波定稿并登记。
   - Fix / commit message 等单次生成如保留，仍走 `ctx.llm` 薄管线，但无独立浮窗。
   - 选区附加按 WB-Q6/21 §4 #5：一个带行号的引用；不再文件 Chip + Quote 双胶囊。
   - 先解决前置未决项 2：catalog 中 Inline Edit / 终端生成设置行删除、改名或改为通用 `ctx.llm` 槽。

2. **归波 4 缺陷收口**
   - DEF-05：顶层 inject `llm` 导致 Cordis apply 不跑。
   - DEF-07/08：Toast/Modal 残影、Win IDE 菜单 backing。
   - DEF-10：Explorer 拖入变路径字符串。
   - DEF-11：Diagnostics/Diff/Terminal 孤儿 Chip。
   - DEF-12：非选区 Quote 回跳 `path+#L`。
   - DEF-13：busy/Goal Add-to-DSH 排队与文案真机/静态断言。
   - DEF-22/23/32：去重、文件夹 kind、published kind 探针回归。
   - DEF-24：Chip+Quote 双胶囊改为行号引用。
   - DEF-25：`__DSH_HOST_PATHS__` 缺失导致误上传/表面塌陷；三手势探针补齐。
   - DEF-27：GET 失败覆盖编辑器 AI 两槽。
   - DEF-30：`isAvailable()` 只看 `complete`、无视 nested llm。
   - DEF-31：`__DSH_FILE_UPLOAD__` 未装与 Worker 放大器。
   - DEF-33：open file ack；`runIdeCommandAwaitAck` 端到端闭环。
   - DEF-34：IDE 开着时 Desktop 发消息卡住，隔离/共存回归。
   - G1 claimed 自动恢复/排队、G2 Diagnostics/Diff/Terminal 原子附加、G3 非选区 Quote、G9 慢启动/连接态 warn、G12 busy/Goal 排队、G17 Explorer/编辑器拖放 Chip。

3. **自动上下文与能力通道复核**
   - 复核 G6 Tab 多行、M4 自动上下文、G10 inbox 状态机、G11 全文不进自动上下文、G7 同回合 tool result 不回贴。
   - IDE-CAP 仍只走固定闭集；不平行注册 `read`/`edit`/`bash`/`lsp`；人终端与 agent shell 不共执行。
   - 能力注册、注入、spill、inbox 背压/可见性/预算探针保持绿色；新发现的未登记能力先回台账/契约。

4. **性能与资源热点**
   - 用波 0 基线和波 1–3 实测对比定位热点：启动路径、实例化、订阅/轮询、内存/句柄、空闲成本、包体/asar、in-tree 包字节。
   - 每个优化做单变量改动，记录前后数据；受架构/上游约束无改善时，记录证据与下一杠杆。
   - 不在正确性、契约、共存边界上换性能指标。

### 5.2 波 4 出口必须回答

- 旧编辑器 AI 浮窗/命令/菜单/快捷键是否清干净？残留引用是否有证据解释？
- “加入当前 DSH 会话”命令覆盖 Cmd+K、选区、诊断、终端内容哪些路径？
- 归波 4 DEF/G 项哪些关闭、哪些保留为用户手动真机、哪些遗留？
- 自动上下文预算、inbox 状态机、能力通道是否有回归证据？
- 本轮定位到哪些性能热点、做了哪些单变量优化、收益或未改善原因是什么？

---

## 6. 波 5：收口、共存、可移植、文档与最终验收

> **状态：未开工。** 波 4 完成并全绿、用户明确放行后才进入；本波只做收口、共存、可移植、文档与最终验收，不新增产品功能。

**目标：** 不再新增产品功能；完成隔离/共存/打包/可移植复核、剩余桥接依赖条件化收口、文档台账归档与最终验收清单。

### 6.1 施工范围

1. **共存与隔离最终复核（B1/B2/B3）**
   - B1：Desktop DSH 在 IDE 打开时仍可用。
   - B2：兄弟第三方插件不受影响。
   - B3：IDE 内 DSH 表面可用。
   - 跑 `probe-host-isolation`、`probe-plugin-coexistence`、`probe-desktop-ide-coexistence` 及相关离线探针；发现隔离/生命周期/环境变量污染问题，根因修复，不删探针换绿。
   - 汇总此前各波遗留的用户手动真机项，形成验收清单；真机结果由用户手动填写，施工侧不代签。

2. **桥接依赖条件化收口**
   - 仅当 Workbench 已不再消费 `__DSH_IDE__`、相关 surface 全部由新装配根承载、B1/B2/B3 与探针全绿后，才讨论 `60-bridge-apply.ts` / 既有桥接壳的条件化停用。
   - 未满足前置条件时保留 Host 组合根与卸载契约；不提前删 Desktop 壳。
   - C4 `__DSH_IDE__` 的后续类型收口、迁移和停用必须先进 21 号契约/台账，再执行；波 3 前置只做现状登记。

3. **安装可移植与包体收口**
   - 核验插件包不耦合开发机 checkout、软链、`appDir` 路径；他人只装含 IDE app 的 tgz 即可用。
   - 复核 in-tree 包数量、in-tree lib、staged app、asar、extensions、tgz 体积；继续压缩可去除重复资产/未用代码/未用扩展，不重复借用 Harness 已提供的运行时/资源。
   - 确认包内无开发检测资料、无 `.build`、无本地路径指纹、无凭据。

4. **文档与台账收口**
   - 20 号方案、21 号契约、22 号记录、台账 §10、架构 02/03、03 补丁台账、前端分叉登记、Host README/LAYERS、AGENTS.md 状态一致。
   - 长期有效结论回写架构文档；已结束阶段的提示词/历史记录按目录规则归档到 `docs/archive/`，`docs/方案/` 只保留当前有效文档。
   - 遗留未决项、未测项、用户手动验收项、下一阶段候选分开记录，不混写成已关闭。

5. **最终门禁**
   - `typecheck-client` 0 error；`dsh:quality` exit 0；18 探针 ×2；boundary/surface/packaging/host-release/borrow/overlay/freshness/ledger/probe-groups 全绿。
   - 真实 `dsh:build-plugin` exit 0；记录最终 tgz 字节数、文件数、sha256、asar 扫描结果。
   - 可自动化隔离启动/关闭/残留检查通过；连接态、表面可用、稳态资源在真实 Host 窗口补测；仍无法自动化的项目列为用户手动清单。
   - 外部对照在最终记录中给出 VS Code、deepseek-harness、Cursor 对照时点与具体文件/commit/版本。

### 6.2 波 5 出口必须回答

- B1/B2/B3、隔离探针、打包可移植、包体/体积基线是否全部闭环或如实列为用户手动项？
- 既有桥接依赖哪些保留、哪些条件化停用、依据是什么？
- 文档、台账、架构、补丁登记是否与代码一致？
- 最终产物能否在干净安装路径下启动；无法验证的部分有何证据与限制？

---

## 7. 阻断与上报口径

遇到以下情况必须停下，保留证据并上报，不得自行放宽契约：

1. 需要新增 C1/C2/C3/C4 之外的通道、协议 schema、Host 进程或 IDE 侧第二个 Agent runtime。
2. 现有上游/Host 发布版本与 baseline 不一致，或门禁必须通过删断言、放宽版本匹配、静默混用不同版本包才能通过。
3. overlay/fork 无法按原意重放，上游 API 变化要求改变产品行为或删除已登记功能。
4. 探针失败无法定位根因；或现有探针语义不再适用，需要替换但尚未登记新旧语义。
5. 性能/体积/确定性指标超标；或必须破坏正确性、共存边界、安装可移植才能改善。
6. 发现未登记的 stock AI 入口、未注册能力、平行 tool 注册、人终端/agent shell 共执行。
7. 需要修改 Host 生命周期、配置权威、凭据、进程处置树或 Desktop 壳；超出 Workbench 产品层范围。
8. 证据只能支持“静态绿”，但无法验证真实连接态/真机表现；不得写成已验收。

上报内容必须包含：现象、复现命令、原始输出路径、涉及文件与行号、已确认事实/推断/待确认项、可选方案与代价、建议下一步。

## 8. 开工前最后检查

- 当前波次是否已获得用户明确放行；未放行则只做只读准备，不改产品源码。
- 21 号契约、台账、22 号记录、波 0 对账与 M5 审计已回读。
- 外部对照时点已记录；不凭记忆引用版本/commit。
- 变更切片、接口归属、探针影响面已登记。
- 性能基线测量方法、机器指纹、原始输出目录已准备好。
- 未执行 `git commit`；如用户要求提交，先确认提交范围、基线与消息。
