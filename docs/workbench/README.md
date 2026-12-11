# DSH-IDE 重构编排工作台

> **角色：** 多代理 Wave 运行态五表（协作事实源）。产品 M/G/IDE-DEF 权威见 [`../README.md`](../README.md) §1。  
> **范围：** `dsh-ide-plugin/`。  
> **阶段：** Wave-0/1/2 完成 · **Wave-3 独立复核完成（2026-12-10/11）** · 判决书 [`w3/W3-FINAL-JUDGMENT.md`](./w3/W3-FINAL-JUDGMENT.md)

## Wave-3 五表索引

| # | 表 | 路径 |
|---|---|---|
| ① | 验证 checklist | [`w3/01-verification-checklist.md`](./w3/01-verification-checklist.md) |
| ② | 偏差表 | [`w3/02-deviation-log.md`](./w3/02-deviation-log.md) |
| ③ | 根因表 | [`w3/03-root-cause.md`](./w3/03-root-cause.md) |
| ④ | 补丁台账 | [`w3/04-patch-ledger.md`](./w3/04-patch-ledger.md) |
| ⑤ | 任务与回执 | [`w3/05-tasks-receipts.md`](./w3/05-tasks-receipts.md) |
| — | Intake | [`W3-INTAKE.md`](./W3-INTAKE.md) |
| — | 裁决记录 | [`w3/ADJUDICATION-1.md`](./w3/ADJUDICATION-1.md) · [`w3/ADJUDICATION-2.md`](./w3/ADJUDICATION-2.md) |

## Wave-3 裁决压缩

| 字段 | 内容 |
|---|---|
| 已确认结论 | 18 项 checklist：15 通过、1 通过但 HEAD 待 commit、1 部分（import 计时环境限制）、1 失败已登记分叉；83 probes；packed 100259 B / 57 files；空壳工具链已删；模块级状态已工厂/闭包化 |
| Wave-2 修正 | 「裸注册=0」在双实例下不成立（9 槽位）；「死代码=∅」不成立（空壳 74+29 行）；体积 97887 B 是过期指针；tear-gate「native」是本仓分叉 |
| 未决问题 | HEAD 未 commit（索引已可重建）；产品轨 `src/**` 3 文件已 staged（非本波）；C4 legacy 待 0.3 |
| 下一动作 | 用户授权 commit → `git archive HEAD` 可重建；产品 M2+ 按缺陷清单推进 |
| 外部调研 | 1 项（Cordis 可变状态归属）：采纳「工厂+闭包」，否决「ctx.effect 包裹=可逆」 |

## 编排硬约束

- 先测后改；无探针不撕不删  
- 写操作须回归守卫 + 主放行  
- RC-ARCH 回写产品缺陷清单，不在此目录假装关闭  
- 外部参考只在文档缺口/矛盾/不可行/生态模式选择时派发，且不得覆盖明确契约

## 历史 Wave（保留）

- Wave-2：`receipts/W2-FINAL-JUDGMENT.md`（其「全绿/可撕=0/可删=∅」结论已被 Wave-3 部分推翻，见上）
- Wave-1：任务书与回执见 `tasks/`、`receipts/`
