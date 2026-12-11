# DSH-IDE 重构编排工作台

> **角色：** 多代理 Wave **运行态**事实源。  
> **不是**产品 SSOT → 产品权威 [`../README.md`](../README.md) §1。  
> **问题状态权威** → [`../known-issues.md`](../known-issues.md)（`WI-*`）。  
> **用语（2026-12-11）：** 历史回执里的「人手验收 / 余人手」现读作 **DSH Computer Use**（质量纲领 §3.2）；**不**回写旧回执正文。产品定案以契约 / 质量纲领 / known-issues 为准。

## 目录

| 路径 | 内容 |
|---|---|
| [`w4/`](./w4/) | **当前 Wave-4**（六表 / 任务 / 回执 / `_probe` / 判决书） |
| [`w3/`](./w3/) | Wave-3 历史（工程债收口；部分结论已被 M4/DEF-34 越过） |
| [`tasks/`](./tasks/) · [`receipts/`](./receipts/) | 更早 Wave 遗留任务书/回执 |
| 根目录 `01`–`05` / `INTAKE` 等 | 旧编排模板残留；**以 `w4/` 为准** |

## 当前 Wave：**Wave-4**（2026-12-11）

| # | 表 | 路径 |
|---|---|---|
| ①–⑥ | 验证 / 偏差 / 根因 / 补丁 / 任务回执 / 可逆性 | [`w4/01`](./w4/01-verification-checklist.md) … [`w4/06`](./w4/06-reversibility.md) |
| — | Intake / 任务书 / 回执 / 探针 | [`w4/INTAKE.md`](./w4/INTAKE.md) · [`w4/tasks/`](./w4/tasks/) · [`w4/receipts/`](./w4/receipts/) · [`w4/_probe/`](./w4/_probe/) |
| — | 判决书 | [`w4/W4-FINAL-JUDGMENT.md`](./w4/W4-FINAL-JUDGMENT.md) |
| — | 轮次摘要 | [`R1`](./w4/R1-SUMMARY.md) · [`R2`](./w4/R2-SUMMARY.md) · [`R3`](./w4/R3-SUMMARY.md) · [`R4`](./w4/R4-SUMMARY.md) |
| — | 问题登记册 | [`../known-issues.md`](../known-issues.md) |

### 轮次结果（摘要；状态以登记册为准）

| 轮 | 主题 | 门禁 |
|---|---|---|
| R1 | 基线 + 首扫 | 曾 `1/86` 红（并行写入） |
| R2 | `C-INBOX-BLOCK` | **`87/87`** |
| R3 | `C-BASELINE` 可离线 | **`87/87`**（空 home 亦绿） |
| R4 | `C-DOC-DRIFT` | **`87/87`** |
| R5 | `%TEMP%` 清理 | **`87/87`** |
| 定案 | WI-028 / R8 能力通道 | 见产品台账 §2–§3（非本工作台改权威） |
| **R6** | 按 R8 三分落代码（删 6 项 IDE-CAP、`scm_status` 转 HOST-TOOL、`attach` 200→40 行） | **`87/87`** · 巡检 → 新增 WI-036..041 |
| **R7** | 能力可用性与开销收敛（挂载 / XY / context 上限 / cwd） | **已完成**（登记册为准） |
| **R9** | 巡检遗留 043–047 + 并发裁决 | **已完成** · 门禁曾 `89`；状态以 [`known-issues`](../known-issues.md) 为准 |

## 硬约束

1. 先测后改；按簇根治；写操作须回归守卫。  
2. 每轮末巡检 + 更新 [`known-issues.md`](../known-issues.md)。  
3. 工作台**不得**覆盖契约 / 台账 / 耦合等产品结论；冲突 → 改工作台或开偏差。  
4. 未经用户明确要求，不 commit / push。

## 历史 Wave

| Wave | 入口 | 说明 |
|---|---|---|
| Wave-3 | [`w3/W3-FINAL-JUDGMENT.md`](./w3/W3-FINAL-JUDGMENT.md) | 插件工程债；已被 DEF-34 / R8 部分越过 |
| W3 复核 | [`w3/CHECK-REPORT-2026-12-11.md`](./w3/CHECK-REPORT-2026-12-11.md) | |
| M2–M6 进度 | [`w3/M2-M6-PROGRESS.md`](./w3/M2-M6-PROGRESS.md) | **已过期标注**（WI-004） |
| Wave-1/2 | `tasks/` · `receipts/` | 首轮遗留 |
