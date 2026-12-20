# 方案目录

> 本目录只放**当前有效、仍会被引用或继续维护的方案、施工提示词与记录**。已结束阶段的历史方案/记录/提示词统一归档到 [`../archive/foundation-phase/`](../archive/foundation-phase/)，只作追溯，不再放回本目录。
> 决策真源在 [`../笔记/重写决策台账.md`](../笔记/重写决策台账.md)（旧 Q1–Q58 + Workbench WB-Q1–WB-Q31），架构范式在 [`../architecture/02-目标架构范式.md`](../architecture/02-目标架构范式.md)，骨架/触点/连接面在 [`../architecture/03-骨架与触点.md`](../architecture/03-骨架与触点.md)，现状基线在 [`../architecture/01-现状架构.md`](../architecture/01-现状架构.md)。
> 方案只描述「做什么、落在哪一层、如何验收」；代码实现细节在对应波次开工时展开。
> **当前阶段（2026-12-20）**：阶段 0、波 0–波 5 全部完成并自动化门禁全绿；波 3/4 已提交 `e3947393`；波 5 收口记录见 22 号。真机手动验收 open（用户手动）。已执行的开工提示词已归档到 [`../archive/workbench-rewrite/`](../archive/workbench-rewrite/)。
> 写作纪律：每条结论指回台账/源码/实测；新决策先回填台账再落方案；长期结论回写 `architecture/`；门禁与状态同步更新本索引与 [`../README.md`](../README.md)。

## 当前有效文档

| 文档 | 内容 | 状态 |
|---|---|---|
| [`03-补丁台账.md`](./03-补丁台账.md) | 上游基线冻结 + 对上游树的补丁登记表（ROOM/HOOK/PEEL；含 W2、W2.5、W3、W4、W5、合规收口条目） | **持续维护**（以后新增上游补丁继续登记） |
| [`18-Host模块全量重写优化方案.md`](./18-Host模块全量重写优化方案.md) | **Host 模块重写方案（H1–H27 定案）**：目标/边界、L1 三层与内核三接口、inbox/控制器状态机、typed error、P1 优化、资源账/Rust NAPI、catalog TS 构建链、波 0–波 4 验收闸 | **方案已定稿，且已按 19 执行完毕** |
| [`19-Host模块全量重写记录.md`](./19-Host模块全量重写记录.md) | **Host 模块波 0–波 4 逐波记录**：基线冻结、探针搬迁、P0/P1、内核重写、native/catalog、R3、真机验收、文档收口 | **波 0–波 4 全过闸（109×2、quality 绿、隔离真 Host ok=true）；未 git commit；用户手动 UI 验收未做** |
| [`20-Workbench模块全量重写方案.md`](./20-Workbench模块全量重写方案.md) | **Workbench 重写方案（WB-Q1–WB-Q31）**：范围/决策表、目标形态、**检测与核对登记册 §4**、overlay/混合借用路线与优化、波次计划、文档落点 | **方案已定稿；阶段 0、波 0–波 5 全部完成并全绿** |
| [`21-Workbench契约基线.md`](./21-Workbench契约基线.md) | **Workbench 契约基线**：跨模块 C1/C2/C3/C4 接口面与禁止项、surface.json / surfaces.json / slot v1 / 三态 / 同槽规则 / 懒启动、行为变化评审表、机械门禁（依赖方向/overlay/探针/性能持续优化）、Q1–Q8 与 WB-Q30/Q31 确认记录 | **已确认 v1.0；波 3 前置口径已冻结；前置阶段不进入产品搬迁** |
| [`22-Workbench模块全量重写记录.md`](./22-Workbench模块全量重写记录.md) | **Workbench 施工记录**：阶段 0、波 0–波 5 逐波记录 | **波 0–波 5 全绿；波 3/4 已提交 `e3947393`；真机手动验收 open** |

## 归档（已结束阶段）

- **地基与框架阶段（W0–W5 + 合规收口）及已执行的 Host 施工提示词**：已迁至 [`../archive/foundation-phase/`](../archive/foundation-phase/)，共 31 份（原 `01-总体落地方案`、`02-W0核实闸结论`、`04`–`17` 方案/记录、全部旧开工提示词与 Host 提示词）。索引与用途见 [`../archive/README.md`](../archive/README.md)。
- **Workbench 重写前的五份旧真源**：在 [`../archive/workbench-pre-rewrite/`](../archive/workbench-pre-rewrite/)，逐条对账登记见 20 号方案 §4.1。
- **已取代的历史笔记与评估**：在 [`../archive/notes-history/`](../archive/notes-history/)，索引见 [`../archive/README.md`](../archive/README.md)；活跃笔记索引见 [`../笔记/README.md`](../笔记/README.md)。
- 归档文件只用于追溯和对账，**不作现行约束**；`03-补丁台账.md` 因持续维护留在本目录。

## 施工记录落点

- Workbench 施工记录：[`22-Workbench模块全量重写记录.md`](./22-Workbench模块全量重写记录.md)（阶段 0、波 0–波 5 已完成并全绿；21 号已用作契约基线）。
- Host 重写记录已在 [`19-Host模块全量重写记录.md`](./19-Host模块全量重写记录.md)；旧地基波次记录以归档目录为准。

## 外部对照基线（对话与方案硬约束）

架构/方案/讨论必须以 **VS Code 与 deepseek-harness 的 GitHub 最新默认分支代码/文档 + Cursor 最新版本**为对照依据，引用具体文件/commit/版本，不凭印象。本地冻结 DSH client 基线为 `dsh-v0.3.0-rc.4` = `22a53e17…`；波 3 开工前需重新核对 VS Code、deepseek-harness 默认分支与 Cursor 最新版本。默认只对标 Cursor，不参考 Trae、CodeBuddy 等其他 AI IDE。

## 写作纪律

- 每条方案结论必须指到台账决策、DSH/VS Code 源码或实测数据；不凭印象。
- 与台账冲突时以台账为准；台账未覆盖的新决策先回填台账，再落方案。
- 长期有效结论在波次结束后回写到 `architecture/`；待办与未决项回填台账「未决 frontier」。
- 不引入台账已排除的东西：微服务、独立守护进程、sidecar、自研协议 schema、遥测上报、Remote 开发、事件溯源/CQRS。
- 区分【已确认】【实验事实】【推荐方案】【待确认】；未实测阈值不写成冻结常量；不伪造用户手动真机验收。
- 阶段结束（过闸并收口）后，把该阶段产出的方案、记录、提示词移入 `docs/archive/<阶段名>/`，本目录只保留仍有效或仍维护的文档。