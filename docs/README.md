# DSH-IDE 文档目录

本目录沉淀 DSH-IDE 的架构基线、阶段方案、决策记录与调研笔记，定位对齐 DSH / VS Code 源码仓库的 `docs/`：长期文档描述系统如何构造、为什么这样决策，而不是临时聊天记录。

## 目录约定

```text
docs/
├─ architecture/   # 架构基线、长期子系统设计（01 现状 / 02 目标范式 / 03 骨架与触点）
├─ 方案/           # 当前有效方案、开工提示词、补丁台账（README 为方案总索引）
├─ 笔记/           # 决策台账、待实现设计草案、外部调研笔记（README 为笔记索引）
├─ archive/        # 历史归档（foundation-phase / workbench-pre-rewrite / notes-history；只读留档）
└─ README.md       # 文档索引与写作约定
```

- **架构文档**回答“系统现在按什么规则工作”；只有确认过的结论写成强约束，未确认项必须标状态。
- **方案文档**回答“这一阶段具体做什么、如何验收”；阶段结束后长期有效结论回写 `architecture/`。
- **笔记文档**保留推理过程和历史上下文；与最新架构/台账冲突时，以最新方案与决策台账为准。
- **归档文档**只用于追溯和对账，不代表现行约束；替代关系写在归档头与 `archive/README.md`。

## 当前状态（2026-12-20）

- **总体模型**：一份交付包（`dsh-ide` tgz，内带 `app/`）+ 两个运行模块（Host 模块 `packages/host`、Workbench 模块 `packages/workbench` + `dsh/client` 分叉区）+ 既有跨模块通道 C1 EditorPeer 控制面 / C2 IDE 命令总线 / C3 DSH 连接面，以及分阶段登记的 C4 Host→Workbench 桥接门面；命名见 [`architecture/02-目标架构范式.md`](./architecture/02-目标架构范式.md) §7（N1–N7）。
- **Host 模块**：H1–H27 全量重写已定案并执行（波 0–波 4 全过闸：`dsh:probe-plugin` 109×2、`dsh:quality` 绿、`build-host --check` 68 files、host tsc 0 error、隔离真 Host 真机验收 `ok=true`）；方案 [`方案/18-Host模块全量重写优化方案.md`](./方案/18-Host模块全量重写优化方案.md)，记录 [`方案/19-Host模块全量重写记录.md`](./方案/19-Host模块全量重写记录.md)。**基线 commit `fe6422ac`（2026-12-20）；用户手动真机 UI 验收未做。**
- **Workbench 模块**：重写方案已定稿 [`方案/20-Workbench模块全量重写方案.md`](./方案/20-Workbench模块全量重写方案.md)（WB-Q1–WB-Q31），契约基线 [`方案/21-Workbench契约基线.md`](./方案/21-Workbench契约基线.md) 已确认 **v1.0**；阶段 0、波 0、波 1、波 2、波 3、波 4 已完成、自动化门禁全绿（波 3：四 surface 独立化与生命周期 dispose、M5 30/40/50 迁入 Workbench canonical 模块并在 catalog 构建期嵌入、构建期路由对账、17/17 门禁、连接态 3 轮性能实测；波 4：编辑器 AI 表面收敛与统一 dsh.addToSession、选区单引用、退场 Inline Edit 浮窗/终端 Cmd+K、DEF-24/25/27/30/31 根治、typed 错误码、上传钩生命周期、3 项单变量性能优化、18/18 门禁）；波 4 未 commit、真机手动验收 open；波 5 未开工，停上等用户明确放行波 5。记录见 [`方案/22-Workbench模块全量重写记录.md`](./方案/22-Workbench模块全量重写记录.md)。基线 commit `fe6422ac`（2026-12-20）。

- **DSH Client 分叉区**：基线 `dsh-v0.3.0-rc.4`=`22a53e17…`；当前 13 包 / 47 文件（41 patch + 6 fork；波 2 后），机器真源 `dsh/ide-overlays/client-overlays.json`，人读表 [`前端分叉登记.md`](./前端分叉登记.md)；混合借用路线：改动包 `in-tree` 不借宿主、未改包 `host` 借宿主（当前 manifest 52 条：13 in-tree / 39 host）；自动改动检测与不打包门禁（WB-Q20）、Host 版本门禁（WB-Q21，D1 `acceptedReleaseBuildIds`）已实施；官方 build id 证据见 `dsh/client/RELEASE-PROVENANCE.json`（dev-only，不打包）。
- **旧真源归档**：五份 Workbench 重写前旧真源（形态重构 M0–M6 / 缺陷根因清单 33 个 `IDE-DEF-*` / known-issues / 编辑器耦合 / 给DSH补充能力）已恢复并只读归档到 [`archive/workbench-pre-rewrite/`](./archive/workbench-pre-rewrite/)，说明见 [`archive/README.md`](./archive/README.md)；逐条对账已在 Workbench 波 0 完成并回填 20 号方案 §4.1（逐条表 `.build/wave0/reconcile/reconciliation.md`）。
- **地基阶段历史（已归档）**：W0–W5 + 合规收口工程项已完成；原 `方案/01`–`17` 中除持续维护的 [`方案/03-补丁台账.md`](./方案/03-补丁台账.md) 外，方案/记录与全部已执行开工提示词共 31 份已迁至 [`archive/foundation-phase/`](./archive/foundation-phase/)，索引见 [`archive/README.md`](./archive/README.md)；`docs/方案/` 只保留当前有效文档（03 / 18 / 19 / 20 / 21 / Workbench 提示词含阶段 0 续工；22 记录首节写契约落地、开工后追加）。Host 全量重写在其上继续。未 git commit 的当前工作树包含 Host 重写与文档整理，`git commit` 仅在用户明确要求时执行。

## 权威入口

| 文档 | 作用 |
|---|---|
| [`architecture/01-现状架构.md`](./architecture/01-现状架构.md) | 现状架构基线（重写前快照 + W2 后补注） |
| [`architecture/02-目标架构范式.md`](./architecture/02-目标架构范式.md) | 目标架构范式、分层地图、深度定制边界、N1–N7 命名表 |
| [`architecture/03-骨架与触点.md`](./architecture/03-骨架与触点.md) | 骨架五层/骨架外/连接面、四类接线口、深改三刀落点 |
| [`方案/README.md`](./方案/README.md) | 当前有效方案/提示词/补丁台账索引与状态 |
| [`方案/03-补丁台账.md`](./方案/03-补丁台账.md) | 上游基线冻结与补丁登记（持续维护） |
| [`笔记/重写决策台账.md`](./笔记/重写决策台账.md) | 决策真源：旧 Q1–Q58（Host/地基）+ **WB-Q1–WB-Q31（Workbench）** |
| [`方案/18-Host模块全量重写优化方案.md`](./方案/18-Host模块全量重写优化方案.md) | Host 模块重写方案（H1–H27，已执行） |
| [`方案/19-Host模块全量重写记录.md`](./方案/19-Host模块全量重写记录.md) | Host 模块波 0–波 4 逐波记录与证据路径 |
| [`方案/20-Workbench模块全量重写方案.md`](./方案/20-Workbench模块全量重写方案.md) | **Workbench 重写方案真源**（含检测与核对登记册 §4） |
| [`方案/21-Workbench契约基线.md`](./方案/21-Workbench契约基线.md) | **Workbench 契约基线已确认 v1.0**（跨模块契约、surface 装配、行为变化评审表、机械门禁、Q1–Q8 确认记录） |
| [`方案/22-Workbench模块全量重写记录.md`](./方案/22-Workbench模块全量重写记录.md) | **Workbench 施工记录**：§0 阶段 0、波 0/1/2/3/4 已完成（波 3/4 自动化门禁全绿、未 commit）；波 4 真机手动验收 open；波 5 待用户放行 |
| [`方案/开工提示词-Workbench模块全量重写.md`](./方案/开工提示词-Workbench模块全量重写.md) | Workbench 早期总施工提示词（历史口径；现行执行以波 0/1/2 记录与波 3 前置收口提示词为准） |
| [`方案/开工提示词-Workbench阶段0续工.md`](./方案/开工提示词-Workbench阶段0续工.md) | 阶段 0 续工提示词（已完成，留作历史执行记录） |
| [`方案/开工提示词-Workbench波0.md`](./方案/开工提示词-Workbench波0.md) | 波 0 开工提示词（已完成，22 号 §1.4） |
| [`方案/开工提示词-Workbench波1至波5.md`](./方案/开工提示词-Workbench波1至波5.md) | 波 1–波 5 产品重写总施工提示词；默认逐波停下等用户放行，不构成链式开工授权 |
| [`方案/开工提示词-Workbench波3前置收口.md`](./方案/开工提示词-Workbench波3前置收口.md) | 波 3 前置收口提示词：基线清单、门禁复核、性能基线、回归探针、旧布局核验、C4 现状登记；已执行（记录见 22） |
| [`笔记/README.md`](./笔记/README.md) | 笔记目录索引（活跃笔记 / 已归档历史笔记） |
| [`前端分叉登记.md`](./前端分叉登记.md) | `dsh/client` 分叉 13 包 / 47 文件逐项登记 |
| [`DSH-IDE-台账.md`](./DSH-IDE-台账.md) | 机器生成视图（`node scripts/gen-ledgers.mjs`，勿手改） |
| [`archive/README.md`](./archive/README.md) | 历史归档来源、替代关系与对账落点（foundation-phase / workbench-pre-rewrite / notes-history） |
| [`../packages/host/README.md`](../packages/host/README.md) / [`../packages/host/LAYERS.md`](../packages/host/LAYERS.md) | Host 插件说明与磁盘层矩阵（同源 `probe-kernel-boundary`） |

## 历史笔记与旧文档

- 历史笔记（2026-12-18 统一迁入 [`archive/notes-history/`](./archive/notes-history/)，头部已标被台账/现行方案取代，仅追溯）：[插件形态与薄 AI 层边界](./archive/notes-history/重写方向-插件形态与薄AI层边界.md)、[2026-12-15 Electron B 模型会话收口](./archive/notes-history/2026-12-15-Electron-B模型会话收口.md)、[2026-12-15 Tauri + Deno 地基转向讨论记录](./archive/notes-history/2026-12-15-Tauri-Deno地基转向讨论记录.md)、[2026-12-16 W2 后深改方向讨论记录](./archive/notes-history/2026-12-16-W2后深改方向讨论记录.md)、[2026-12-18 Host 模块优化空间评估](./archive/notes-history/2026-12-18-Host模块优化空间评估.md)。
- 活跃笔记（保留在 `docs/笔记/`）：决策台账、待实现 `/debug` 设计草案、BaoCode 与 dsh-gufa-code 两份外部调研笔记，索引见 [`笔记/README.md`](./笔记/README.md)。
- 其余旧方案/旧脚手架文档已在历史清理中删除；需要追溯时查 git 历史或归档目录。旧五份 Workbench 真源以归档形式保留；地基阶段已结束的方案/记录/提示词以 `archive/foundation-phase/` 保留。

## 写作要求

1. 涉及 DSH、VS Code、Tauri、Deno、Windows 进程等事实时，优先引用本地源码路径或官方文档 URL；**架构/方案讨论必须以 VS Code、deepseek-harness 的 GitHub 最新代码（默认分支）与 Cursor 最新版本为对照基线**（2026-12-18 加入，见台账硬约束）。默认对标只含 Cursor；2026-12-18 契约讨论按用户要求补充对照 WorkBuddy Code 5.0 的界面布局机制（记录见 21 号契约 §6），属单次指定输入，不改变默认口径。
2. 区分【已确认】【实验事实】【推荐方案】【待确认】，不把助手建议写成用户已拍板。
3. 不把未实测的超时、内存阈值、进程上限和性能提升写成冻结常量。
4. 架构转向时不要删除旧文档；在旧文档头部标注替代关系，并保留可追溯的决策来源（本次旧真源已按此归档）。
5. 文件名使用清晰中文主题或 `YYYY-MM-DD-主题` 格式，避免 `final-final-v3` 式命名。
6. 门禁/状态变更同步更新本索引、[`方案/README.md`](./方案/README.md) 与决策台账，避免多处口径漂移。