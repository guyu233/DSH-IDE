# DSH-IDE 文档目录

本目录沉淀 DSH-IDE 的架构基线、阶段方案、决策记录与调研笔记，定位对齐 DSH / VS Code 源码仓库的 `docs/`：长期文档描述系统如何构造、为什么这样决策，而不是临时聊天记录。

## 目录约定

```text
docs/
├─ architecture/   # 架构基线、长期子系统设计（01 现状 / 02 目标范式 / 03 骨架与触点 / 04 Workbench 契约基线）
├─ 方案/           # 当前有效方案、记录与补丁台账（README 为方案总索引）
├─ 笔记/           # 决策台账、待实现设计草案、外部调研笔记（README 为笔记索引）
├─ archive/        # 历史归档（foundation-phase / host-rewrite / workbench-pre-rewrite / workbench-rewrite / layout-refactor / tool-surface-fusion / overall-optimization / overlay-optimization / notes-history / pre-rewrite-snapshot；只读留档）
└─ README.md       # 文档索引与写作约定
```

- **架构文档**回答“系统现在按什么规则工作”；只有确认过的结论写成强约束，未确认项必须标状态。
- **方案文档**回答“这一阶段具体做什么、如何验收”；阶段结束后长期有效结论回写 `architecture/`。
- **笔记文档**保留推理过程和历史上下文；与最新架构/台账冲突时，以最新方案与决策台账为准。
- **归档文档**只用于追溯和对账，不代表现行约束；替代关系写在归档头与 `archive/README.md`。

## 当前状态（2026-12-22）

- **总体模型**：一份交付包（`dsh-ide` tgz，内带 `app/`）+ 两个运行模块（Host 模块 `packages/host`、Workbench 模块 `packages/workbench` + `dsh/client` 分叉区）+ 既有跨模块通道 C1 EditorPeer 控制面 / C2 IDE 命令总线 / C3 DSH 连接面，以及既有 C4 Host→Workbench 桥接门面；命名见 [`architecture/02-目标架构范式.md`](./architecture/02-目标架构范式.md) §7（N1–N7）。重写后的现状底图见 [`architecture/01-现状架构.md`](./architecture/01-现状架构.md)。
- **Host 模块**：H1–H27 全量重写已完成（波 0–波 4 过闸；基线 commit `fe6422ac`；用户手动 UI 验收 open）。方案/记录已归档：[`archive/host-rewrite/`](./archive/host-rewrite/)（原 18 / 19）。
- **Workbench 模块**：阶段 0 + 波 0–波 5 已完成、自动化门禁 18/18 全绿（波 3/4 提交 `e3947393`、波 5 收口 `174cb2fb`、Preview Notice 删除 `a38a41eb`；真机手动验收 open）。方案/记录已归档：[`archive/workbench-rewrite/`](./archive/workbench-rewrite/)（原 20 / 22）；长期契约基线提升为 [`architecture/04-Workbench契约基线.md`](./architecture/04-Workbench契约基线.md)（原 21 号，v1.0 继续有效）。
- **DSH Client 分叉区**：基线 `dsh-v0.3.0-rc.4`=`22a53e17…`；当前 **23 包 / 78 文件（67 patch + 7 fork + 4 delete）**（工具面融合后 + **2026-12-22 DSH 账号登录适配**：新增 `ui-settings-account` 2 个 patch——`callbackOrigin` 用 Host loopback origin、IDE 壳授权页走 `window.open` 交 Workbench `openExternal` 开系统浏览器；台账 §15 AO-14；以 `dsh/ide-overlays/client-overlays.json` 与 `gen-client-overlays --check` 为准）；机器真源 `dsh/ide-overlays/client-overlays.json`，人读表 [`前端分叉登记.md`](./前端分叉登记.md)；混合借用路线（23 in-tree / 35 host，manifest 58 条）与自动改动检测 / Host 版本门禁继续有效。
- **整体优化已完成**（2026-12-20 起，2026-12-21 收口）——真源 [`方案/23-整体优化方案.md`](./方案/23-整体优化方案.md)，逐阶段记录 [`方案/24-整体优化记录.md`](./方案/24-整体优化记录.md)，决策 [`笔记/重写决策台账.md`](./笔记/重写决策台账.md) §11（OO-1–OO-26）。8 阶段（基线固化 → 体积 → 启动与交互时延 → 内存与进程 → token/上下文 → 架构债与工程面 → 全仓文件彻底整理 → 收口）全部完成：tgz 37.73→31.74 MB（−15.9%）、windowReady 2181→1805 ms、auto-context 典型 121→97 tok、最宽 400→180 tok、离线探针 117→~10 s、quality 134→30 s、释放 ~14.6 GB scratch；未达标项（dshUsable 4614 ms>4000、IDE 空闲工作集 1.175 GB>1.12 GB）与真机手动验收如实留账。
- **机器生成视图**：`docs/DSH-IDE-台账.md`（`node scripts/gen-ledgers.mjs`，勿手改）。
- **布局重构已落地**（2026-12-21，提交 `bbd6a432` + `19c2467a`；18/18 门禁 + CDP 四审计绿；真机手动验收 open）——方案 [`archive/layout-refactor/25-布局重构方案.md`](./archive/layout-refactor/25-布局重构方案.md)（已归档），记录 [`方案/26-布局重构记录.md`](./方案/26-布局重构记录.md)，决策 [`笔记/重写决策台账.md`](./笔记/重写决策台账.md) §12（LY-1–LY-26）。DSH 壳（AppFrame）两列 =「对话 ｜ 右列主侧栏（ui-sidebar）」，右侧栏（ui-sidebar-right）离开 AuxBar、重做为 Workbench 编辑器标签页（每 kind 一个 `dsh-sidebar://rightbar/<kind>`）；页头角落入口按钮改绑主侧栏、罗盘 `StartLauncherButton` 注册为右侧栏引导页入口；`rightbar` surface 默认 enabled+editorTab。
- **工具面融合已落地（2026-12-21，提交 `5b6003d6`，记录 [`方案/28-工具面融合记录.md`](./方案/28-工具面融合记录.md)）**——方案已归档 [`archive/tool-surface-fusion/27-工具面融合方案.md`](./archive/tool-surface-fusion/27-工具面融合方案.md)，施工提示词 [`archive/tool-surface-fusion/开工提示词-工具面融合.md`](./archive/tool-surface-fusion/开工提示词-工具面融合.md)，决策 [`笔记/重写决策台账.md`](./笔记/重写决策台账.md) §13（TF-1–TF-29），契约回填 [`architecture/04-Workbench契约基线.md`](./architecture/04-Workbench契约基线.md) §4.6（已落地）。要点：IDE 壳内罗盘直开 `guide`「开始」标签页（删卡片）、停用 DSH 右栏 `files`/`terminal`/`browser`/`text` 并把开始页按钮改接 IDE Explorer/Terminal/浏览器；DSH 浏览器重写为 Workbench 原生 `BrowserEditorInput`/`BrowserEditorPane`（每标签独立 `<webview>` + 主进程 lease/partition 桥 + `workbench.action.browser.open` 统一入口）；DSH 文件查看器（PDF/Office/Excel/HTML）重写融合进 Workbench 原生编辑器（EditorPane 直接挂 DOM React 子树、数据走 `IFileService`、Office 转换借 DSH Host `officeKit`、`openIdeFile` 统一改道）；独立 Desktop DSH 保留全部原功能（B1）。
- **Overlay 机制优化已冻结（2026-12-21；本批只落文档）；OV-1–OV-5 施工并入 35 号 Phase 4（2026-12-22）**——方案 [`方案/29-Overlay机制优化方案.md`](./方案/29-Overlay机制优化方案.md)，施工提示词已归档 [`archive/overlay-optimization/开工提示词-Overlay机制优化.md`](./archive/overlay-optimization/开工提示词-Overlay机制优化.md)（由 35 号换轨提示词 Phase 4 取代），决策 [`笔记/重写决策台账.md`](./笔记/重写决策台账.md) §14（OV-1–OV-7）。要点：`scripts/dsh-overlay-sync.mjs` 单入口（gen+sync）与 `dsh:overlay:sync`/`dsh:overlay:check`/`dsh:client:rebuild` 脚本；`materialize-dsh-client.mjs` 默认拒绝未同步改动（`--force` 才覆盖）；`gen-client-overlays.mjs` 同步生成 `docs/前端分叉登记.md` 并补全 10 条占位 reason；新增上游升级三方冲突检测 `dsh-client-upgrade.mjs` 与 unified diff 视图 `dsh-client-patch.mjs`；双份源码单源化（OV-6）本轮不做仅留账；不改分叉集合与任何分叉源码。
- **整体架构优化（AO，台账 §15 AO-1–AO-18）已冻结；边界变更 BC-1–BC-3 已拍板（2026-12-22）；部分落地（2026-12-23）：AO-14/15/16（含 configureLocale gate）/AO-18 换轨 1.151.1、AO-17 P0 十一批、AO-17 P1 二十四批、AO-17 P2 LSH 二十一批（headless 执行器 + 保活状态机 + 窗关闭结算 + ide.buffers 快照 + 无窗 UI 自动后台开窗 + 崩溃恢复接线 + 探针；tsserver format-full + .tsx/.js 探针；dispose 封禁与活端口；LSH diagnostics/format 复核 .dshignore）、阶段 4 五批已推送；阶段 2（BC-1 两批已落，`0f2169c0`/`560d2d39`）/阶段 3（BC-2 先测已得结论）待做；长期基线已刷新 `ov-bc1-b`（2026-12-23，windowReadyMs 376 / dshUsableMs 2557）**——方案 [`方案/31-整体架构优化方案.md`](./方案/31-整体架构优化方案.md)，记录 [`方案/32-整体架构优化记录.md`](./方案/32-整体架构优化记录.md)，全量总开工提示词 [`方案/开工提示词-整体架构优化.md`](./方案/开工提示词-整体架构优化.md)，决策 [`笔记/重写决策台账.md`](./笔记/重写决策台账.md) **§15（AO-1–AO-18）**，审计脚本 [`../scripts/dsh-orphan-audit.mjs`](../scripts/dsh-orphan-audit.mjs)。要点：目标函数 = 整体性能提升、资源占用尽可能下降（边界可动）；验收口径 = **整套 DSH-IDE**（DSH 宿主进程树 + Host 插件 + IDE 进程树，去重 PID 工作集求和）；方向目标 = 整套空闲工作集 −25%、IDE ≤ 1.05 GB、Host ≤ 0.55 GB、`windowReady ≤ 500 ms`、`dshUsable ≤ 3000 ms`、整套空闲 CPU ≤ 0.8%、进程数不增、tgz ≤ 31.74 MB 只降不增；BC-1 可施工、BC-2 先测后做、BC-3 按测量闸；Rust 候选 A 级 0 条 / B 级 5 条；弃用源码清单四类（只列不删）；外部更新复核（AO-13）见 §11。**伴随项**：AO-14 DSH 账号登录适配代码已落并提交（`3d2f846f`）；AO-15 主题宿主单一契约已落代码（`5999d83f`，CDP 浅/深待补）；AO-16 界面语言统一已拍板（8 种语言包全带 + 切语言自动重启并恢复窗口 + 语言包版本跟随插件 VS Code 版本）；AO-18 VS Code 上游基线定期同步已拍板（现 1.148.0 → 最新稳定版 1.151.1，语言包版本跟随插件 VS Code 版本；三方合并重放，另立施工轮；方案 §16）；**AO-17 已定稿为 [`方案/33-多窗口与无窗口IDE能力方案.md`](./方案/33-多窗口与无窗口IDE能力方案.md) + 专项子提示词 [`方案/开工提示词-多窗口与无窗口IDE能力.md`](./方案/开工提示词-多窗口与无窗口IDE能力.md)**（P0 多窗口正确性 → P1 模型 B 无窗口核心 → P2 LSH 语言服务宿主；关窗后诊断 / 格式化 / LSP 走 LSH，不做模型 A/C，待施工）。 **2026-12-22 最新拍板**：全项目换轨 Overlay 架构（35 号方案：上游只读 + Overlay 唯一真源 + materialize 生成 `packages/workbench` + `dsh/upstream.lock.json` + CI `patch budget`，VS Code 与 DSH client 统一；先换轨再升 1.151.1）——[`方案/35-上游常青与Overlay架构重构方案.md`](./方案/35-上游常青与Overlay架构重构方案.md) + [`方案/开工提示词-上游常青与Overlay架构重构.md`](./方案/开工提示词-上游常青与Overlay架构重构.md)。**换轨施工中**（branch `overlay-migration`：Phase 0/1 完成、Phase 2/4 推进中；逐批进度 [`方案/36-上游常青与Overlay架构重构记录.md`](./方案/36-上游常青与Overlay架构重构记录.md)）；会话全量纪要 [`笔记/2026-12-22-会话纪要-整体架构优化与上游常青换轨.md`](./笔记/2026-... (line truncated to 2000 chars)

## 权威入口

| 文档 | 作用 |
|---|---|
| [`architecture/01-现状架构.md`](./architecture/01-现状架构.md) | 重写后现状底图（三源码根、进程/通道、测量现状、未闭合项） |
| [`architecture/02-目标架构范式.md`](./architecture/02-目标架构范式.md) | 目标架构范式、分层地图、深度定制边界、N1–N7 命名表 |
| [`architecture/03-骨架与触点.md`](./architecture/03-骨架与触点.md) | 骨架五层/骨架外/连接面、四类接线口、深改三刀落点 |
| [`architecture/04-Workbench契约基线.md`](./architecture/04-Workbench契约基线.md) | **Workbench 契约基线 v1.0**（原 21 号）：C1/C2/C3/C4 契约面、surface 装配、行为变化评审表、机械门禁 |
| [`方案/README.md`](./方案/README.md) | 当前有效方案/记录索引与状态 |
| [`方案/03-补丁台账.md`](./方案/03-补丁台账.md) | 上游基线冻结与补丁登记（持续维护） |
| [`方案/23-整体优化方案.md`](./方案/23-整体优化方案.md) | **整体优化方案真源**（A+B 双轴、6 组基线、8 阶段、预算口径、删除边界、门禁） |
| [`方案/24-整体优化记录.md`](./方案/24-整体优化记录.md) | **整体优化逐阶段记录**（§0 文档整理已执行；阶段 1–8 逐阶段追加；§9 收尾轮真机阻断与未达预算） |
| [`方案/26-布局重构记录.md`](./方案/26-布局重构记录.md) | **布局重构施工记录**：前值 → 后值、A–D 块归属、施工期决策 LY-12–LY-24、证据与门禁、CDP rightbar 审计迭代、重装 freshness；真机手动验收 open |
| [`方案/28-工具面融合记录.md`](./方案/28-工具面融合记录.md) | **工具面融合施工记录**：前值 → 后值、证据、门禁、提交 `5b6003d6`（已落地；真机手动验收 open） |
| [`archive/tool-surface-fusion/27-工具面融合方案.md`](./archive/tool-surface-fusion/27-工具面融合方案.md) | **工具面融合方案（已归档、已落地）**：罗盘直开「开始」页、IDE 壳右栏 `files`/`terminal`/`browser`/`text` 收口、DSH 浏览器原生 Workbench 编辑器重写、DSH 文件查看器代码级融合进 Workbench 编辑器、验收/风险/外部对照 |
| [`archive/tool-surface-fusion/开工提示词-工具面融合.md`](./archive/tool-surface-fusion/开工提示词-工具面融合.md) | **工具面融合施工提示词**（已归档；以台账 §13 与 27 号方案为准） |
| [`方案/29-Overlay机制优化方案.md`](./方案/29-Overlay机制优化方案.md) | **Overlay 机制优化方案真源（已冻结；OV-1–OV-5 由 35 号 Phase 4 施工）**：改动流程合并、materialize 防丢、登记表自动生成、上游升级冲突检测、patch 视图；OV-1–OV-7（§14） |
| [`archive/overlay-optimization/开工提示词-Overlay机制优化.md`](./archive/overlay-optimization/开工提示词-Overlay机制优化.md) | **Overlay 机制优化施工提示词（已归档 2026-12-22）**：OV-1–OV-5 并入 35 号 Phase 4，由换轨提示词统一施工；只作追溯 |
| [`方案/31-整体架构优化方案.md`](./方案/31-整体架构优化方案.md) | **整体架构优化方案真源（AO-1–AO-18；边界 BC-1–BC-3 已拍板；阶段 1/4 已落，阶段 2/3/5 待做）**：目标函数 + 整套 DSH-IDE 验收口径与目标表 + 事实底稿 + 整体 → 局部方案 + 边界变更 BC-1–BC-3（已拍板）+ 跨仓上报 U-1–U-4 + Rust 候选（A 级 0 条 / B 级 5 条）+ 弃用源码清单（四类）+ 5 阶段计划 + §11 外部复核（AO-13）+ §12 AO-14 / §13 AO-15 / §14 AO-16 / §15 AO-17 底稿 / §16 AO-18 |
| [`方案/32-整体架构优化记录.md`](./方案/32-整体架构优化记录.md) | **整体架构优化施工记录**：§1–§12 阶段 1 采样/AO-14/15/16/17/18 底稿；**§13（2026-12-23）续工进展汇总**（AO-16 含 configureLocale gate、AO-17 P0 十一批、AO 阶段 4 五批、AO-18 换轨 1.151.1；未完成项如实列示） |
| [`方案/37-AO-交付报告.md`](./方案/37-AO-交付报告.md) | **AO 交付报告（2026-12-23，部分交付）**：已交付/未完成/待拍板清单 + 用户真机手动验收清单（未代签）、当前指标（tgz 41,381,675 B / overlay patches 530 / 最近整树门禁 ov-final-q（P1 二十四批重建后复跑，**20/20**，recordedAt 2026-12-24T02:32:58Z；记录 36 §101）；此前 ov-final-p（P1 十九批重建后复跑，**20/20**，recordedAt 2026-12-24T02:17:40Z；记录 36 §99）；此前 ov-final-o（P2 二十一批重建后复跑，**20/20**，recordedAt 2026-12-24T02:01:24Z，记录 36 §97）、ov-final-n（P2 二十批重建后复跑，**20/20**，recordedAt 2026-12-24T01:48:29Z，记录 36 §95）、ov-final-m（P1 十八批重建后复跑，**20/20**，recordedAt 2026-12-24T01:34:02Z；记录 36 §93）、ov-final-l（P1 十七批重建后复跑，**20/20**，recordedAt 2026-12-23T16:09:15Z；记录 36 §91；此前 `ov-final-k` **20/20**，P1 十六批重建后复跑，recordedAt 2026-12-23T15:50:45Z，记录 36 §89；十六批前 `ov-final-j` 20/20，记录 36 §87） |
| [`方案/开工提示词-整体架构优化.md`](./方案/开工提示词-整体架构优化.md) | **全量总开工提示词**（可直接转发；覆盖本会话全部拍板：AO-1–AO-18 + AO-14/15/16/17/18 伴随项与建议施工顺序；以台账 §15、31 号、33 号方案为准） |
| [`方案/33-多窗口与无窗口IDE能力方案.md`](./方案/33-多窗口与无窗口IDE能力方案.md) | **AO-17 定稿方案**：多窗口并存 + 关窗后无窗口 IDE 能力（P0 多窗口正确性 / P1 模型 B 无窗口核心 / P2 LSH 语言服务宿主；Q1–Q8 定稿、S1–S6 预算、C1/C4 协议、测试矩阵、风险回退） |
| [`方案/开工提示词-多窗口与无窗口IDE能力.md`](./方案/开工提示词-多窗口与无窗口IDE能力.md) | **AO-17 专项子提示词**（可直接转发；以 33 号方案与台账 §15 AO-17 为准；全量总提示词见 [`方案/开工提示词-整体架构优化.md`](./方案/开工提示词-整体架构优化.md)） |
| [`方案/35-上游常青与Overlay架构重构方案.md`](./方案/35-上游常青与Overlay架构重构方案.md) | **全项目换轨方案（已拍板；施工中：Phase 0/1 完成、Phase 2 进行中）**：上游只读 + Overlay 唯一真源（prune.globs / patches / fork / new-files / transforms）+ materialize 生成 `packages/workbench` + `dsh/upstream.lock.json` + CI `patch budget` + DSH client overlay 统一；Phase 0–5 换轨，再升 1.151.1 |
| [`方案/开工提示词-上游常青与Overlay架构重构.md`](./方案/开工提示词-上游常青与Overlay架构重构.md) | **全项目换轨施工提示词**（续工入口：Phase 2 批次 3 起；以 35 号方案与台账 §15 AO-18 为准） |
| [`方案/36-上游常青与Overlay架构重构记录.md`](./方案/36-上游常青与Overlay架构重构记录.md) | **换轨施工记录（续写至 §101，2026-12-24）**：换轨 1.151.1、AO-15/16/17/18、阶段 4 五批、AO-17 P0 十一批与门禁/实测事实 |
| [`archive/layout-refactor/25-布局重构方案.md`](./archive/layout-refactor/25-布局重构方案.md) | 布局重构方案（已执行；已归档 [`archive/layout-refactor/`](./archive/layout-refactor/)） |
| [`archive/layout-refactor/开工提示词-布局重构.md`](./archive/layout-refactor/开工提示词-布局重构.md) | **布局重构施工提示词**（可直接转发；以台账 §12 与 25 号方案为准，不写步骤） |
| [`笔记/重写决策台账.md`](./笔记/重写决策台账.md) | 决策真源：Q1–Q59（**Q59 产品形态铁律：DSH-IDE 是 DSH 桌面端的一个插件，不可谈判**）+ H1–H27 + WB-Q1–WB-Q31 + **§11 OO-1–OO-26（整体优化 + 收尾轮）** + **§12 LY-1–LY-26（布局重构，已落地）** + **§13 TF-1–TF-29（工具面融合，已落地）** + **§14 OV-1–OV-7（Overlay 机制优化，已冻结、待施工）** + **§15 AO-1–AO-20（整体架构优化，边界已拍板，施工中；AO-18 修订为全项目 Overlay 换轨、AO-19 Rust 轨道入换轨、AO-20 会话纪要与文档整理）** |
| [`笔记/README.md`](./笔记/README.md) | 笔记目录索引（活跃笔记 / 已归档历史笔记） |
| [`笔记/2026-12-22-会话纪要-整体架构优化与上游常青换轨.md`](./笔记/2026-12-22-会话纪要-整体架构优化与上游常青换轨.md) | **2026-12-22 会话全量纪要**：用户原话 → 结论 → 落点索引、通俗论证、外部文献、未决项（非决策真源） |
| [`前端分叉登记.md`](./前端分叉登记.md) | `dsh/client` 分叉 23 包 / 78 文件（67 patch + 7 fork + 4 delete）逐项登记 |
| [`DSH-IDE-台账.md`](./DSH-IDE-台账.md) | 机器生成视图（`node scripts/gen-ledgers.mjs`，勿手改） |
| [`archive/README.md`](./archive/README.md) | 历史归档索引（foundation-phase / host-rewrite / workbench-pre-rewrite / workbench-rewrite / notes-history / pre-rewrite-snapshot） |
| [`../packages/host/README.md`](../packages/host/README.md) / [`../packages/host/LAYERS.md`](../packages/host/LAYERS.md) | Host 插件说明与磁盘层矩阵（同源 `probe-kernel-boundary`） |

## 历史归档（只读）

- **[`archive/overall-optimization/`](./archive/overall-optimization/)**：整体优化已执行完毕的两份施工提示词（原 `开工提示词-整体优化.md` / `开工提示词-整体优化收尾.md`）；方案 23 与记录 24 仍在 [`方案/`](./方案/README.md)。
- **[`archive/overlay-optimization/`](./archive/overlay-optimization/)**：Overlay 机制优化已归档施工提示词（29 号方案本体仍留 `方案/` 作冻结规格，OV-1–OV-5 由 35 号 Phase 4 施工，收口后一并归档）。
- **[`archive/tool-surface-fusion/`](./archive/tool-surface-fusion/)**：工具面融合已归档方案与施工提示词（原 27 号）。
- **[`archive/layout-refactor/`](./archive/layout-refactor/)**：布局重构已归档方案与施工提示词（原 25 号）。
- **[`archive/host-rewrite/`](./archive/host-rewrite/)**：Host 模块全量重写方案与记录（原 18 / 19）。
- **[`archive/workbench-rewrite/`](./archive/workbench-rewrite/)**：Workbench 模块全量重写方案、记录与已执行开工提示词（原 20 / 22 + 5 份提示词）。
- **[`archive/foundation-phase/`](./archive/foundation-phase/)**：地基与框架阶段（W0–W5 + 合规收口）已结束的 31 份方案/记录/提示词。
- **[`archive/workbench-pre-rewrite/`](./archive/workbench-pre-rewrite/)**：Workbench 重写前五份旧真源（形态重构 / 缺陷根因 / known-issues / 编辑器耦合 / 给 DSH 补充能力）。
- **[`archive/notes-history/`](./archive/notes-history/)**：已被现行台账/方案取代的 5 份历史讨论笔记与评估快照。
- **[`archive/pre-rewrite-snapshot/`](./archive/pre-rewrite-snapshot/)**：重写前的 `01-现状架构` 快照。

## 写作要求

1. 涉及 DSH、VS Code、Tauri、Deno、Windows 进程等事实时，优先引用本地源码路径或官方文档 URL；**架构/方案讨论必须以 VS Code、deepseek-harness 的 GitHub 最新代码（默认分支）与 Cursor 最新版本为对照基线**（2026-12-18 加入，见台账硬约束）。默认对标只含 Cursor；2026-12-18 契约讨论按用户要求补充对照 WorkBuddy Code 5.0 的界面布局机制（记录见 04 号契约 §6），属单次指定输入，不改变默认口径。
2. 区分【已确认】【实验事实】【推荐方案】【待确认】，不把助手建议写成用户已拍板。
3. 不把未实测的超时、内存阈值、进程上限和性能提升写成冻结常量。
4. 架构转向时不要删除旧文档；在旧文档头部标注替代关系，并保留可追溯的决策来源（本次旧真源已按此归档）。
5. 文件名使用清晰中文主题或 `YYYY-MM-DD-主题` 格式，避免 `final-final-v3` 式命名。
6. 门禁/状态变更同步更新本索引、[`方案/README.md`](./方案/README.md) 与决策台账，避免多处口径漂移。
- **AO 进度补记（2026-12-22 续）**：AO-15 主题宿主单一契约已落代码（单测/tsc/dsh:quality 绿，CDP 待补）；阶段 1 隔离空载真实 Desktop 基线已测（9 进程 / 1.499 GB / 3,719 句柄 / 1.87% 单核 CPU），connected wholeStack 样本因用户真实 Desktop 与并行负载污染不作验收基线（详见 32 §10）；AO-18 升级脚本试跑 190 冲突已完整回退；随后拍板全项目 Overlay 换轨（35 号），**换轨施工中**（Phase 0/1 完成、Phase 2 批次 1–2 完成，进度见 36）；AO-14/15 已提交（`3d2f846f` / `5999d83f`）。2026-12-22 文档整理轮：会话全量纪要、29 提示词归档、36 补建、35 §11 外部成熟实践对照、各索引/架构状态对齐（台账 AO-19/AO-20）。
- **AO 进度补记（2026-12-23 续）**：AO-17 P1 第二十四批（工作树改动；p1-gap-audit 遗留项——`dshHeadlessCore.ts` 新增 `DshBuffersSnapshot{version:2;byWorkspace}` 与 `normalizeDshBufferWorkspace`/`normalizeDshBuffersSnapshot`/`mergeDshBuffersSnapshot`/`pickDshBuffersSnapshot`，`ports.buffers.read(workspace?)` 与 `ide.buffers` 分支按 `workspaceOf(job)` 读取；`dshMainService.ts` 的 `saveBuffersSnapshot` 按 workspace 合并写 `version:2 byWorkspace` JSON、`readBuffersSnapshot(workspace?)` 取桶；renderer `DSH_BUFFERS_SNAPSHOT_CHANNEL` 载荷附 `workspace` tag；旧裸数组/旧 `{buffers}` 落入 `''` 桶不泄漏给具名 workspace；probe-dsh-headless-core batch24 段全绿，materialize/verify、client tsc、相关探针与 `dsh:quality` exit 0；重建完成，整树门禁 **ov-final-q** **20/20**（recordedAt 2026-12-24T02:32:58Z，记录 36 §101）；tgz **41,381,675 B / 2793 files / sha `9fda4b00…`**（二十四批前 41,381,277 B / `6bdbc84f…`））；AO-17 P1 第十九批（工作树改动；无窗 `searchView` 读 `<ws>/.dshignore` 并以 `parseDshIgnore`/`isDshIgnoredByRules` 过滤 rg 结果，total/files/matches 均基于过滤后结果，batch22 探针全绿；materialize/verify、client tsc、相关探针与 `dsh:quality` exit 0；重建完成，整树门禁 **ov-final-p** **20/20**（recordedAt 2026-12-24T02:17:40Z，记录 36 §99）；tgz **41,381,277 B / 2793 files / sha `6bdbc84f…`**（二十二批前 41,381,133 B / `3fea4063…`））；AO-16 语言统一已落地并实测（locale-mirror/7 语言包 10.82 MB/`--locale`/设置切换 restartForLocale；`workbench.action.configureLocale` IDE 壳 gate 由 overlay patch 902 实现）；AO-17 P0 十一批（窗口注册表 + C1 `/dsh-ide/ide/window(s)`、IDE main 窗口上报、集中派发器 + inbox target/required/workerId、IDE main 唯一 inbox 消费者（`dshCapabilityDispatcher`）、`/launch` 多窗参数 + windowId 回填、per-window auto-context、per-window presence、`--dsh-background` 窗口层消费、同 folder 默认复用聚焦 / `--new-window` 强制第二窗）已推送；AO 阶段 4 五批（非 win32 源码 prune、docpreview chunk 裁剪、57 个未打包扩展 prune、orphan-audit 入 `dsh:quality`、删 dshIdeNls.ts）；overlay `patches 530`；tgz **41,381,075 B / 2793 files**（sha `8eb04e9a…`，P1 十八批后重建；十八批前 41,380,911 B / `e51d4521…`；十七批前 41,380,815 B / `fd463b8e…`；十六批前 41,380,510 B / `2dffdee7…`）；`dsh:quality` 与 8 个相关探针 exit 0、CDP 七审计（2026-12-23）全绿；最近整树门禁 **ov-final-p** **20/20**（P1 十九批重建后复跑，recordedAt 2026-12-24T02:17:40Z，记录 36 §99）；此前 `ov-final-o` 20/20（P2 二十一批重建后复跑，recordedAt 2026-12-24T02:01:24Z，记录 36 §97）、`ov-final-n` 20/20（P2 二十批重建后复跑，recordedAt 2026-12-24T01:48:29Z，记录 36 §95）、`ov-final-m` 20/20（P1 十八批重建后复跑，recordedAt 2026-12-24T01:34:02Z，记录 36 §93）、`ov-final-l` 20/20（P1 十七批重建后复跑，recordedAt 2026-12-23T16:09:15Z，记录 36 §91）、`ov-final-k` **20/20**（P1 十六批重建后复跑，recordedAt 2026-12-23T15:50:45Z，记录 36 §89）；十六批前 `ov-final-j` 20/20（P1 十五批后重建复跑，2026-12-23T14:34:32Z；记录 36 §87；此前 `ov-final-i` 20/20、`ov-final-g` 20/20、`ov-final-h` 18/20 仅台账漂移）。AO-17 P1 第十七批修 `dshBackgroundLifecycle` 30min idle 误 reap（增 `beginWork`/`endWork`/`inFlight` in-flight 引用计数、`DSH_IDE_BACKGROUND_IDLE_MS` 与 `backgroundIdleMinutes`（1–240）配置，headless execute 包裹，探针 batch17 段全绿，重建完成，见记录 36 §90–§91）；第十六批补无窗口 `ide.statPath`（已提交）；第十五批修复达限/放弃未写 lastSurface=desktop、退避窗口内显式退出通知仍重启及 IDE before-quit notifyIde fire-and-forget（低-中风险，暴露面 menu quit/无窗态 quit/Host 已失联）；未完成：expected.exit 丢失本身（IDE before-quit await/flush）、超过 1 s 退避后才到的退出通知无宽限、AO-17 P1 真机 E2E、P2 真机验证；阶段 2（BC-1 两批已落）/阶段 3（BC-2 先测得结论）/阶段 5 长期基线已刷新 `ov-bc1-b` 与报告 37 已建；`html[lang]` 单写、第三方语言插件规则、`contrib/mcp` 删除待拍板；真机手动验收归用户。详见 36 号记录 §88–§92（§91/§93 已补：**20/20**；§92 为十八批，§93 为 `ov-final-m` 20/20）与 32 号记录 §13。