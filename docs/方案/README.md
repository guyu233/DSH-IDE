# 方案目录

> 本目录只放**当前有效、仍会被引用或继续维护的方案、施工提示词与记录**。已结束阶段的历史方案/记录/提示词统一归档到 [`../archive/`](../archive/README.md) 对应阶段目录，只作追溯，不再放回本目录。
> 决策真源在 [`../笔记/重写决策台账.md`](../笔记/重写决策台账.md)（旧 Q1–Q58 + H1–H27 + Workbench WB-Q1–WB-Q31 + 整体优化 OO-1–OO-26 §11 + 布局重构 **LY-1–LY-24 §12** + 工具面融合 **TF-1–TF-26 §13，已落地** + Overlay 机制优化 **OV-1–OV-7 §14，已冻结待施工**），架构范式在 [`../architecture/02-目标架构范式.md`](../architecture/02-目标架构范式.md)，骨架/触点/连接面在 [`../architecture/03-骨架与触点.md`](../architecture/03-骨架与触点.md)，现状基线在 [`../architecture/01-现状架构.md`](../architecture/01-现状架构.md)，Workbench 契约基线在 [`../architecture/04-Workbench契约基线.md`](../architecture/04-Workbench契约基线.md)。
> 方案只描述「做什么、落在哪一层、如何验收」；代码实现细节在对应阶段开工时展开。
> **当前阶段（2026-12-21）**：Host 模块重写（H1–H27）与 Workbench 模块重写（阶段 0 + 波 0–波 5）均已结束并归档；**整体优化已完成**（阶段 1–8 连续执行完毕；18/18 门禁 + CDP 四审计绿；长期基线已记录；未达标项与遗留见 24 阶段 8）。真机手动验收仍 open（用户手动，未代签）。**布局重构（25 号方案，台账 §12 LY-1–LY-24）已落地**（提交 `bbd6a432` + `19c2467a`；18/18 门禁 + CDP 四审计绿；记录见 26）：DSH 壳两列（对话 ｜ 右列主侧栏），右侧栏移出 AuxBar、重做为 Workbench 编辑器标签页；25 方案与开工提示词已归档 [`../archive/layout-refactor/`](../archive/layout-refactor/)。**工具面融合（27 号方案，台账 §13 TF-1–TF-26）已落地**（提交 `5b6003d6`；18/18 门禁 + CDP 六审计绿；记录见 [`28-工具面融合记录.md`](./28-工具面融合记录.md)）。**Overlay 机制优化（29 号方案，台账 §14 OV-1–OV-7）已冻结、待施工**（本批只落文档与提示词，未动代码；与 27 独立互不阻塞）。
> 写作纪律：每条结论指回台账/源码/实测；新决策先回填台账再落方案；长期结论回写 `architecture/`；门禁与状态同步更新本索引与 [`../README.md`](../README.md)。

## 当前有效文档

| 文档 | 内容 | 状态 |
|---|---|---|
| [`03-补丁台账.md`](./03-补丁台账.md) | 上游基线冻结 + 对上游树的补丁登记表（ROOM/HOOK/PEEL；含 W2、W2.5、W3、W4、W5、合规收口条目） | **持续维护**（新增上游补丁继续登记） |
| [`23-整体优化方案.md`](./23-整体优化方案.md) | **整体优化真源**：A 全面质量属性普查 + B 产品总纲硬轴；6 组基线口径；8 阶段（基线固化 → 体积 → 启动与交互时延 → 内存与进程 → token/上下文 → 架构债与工程面 → 全仓文件彻底整理 → 收口）；预算与验收口径；手段边界；删除边界；每阶段门禁 | **已执行完成（2026-12-21 收口）；实测见 24** |
| [`24-整体优化记录.md`](./24-整体优化记录.md) | 整体优化逐阶段记录（§0 开工前文档整理已执行；阶段 1–8 逐阶段追加：前值 → 后值 → 差 → 证据路径） | **已完成（阶段 1–8 全部落盘）** |
| [`开工提示词-整体优化.md`](./开工提示词-整体优化.md) | 整体优化施工提示词（可直接转发；不写步骤，一切以 docs 为准；含「不绕路、不兜底、根治不打补丁」纪律） | **已执行（保留作入口说明）** |
| [`开工提示词-整体优化收尾.md`](./开工提示词-整体优化收尾.md) | 整体优化收尾施工提示词：真机验收阻断（P0-1 经 Host 拉起后 IDE 窗口隐藏、P0-2 Console 刷屏待归属）+ 阶段 8 留账未达标项与记账遗留 + 用户复验；可直接转发 | **已执行（2026-12-21 收尾轮，见 24 §9 / OO-19–OO-26）** |
| [`26-布局重构记录.md`](./26-布局重构记录.md) | **布局重构施工记录**：前值 → 后值、A–D 块归属、施工期决策 LY-12–LY-24、证据与门禁、CDP rightbar 审计迭代、重装 freshness | **已完成（2026-12-21）；真机手动验收 open** |
| [`29-Overlay机制优化方案.md`](./29-Overlay机制优化方案.md) | **Overlay 机制优化方案真源**：改动流程单入口（`dsh-overlay-sync` + package 脚本）、`materialize-dsh-client` 防丢改动（默认拒绝 + `--force`）、`docs/前端分叉登记.md` 由 `gen-client-overlays` 生成 + 占位 reason 清零、上游升级三方冲突检测 `dsh-client-upgrade`、patch 视图 `dsh-client-patch`；OV-6 双份源码单源化本轮不做仅留账 | **已冻结、待施工（2026-12-21；本批未动代码）** |
| [`开工提示词-Overlay机制优化.md`](./开工提示词-Overlay机制优化.md) | Overlay 机制优化施工提示词（可直接转发；以台账 §14 与 29 号方案为准；含并行施工纪律与不绕路、不兜底纪律） | **可转发（待施工）** |

## 归档（已结束阶段）

- **布局重构**：[`../archive/layout-refactor/`](../archive/layout-refactor/)（原 25 方案 / 开工提示词；施工记录留本目录 [`26-布局重构记录.md`](./26-布局重构记录.md)）。
- **Host 模块重写**：[`../archive/host-rewrite/`](../archive/host-rewrite/)（原 18 方案 / 19 记录）。
- **Workbench 模块重写**：[`../archive/workbench-rewrite/`](../archive/workbench-rewrite/)（原 20 方案 / 22 记录 + 5 份已执行开工提示词）；原 21 号契约基线长期有效，已提升为 [`../architecture/04-Workbench契约基线.md`](../architecture/04-Workbench契约基线.md)。
- **地基与框架阶段（W0–W5 + 合规收口）**：[`../archive/foundation-phase/`](../archive/foundation-phase/)，共 31 份（原 `01-总体落地方案`、`02-W0核实闸结论`、`04`–`17` 方案/记录、旧开工提示词与 Host 提示词）。
- **Workbench 重写前旧真源**：[`../archive/workbench-pre-rewrite/`](../archive/workbench-pre-rewrite/)（5 份；对账登记见原 20 号 §4.1，已归档）。
- **历史笔记与评估**：[`../archive/notes-history/`](../archive/notes-history/)；活跃笔记见 [`../笔记/README.md`](../笔记/README.md)。
- **重写前现状快照**：[`../archive/pre-rewrite-snapshot/`](../archive/pre-rewrite-snapshot/)（原 `01-现状架构` 重写前版本）。
- 归档文件只用于追溯和对账，**不作现行约束**；`03-补丁台账.md` 因持续维护留在本目录。索引与用途见 [`../archive/README.md`](../archive/README.md)。

## 施工记录落点

- 整体优化施工记录：[`24-整体优化记录.md`](./24-整体优化记录.md)。
- 布局重构施工记录：[`26-布局重构记录.md`](./26-布局重构记录.md)。
- 工具面融合施工记录：[`28-工具面融合记录.md`](./28-工具面融合记录.md)（前值 → 后值 → 证据路径 → 门禁 → 提交号；已落地）。27 号方案与开工提示词已归档 [`../archive/tool-surface-fusion/`](../archive/tool-surface-fusion/)。
- Overlay 机制优化施工记录（施工后新建）：`30-Overlay机制优化记录.md`（前值 → 后值 → 证据路径 → 门禁 → 提交号）。
- Host 重写记录：[`../archive/host-rewrite/19-Host模块全量重写记录.md`](../archive/host-rewrite/19-Host模块全量重写记录.md)（已归档）。
- Workbench 重写记录：[`../archive/workbench-rewrite/22-Workbench模块全量重写记录.md`](../archive/workbench-rewrite/22-Workbench模块全量重写记录.md)（已归档）；旧地基波次记录以归档目录为准。

## 外部对照基线（对话与方案硬约束）

架构/方案/讨论必须以 **VS Code 与 deepseek-harness 的 GitHub 最新默认分支代码/文档 + Cursor 最新版本**为对照依据，引用具体文件/commit/版本，不凭印象。本地冻结 DSH client 基线为 `dsh-v0.3.0-rc.4` = `22a53e17…`。默认只对标 Cursor，不参考 Trae、CodeBuddy 等其他 AI IDE（2026-12-18 契约讨论单次补充对照 WorkBuddy Code 5.0，记录见 04 号契约 §6）。

## 写作纪律

- 每条方案结论必须指到台账决策、DSH/VS Code 源码或实测数据；不凭印象。
- 与台账冲突时以台账为准；台账未覆盖的新决策先回填台账，再落方案。
- 长期有效结论在阶段结束后回写到 `architecture/`；待办与未决项回填台账「未决 frontier」。
- 不引入台账已排除的东西：微服务、独立守护进程、sidecar、自研协议 schema、遥测上报、Remote 开发、事件溯源/CQRS。
- 区分【已确认】【实验事实】【推荐方案】【待确认】；未实测阈值不写成冻结常量；不伪造用户手动真机验收。
- 阶段结束（过闸并收口）后，把该阶段产出的方案、记录、提示词移入 `docs/archive/<阶段名>/`，本目录只保留仍有效或仍维护的文档。