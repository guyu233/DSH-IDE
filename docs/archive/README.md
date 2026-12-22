# 文档归档

本目录保存已被现行方案/台账取代或阶段已结束的历史文档，只用于追溯和逐条对账，**不作为现行约束**。现行真源入口见 [`../README.md`](../README.md)、[`../方案/README.md`](../方案/README.md)。

## overlay-optimization/

2026-12-22 整理：全项目换轨 Overlay 架构（35 号方案）拍板后，29 号 Overlay 机制优化的 OV-1–OV-5 施工并入 [`../方案/35-上游常青与Overlay架构重构方案.md`](../方案/35-上游常青与Overlay架构重构方案.md) **Phase 4** 统一执行，原独立施工提示词迁入本目录并加归档头；**29 号方案本体仍留在 `docs/方案/` 作冻结规格真源**，待 Phase 4 收口后按 OV-7 一并归档（记录编号 30 仍预留）。

| 文件 | 说明 |
|---|---|
| [`开工提示词-Overlay机制优化.md`](./overlay-optimization/开工提示词-Overlay机制优化.md) | Overlay 机制优化施工提示词（已被 35 号换轨提示词 Phase 4 取代；只作追溯） |

## overall-optimization/

2026-12-22 整理：整体优化（阶段 1–8 + 收尾轮）已于 2026-12-21 完成并收口（见 [`../方案/24-整体优化记录.md`](../方案/24-整体优化记录.md) §9）；原 `docs/方案/` 中两份已执行施工提示词迁入本目录并加归档头，方案真源 [`../方案/23-整体优化方案.md`](../方案/23-整体优化方案.md) 与施工记录 [`../方案/24-整体优化记录.md`](../方案/24-整体优化记录.md) 留在现行目录供引用。

| 文件 | 说明 |
|---|---|
| [`开工提示词-整体优化.md`](./overall-optimization/开工提示词-整体优化.md) | 整体优化总施工提示词（已执行完毕；历史入口） |
| [`开工提示词-整体优化收尾.md`](./overall-optimization/开工提示词-整体优化收尾.md) | 整体优化收尾施工提示词（已执行，2026-12-21 收尾轮） |

## tool-surface-fusion/

2026-12-21 整理：工具面融合（TF-1–TF-26，台账 §13）已落地（提交 `5b6003d6`；18/18 门禁 + CDP 六审计绿；真机手动验收 open）。原 `docs/方案/` 的 27 号方案与开工提示词迁入本目录并加归档头；施工记录留在现行目录 [`../方案/28-工具面融合记录.md`](../方案/28-工具面融合记录.md)，决策真源为台账 §13，契约回填 04 §4.6。

| 文件 | 说明 |
|---|---|
| [`27-工具面融合方案.md`](./tool-surface-fusion/27-工具面融合方案.md) | 工具面融合方案（已执行；目标形态、现状锚点、施工范围 A–E、验收、文档回写、风险） |
| [`开工提示词-工具面融合.md`](./tool-surface-fusion/开工提示词-工具面融合.md) | 工具面融合施工提示词（已执行） |

## layout-refactor/

2026-12-21 整理：布局重构（LY-1–LY-11，台账 §12）已落地（提交 `bbd6a432` + `19c2467a`；18/18 门禁 + CDP 四审计绿；真机手动验收 open）。原 `docs/方案/` 的 25 号方案与开工提示词迁入本目录并加归档头；施工记录留在现行目录 [`../方案/26-布局重构记录.md`](../方案/26-布局重构记录.md)，决策真源为台账 §12（LY-1–LY-24）。

| 文件 | 说明 |
|---|---|
| [`25-布局重构方案.md`](./layout-refactor/25-布局重构方案.md) | 布局重构方案（已执行；目标形态、现状锚点、施工范围 A–D、验收、文档回写、风险） |
| [`开工提示词-布局重构.md`](./layout-refactor/开工提示词-布局重构.md) | 布局重构施工提示词（已执行） |

## host-rewrite/

2026-12-20 整理：Host 模块全量重写已执行完毕（波 0–波 4 过闸，基线 commit `fe6422ac`；用户手动 UI 验收 open），原 `docs/方案/` 中的方案与记录（原 18 / 19）迁入本目录，统一加归档头，正文保留历史事实；文内相对链接按原位置保留，可能指向已迁移文档。现行 Host 说明见 [`../../packages/host/README.md`](../../packages/host/README.md) / [`../../packages/host/LAYERS.md`](../../packages/host/LAYERS.md)；在办方案见 [`../方案/23-整体优化方案.md`](../方案/23-整体优化方案.md)。

| 文件 | 说明 |
|---|---|
| [`18-Host模块全量重写优化方案.md`](./host-rewrite/18-Host模块全量重写优化方案.md) | Host 模块全量重写优化方案（H1–H27 定案） |
| [`19-Host模块全量重写记录.md`](./host-rewrite/19-Host模块全量重写记录.md) | Host 模块波 0–波 4 逐波记录 |

## workbench-rewrite/

2026-12-20 整理：Workbench 重写阶段 0 与波 0–波 5 已全部完成（自动化门禁 18/18 全绿；真机手动验收 open），原 `docs/方案/` 中的方案、记录与 5 份已执行开工提示词迁入本目录，统一加归档头，正文保留历史事实；仅作追溯，不作现行约束。**长期有效契约已提升为 [`../architecture/04-Workbench契约基线.md`](../architecture/04-Workbench契约基线.md)（原 21 号，v1.0 继续有效）**；在办方案见 [`../方案/23-整体优化方案.md`](../方案/23-整体优化方案.md)。

| 文件 | 说明 |
|---|---|
| [`20-Workbench模块全量重写方案.md`](./workbench-rewrite/20-Workbench模块全量重写方案.md) | Workbench 模块全量重写方案（WB-Q1–WB-Q31；检测与核对登记册 §4） |
| [`22-Workbench模块全量重写记录.md`](./workbench-rewrite/22-Workbench模块全量重写记录.md) | Workbench 阶段 0 + 波 0–波 5 逐阶段/逐波记录 |
| [`开工提示词-Workbench模块全量重写.md`](./workbench-rewrite/开工提示词-Workbench模块全量重写.md) | Workbench 早期总施工提示词（历史口径） |
| [`开工提示词-Workbench阶段0续工.md`](./workbench-rewrite/开工提示词-Workbench阶段0续工.md) | 阶段 0 续工提示词 |
| [`开工提示词-Workbench波0.md`](./workbench-rewrite/开工提示词-Workbench波0.md) | 波 0 开工提示词 |
| [`开工提示词-Workbench波1至波5.md`](./workbench-rewrite/开工提示词-Workbench波1至波5.md) | 波 1–波 5 总施工提示词 |
| [`开工提示词-Workbench波3前置收口.md`](./workbench-rewrite/开工提示词-Workbench波3前置收口.md) | 波 3 前置收口提示词 |

## pre-rewrite-snapshot/

2026-12-20 整理：原 `docs/architecture/01-现状架构.md`（重写前快照，仅 W2/W4 后补注）已被重写后的 [`../architecture/01-现状架构.md`](../architecture/01-现状架构.md) 取代，迁入本目录只读追溯。

| 文件 | 说明 |
|---|---|
| [`01-现状架构.md`](./pre-rewrite-snapshot/01-现状架构.md) | Host/Workbench 重写前的现状架构基线（历史快照） |

## foundation-phase/

2026-12-18 整理：地基与框架阶段（W0–W5 + 合规收口）已完成、Host 模块重写也已过闸，原 `docs/方案/` 中 31 份已完成/历史文档迁入本目录，统一加归档头，正文保留历史事实；文内相对链接按原位置保留，可能指向已迁移文档。`docs/方案/03-补丁台账.md` 因持续维护留在原目录。

| 分组 | 文件 | 说明 |
|---|---|---|
| 总体方案 | [`01-总体落地方案.md`](./foundation-phase/01-总体落地方案.md) | W0–W5 地基总体落地方案（已由 `docs/architecture/` 与 Workbench 方案承接当前口径） |
| 阶段核实/设计 | [`02-W0核实闸结论.md`](./foundation-phase/02-W0核实闸结论.md)、[`08-W3桥总线设计.md`](./foundation-phase/08-W3桥总线设计.md)、[`10-W4内核与适配器设计.md`](./foundation-phase/10-W4内核与适配器设计.md) | W0 核实闸、W3 桥总线设计冻结、W4 内核与适配器设计冻结 |
| 阶段记录 | [`04-W1-命名目录记录.md`](./foundation-phase/04-W1-命名目录记录.md)、[`05-W2前拨乱反正记录.md`](./foundation-phase/05-W2前拨乱反正记录.md)、[`06-W2进程归属记录.md`](./foundation-phase/06-W2进程归属记录.md)、[`07-W2.5地基装配根记录.md`](./foundation-phase/07-W2.5地基装配根记录.md)、[`09-W3桥总线记录.md`](./foundation-phase/09-W3桥总线记录.md)、[`11-W4.1内核与适配器记录.md`](./foundation-phase/11-W4.1内核与适配器记录.md)、[`12-W4收尾记录.md`](./foundation-phase/12-W4收尾记录.md)、[`13-W5清理与裁剪盘点.md`](./foundation-phase/13-W5清理与裁剪盘点.md)、[`14-W5清理与裁剪记录.md`](./foundation-phase/14-W5清理与裁剪记录.md)、[`15-W5旧脚手架删除白名单.md`](./foundation-phase/15-W5旧脚手架删除白名单.md)、[`16-W5.2执行记录.md`](./foundation-phase/16-W5.2执行记录.md)、[`17-合规收口记录.md`](./foundation-phase/17-合规收口记录.md) | W1–W5、合规收口的逐波施工记录与白名单（历史事实） |
| 已执行开工提示词 | [`开工提示词.md`](./foundation-phase/开工提示词.md)、[`开工提示词-W2前收尾.md`](./foundation-phase/开工提示词-W2前收尾.md)、[`开工提示词-W2进程归属.md`](./foundation-phase/开工提示词-W2进程归属.md)、[`开工提示词-W2.5地基装配根.md`](./foundation-phase/开工提示词-W2.5地基装配根.md)、[`开工提示词-W2.5续工.md`](./foundation-phase/开工提示词-W2.5续工.md)、[`开工提示词-W2.5闸门收口.md`](./foundation-phase/开工提示词-W2.5闸门收口.md)、[`开工提示词-W3桥总线.md`](./foundation-phase/开工提示词-W3桥总线.md)、[`开工提示词-W4.0设计冻结.md`](./foundation-phase/开工提示词-W4.0设计冻结.md)、[`开工提示词-W4.1内核与适配器.md`](./foundation-phase/开工提示词-W4.1内核与适配器.md)、[`开工提示词-W4.2至W4.7收尾.md`](./foundation-phase/开工提示词-W4.2至W4.7收尾.md)、[`开工提示词-W5.0盘点与白名单.md`](./foundation-phase/开工提示词-W5.0盘点与白名单.md)、[`开工提示词-W5.1至W5收口.md`](./foundation-phase/开工提示词-W5.1至W5收口.md)、[`开工提示词-W5最终收尾与W5.2前置.md`](./foundation-phase/开工提示词-W5最终收尾与W5.2前置.md)、[`开工提示词-合规收口与地基框架阶段收尾.md`](./foundation-phase/开工提示词-合规收口与地基框架阶段收尾.md)、[`开工提示词-Host模块全量重写优化.md`](./foundation-phase/开工提示词-Host模块全量重写优化.md) | 各波次已执行完的施工交接稿（保留原文，不再作为施工入口） |

> 原 Host 方案/记录见 [`host-rewrite/`](./host-rewrite/)；原 Workbench 方案/记录见 [`workbench-rewrite/`](./workbench-rewrite/)；现行入口见 [`../README.md`](../README.md)。

## workbench-pre-rewrite/

2026-12-18 整理：将提交 `629d32b6^` 中的五份 Workbench 重写前旧真源恢复到本目录，作为原 20 号方案（[`workbench-rewrite/20-Workbench模块全量重写方案.md`](./workbench-rewrite/20-Workbench模块全量重写方案.md)）波 0 逐条对账的输入：

| 文件 | 原用途 | 对账落点（原 20 号方案） |
|---|---|---|
| [`DSH-IDE-形态重构-Cursor对齐.md`](./workbench-pre-rewrite/DSH-IDE-形态重构-Cursor对齐.md) | M0–M6 形态重构程序、M↔G 映射、§0.3 壳所有权规则 | §4.1 归档对账登记；WB-Q5/Q11/Q12 已修订壳所有权规则 |
| [`DSH-IDE-缺陷根因清单.md`](./workbench-pre-rewrite/DSH-IDE-缺陷根因清单.md) | `IDE-DEF-*` 缺陷根因清单（33 项，编号 01–34） | §4.1 / §4.3 逐条归波与断言登记 |
| [`known-issues.md`](./workbench-pre-rewrite/known-issues.md) | `WI-*` / `DSH-*` 问题登记册 | §4.1 逐条对账清单 |
| [`DSH-IDE-编辑器耦合.md`](./workbench-pre-rewrite/DSH-IDE-编辑器耦合.md) | 编辑器↔DSH 耦合、编辑器 AI 两槽、only G table | §4.1 / §4.3 对账与验收登记 |
| [`DSH-IDE-给DSH补充能力.md`](./workbench-pre-rewrite/DSH-IDE-给DSH补充能力.md) | 能力通道台账（HOST-TOOL / IDE-CAP / DROP） | §4.1 对账与能力通道检测登记 |

> 归档文件仅加统一归档头，正文未改写；文内相对链接按导出时点保留，可能指向已被迁移/删除的旧文档。

## notes-history/

2026-12-18 整理：将已被现行决策台账/架构/方案取代的 5 份历史讨论笔记与评估快照从 `docs/笔记/` 迁入本目录（统一加归档头，只读追溯，不作为施工依据）：

| 文件 | 原用途 | 当前真源 / 替代 |
|---|---|---|
| [`重写方向-插件形态与薄AI层边界.md`](./notes-history/重写方向-插件形态与薄AI层边界.md) | 2026-12-14 讨论笔记（D1–D24） | [`重写决策台账.md`](../笔记/重写决策台账.md)、[`02-目标架构范式.md`](../architecture/02-目标架构范式.md) |
| [`2026-12-15-Electron-B模型会话收口.md`](./notes-history/2026-12-15-Electron-B模型会话收口.md) | 2026-12-15 会话收口（B 模型旧结论） | 台账 Q8/Q13/Q19–Q23（DSH 自足、无常驻守护、插件生命周期回收） |
| [`2026-12-15-Tauri-Deno地基转向讨论记录.md`](./notes-history/2026-12-15-Tauri-Deno地基转向讨论记录.md) | 2026-12-15 Tauri + Deno 转向讨论 | 台账 Q25/Q26（借本机 DSH Electron/Node，Rust 走 NAPI）；02 目标架构范式 |
| [`2026-12-16-W2后深改方向讨论记录.md`](./notes-history/2026-12-16-W2后深改方向讨论记录.md) | 2026-12-16 W2 后深改过程笔记 | 台账 Q46–Q50、[`03-骨架与触点.md`](../architecture/03-骨架与触点.md) |
| [`2026-12-18-Host模块优化空间评估.md`](./notes-history/2026-12-18-Host模块优化空间评估.md) | 2026-12-18 Host 优化评估快照（R1–R4） | 台账 H1–H27、[`host-rewrite/18-Host模块全量重写优化方案.md`](./host-rewrite/18-Host模块全量重写优化方案.md)、[`host-rewrite/19-Host模块全量重写记录.md`](./host-rewrite/19-Host模块全量重写记录.md) |

> 活跃笔记（仍保留在 `docs/笔记/`）见 [`../笔记/README.md`](../笔记/README.md)。