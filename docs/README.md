# DSH-IDE 文档目录

本目录沉淀 DSH-IDE 的架构基线、阶段方案、决策记录与调研笔记，定位对齐 DSH / VS Code 源码仓库的 `docs/`：长期文档描述系统如何构造、为什么这样决策，而不是临时聊天记录。

## 目录约定

```text
docs/
├─ architecture/   # 架构基线、长期子系统设计（01 现状 / 02 目标范式 / 03 骨架与触点 / 04 Workbench 契约基线）
├─ 方案/           # 当前有效方案、记录与补丁台账（README 为方案总索引）
├─ 笔记/           # 决策台账、待实现设计草案、外部调研笔记（README 为笔记索引）
├─ archive/        # 历史归档（foundation-phase / host-rewrite / workbench-pre-rewrite / workbench-rewrite / notes-history / pre-rewrite-snapshot；只读留档）
└─ README.md       # 文档索引与写作约定
```

- **架构文档**回答“系统现在按什么规则工作”；只有确认过的结论写成强约束，未确认项必须标状态。
- **方案文档**回答“这一阶段具体做什么、如何验收”；阶段结束后长期有效结论回写 `architecture/`。
- **笔记文档**保留推理过程和历史上下文；与最新架构/台账冲突时，以最新方案与决策台账为准。
- **归档文档**只用于追溯和对账，不代表现行约束；替代关系写在归档头与 `archive/README.md`。

## 当前状态（2026-12-21）

> **2026-12-22 用户指示：手动真机复验项暂不做（未验证，不代表通过）。** 详见 [`方案/28-工具面融合记录.md`](./方案/28-工具面融合记录.md) §4、[`方案/26-布局重构记录.md`](./方案/26-布局重构记录.md) §5、[`方案/24-整体优化记录.md`](./方案/24-整体优化记录.md) §8.6 与 [`笔记/重写决策台账.md`](./笔记/重写决策台账.md) §13 TF-32。

- **总体模型**：一份交付包（`dsh-ide` tgz，内带 `app/`）+ 两个运行模块（Host 模块 `packages/host`、Workbench 模块 `packages/workbench` + `dsh/client` 分叉区）+ 既有跨模块通道 C1 EditorPeer 控制面 / C2 IDE 命令总线 / C3 DSH 连接面，以及既有 C4 Host→Workbench 桥接门面；命名见 [`architecture/02-目标架构范式.md`](./architecture/02-目标架构范式.md) §7（N1–N7）。重写后的现状底图见 [`architecture/01-现状架构.md`](./architecture/01-现状架构.md)。
- **Host 模块**：H1–H27 全量重写已完成（波 0–波 4 过闸；基线 commit `fe6422ac`；用户手动 UI 验收 open）。方案/记录已归档：[`archive/host-rewrite/`](./archive/host-rewrite/)（原 18 / 19）。
- **Workbench 模块**：阶段 0 + 波 0–波 5 已完成、自动化门禁 18/18 全绿（波 3/4 提交 `e3947393`、波 5 收口 `174cb2fb`、Preview Notice 删除 `a38a41eb`；真机手动验收 open）。方案/记录已归档：[`archive/workbench-rewrite/`](./archive/workbench-rewrite/)（原 20 / 22）；长期契约基线提升为 [`architecture/04-Workbench契约基线.md`](./architecture/04-Workbench契约基线.md)（原 21 号，v1.0 继续有效）。
- **DSH Client 分叉区**：基线 `dsh-v0.3.0-rc.4`=`22a53e17…`；当前 15 包 / 67 文件（56 patch + 7 fork + 4 delete；布局重构后 `ui-sidebar` 转 in-tree）；机器真源 `dsh/ide-overlays/client-overlays.json`，人读表 [`前端分叉登记.md`](./前端分叉登记.md)；混合借用路线（15 in-tree / 37 host，manifest 52 条）与自动改动检测 / Host 版本门禁继续有效。
- **整体优化已完成**（2026-12-20 起，2026-12-21 收口）——真源 [`方案/23-整体优化方案.md`](./方案/23-整体优化方案.md)，逐阶段记录 [`方案/24-整体优化记录.md`](./方案/24-整体优化记录.md)，决策 [`笔记/重写决策台账.md`](./笔记/重写决策台账.md) §11（OO-1–OO-18）。8 阶段（基线固化 → 体积 → 启动与交互时延 → 内存与进程 → token/上下文 → 架构债与工程面 → 全仓文件彻底整理 → 收口）全部完成：tgz 37.73→31.74 MB（−15.9%）、windowReady 2181→1805 ms、auto-context 典型 121→97 tok、最宽 400→180 tok、离线探针 117→~10 s、quality 134→30 s、释放 ~14.6 GB scratch；未达标项（dshUsable 4614 ms>4000、IDE 空闲工作集 1.175 GB>1.12 GB）与真机手动验收如实留账。
- **机器生成视图**：`docs/DSH-IDE-台账.md`（`node scripts/gen-ledgers.mjs`，勿手改）。
- **布局重构已落地**（2026-12-21，提交 `bbd6a432` + `19c2467a`；18/18 门禁 + CDP 四审计绿；真机手动验收 open）——方案 [`archive/layout-refactor/25-布局重构方案.md`](./archive/layout-refactor/25-布局重构方案.md)（已归档），记录 [`方案/26-布局重构记录.md`](./方案/26-布局重构记录.md)，决策 [`笔记/重写决策台账.md`](./笔记/重写决策台账.md) §12（LY-1–LY-26）。DSH 壳（AppFrame）两列 =「对话 ｜ 右列主侧栏（ui-sidebar）」，右侧栏（ui-sidebar-right）离开 AuxBar、重做为 Workbench 编辑器标签页（每 kind 一个 `dsh-sidebar://rightbar/<kind>`）；页头角落入口按钮改绑主侧栏、罗盘 `StartLauncherButton` 注册为右侧栏引导页入口；`rightbar` surface 默认 enabled+editorTab。
- **工具面融合已落地（2026-12-21，提交 `5b6003d6`，记录 [`方案/28-工具面融合记录.md`](./方案/28-工具面融合记录.md)）**——方案已归档 [`archive/tool-surface-fusion/27-工具面融合方案.md`](./archive/tool-surface-fusion/27-工具面融合方案.md)，施工提示词 [`archive/tool-surface-fusion/开工提示词-工具面融合.md`](./archive/tool-surface-fusion/开工提示词-工具面融合.md)，决策 [`笔记/重写决策台账.md`](./笔记/重写决策台账.md) §13（TF-1–TF-29），契约回填 [`architecture/04-Workbench契约基线.md`](./architecture/04-Workbench契约基线.md) §4.6（已落地）。要点：IDE 壳内罗盘直开 `guide`「开始」标签页（删卡片）、停用 DSH 右栏 `files`/`terminal`/`browser`/`text` 并把开始页按钮改接 IDE Explorer/Terminal/浏览器；DSH 浏览器重写为 Workbench 原生 `BrowserEditorInput`/`BrowserEditorPane`（每标签独立 `<webview>` + 主进程 lease/partition 桥 + `workbench.action.browser.open` 统一入口）；DSH 文件查看器（PDF/Office/Excel/HTML）重写融合进 Workbench 原生编辑器（EditorPane 直接挂 DOM React 子树、数据走 `IFileService`、Office 转换借 DSH Host `officeKit`、`openIdeFile` 统一改道）；独立 Desktop DSH 保留全部原功能（B1）。
- **Overlay 机制优化已冻结、待施工（2026-12-21；本批只落文档，未改代码）**——方案 [`方案/29-Overlay机制优化方案.md`](./方案/29-Overlay机制优化方案.md)，施工提示词 [`方案/开工提示词-Overlay机制优化.md`](./方案/开工提示词-Overlay机制优化.md)，决策 [`笔记/重写决策台账.md`](./笔记/重写决策台账.md) §14（OV-1–OV-7）。要点：`scripts/dsh-overlay-sync.mjs` 单入口（gen+sync）与 `dsh:overlay:sync`/`dsh:overlay:check`/`dsh:client:rebuild` 脚本；`materialize-dsh-client.mjs` 默认拒绝未同步改动（`--force` 才覆盖）；`gen-client-overlays.mjs` 同步生成 `docs/前端分叉登记.md` 并补全 10 条占位 reason；新增上游升级三方冲突检测 `dsh-client-upgrade.mjs` 与 unified diff 视图 `dsh-client-patch.mjs`；双份源码单源化（OV-6）本轮不做仅留账；不改分叉集合与任何分叉源码。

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
| [`方案/开工提示词-整体优化.md`](./方案/开工提示词-整体优化.md) | **整体优化施工提示词**（可直接转发；不写步骤，以 docs 为准） |
| [`方案/开工提示词-整体优化收尾.md`](./方案/开工提示词-整体优化收尾.md) | **整体优化收尾施工提示词**（已执行 2026-12-21；P0-1 修复、P0-2 归属见 24 §9） |
| [`方案/26-布局重构记录.md`](./方案/26-布局重构记录.md) | **布局重构施工记录**：前值 → 后值、A–D 块归属、施工期决策 LY-12–LY-24、证据与门禁、CDP rightbar 审计迭代、重装 freshness；真机手动验收 open |
| [`archive/tool-surface-fusion/27-工具面融合方案.md`](./archive/tool-surface-fusion/27-工具面融合方案.md) | **工具面融合方案（已归档、已落地）**：罗盘直开「开始」页、IDE 壳右栏 `files`/`terminal`/`browser`/`text` 收口、DSH 浏览器原生 Workbench 编辑器重写、DSH 文件查看器代码级融合进 Workbench 编辑器、验收/风险/外部对照 |
| [`archive/tool-surface-fusion/开工提示词-工具面融合.md`](./archive/tool-surface-fusion/开工提示词-工具面融合.md) | **工具面融合施工提示词**（已归档；以台账 §13 与 27 号方案为准） |
| [`方案/29-Overlay机制优化方案.md`](./方案/29-Overlay机制优化方案.md) | **Overlay 机制优化方案真源（已冻结、待施工）**：改动流程合并、materialize 防丢、登记表自动生成、上游升级冲突检测、patch 视图；OV-1–OV-7（§14） |
| [`方案/开工提示词-Overlay机制优化.md`](./方案/开工提示词-Overlay机制优化.md) | **Overlay 机制优化施工提示词**（可直接转发；以台账 §14 与 29 号方案为准，不写步骤） |
| [`archive/layout-refactor/25-布局重构方案.md`](./archive/layout-refactor/25-布局重构方案.md) | 布局重构方案（已执行；已归档 [`archive/layout-refactor/`](./archive/layout-refactor/)） |
| [`archive/layout-refactor/开工提示词-布局重构.md`](./archive/layout-refactor/开工提示词-布局重构.md) | **布局重构施工提示词**（可直接转发；以台账 §12 与 25 号方案为准，不写步骤） |
| [`笔记/重写决策台账.md`](./笔记/重写决策台账.md) | 决策真源：Q1–Q58 + H1–H27 + WB-Q1–WB-Q31 + **§11 OO-1–OO-26（整体优化 + 收尾轮）** + **§12 LY-1–LY-26（布局重构，已落地）** + **§13 TF-1–TF-29（工具面融合，已落地）** + **§14 OV-1–OV-7（Overlay 机制优化，已冻结、待施工）** |
| [`笔记/README.md`](./笔记/README.md) | 笔记目录索引（活跃笔记 / 已归档历史笔记） |
| [`前端分叉登记.md`](./前端分叉登记.md) | `dsh/client` 分叉 15 包 / 67 文件逐项登记 |
| [`DSH-IDE-台账.md`](./DSH-IDE-台账.md) | 机器生成视图（`node scripts/gen-ledgers.mjs`，勿手改） |
| [`archive/README.md`](./archive/README.md) | 历史归档索引（foundation-phase / host-rewrite / workbench-pre-rewrite / workbench-rewrite / notes-history / pre-rewrite-snapshot） |
| [`../packages/host/README.md`](../packages/host/README.md) / [`../packages/host/LAYERS.md`](../packages/host/LAYERS.md) | Host 插件说明与磁盘层矩阵（同源 `probe-kernel-boundary`） |

## 历史归档（只读）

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