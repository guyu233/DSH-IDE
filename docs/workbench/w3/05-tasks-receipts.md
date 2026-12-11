# ⑤ 任务与回执归档 · Wave-3

## 工作台结构

| # | 表 | 路径 |
|---|---|---|
| ① | 验证 checklist | [`01-verification-checklist.md`](./01-verification-checklist.md) |
| ② | 偏差表 | [`02-deviation-log.md`](./02-deviation-log.md) |
| ③ | 根因表 | [`03-root-cause.md`](./03-root-cause.md) |
| ④ | 补丁台账 | [`04-patch-ledger.md`](./04-patch-ledger.md) |
| ⑤ | 本文件 | — |
| — | Intake | [`../W3-INTAKE.md`](../W3-INTAKE.md) |
| — | 裁决记录 | [`ADJUDICATION-1.md`](./ADJUDICATION-1.md) · [`ADJUDICATION-2.md`](./ADJUDICATION-2.md) |

## 第一轮（并行 · 只读）

| 任务 ID | 角色 | 归属 | 状态 | 任务书 | 回执 |
|---|---|
| W3-VERIFY | 验证执行 | ① V3-01..07/13/14 | **部分放行** | [tasks/W3-VERIFY.md](./tasks/W3-VERIFY.md) | [receipts/W3-VERIFY.md](./receipts/W3-VERIFY.md) |
| W3-REV | 可逆性审计 | ① V3-10/11 | **放行（发现 2 处失败）** | [tasks/W3-REV.md](./tasks/W3-REV.md) | [receipts/W3-REV.md](./receipts/W3-REV.md) |
| W3-DEAD | 死代码扫描 | ① V3-12 | **放行** | [tasks/W3-DEAD.md](./tasks/W3-DEAD.md) | [receipts/W3-DEAD.md](./receipts/W3-DEAD.md) |
| W3-CONTRACT | 文档契约核对 | ① V3-01..03/06/15/16 | **放行（2 条矛盾）** | [tasks/W3-CONTRACT.md](./tasks/W3-CONTRACT.md) | [receipts/W3-CONTRACT.md](./receipts/W3-CONTRACT.md) |
| W3-REF | 外部参考调研 | ③ RC-W3-04 | **部分采纳** | [tasks/W3-REF.md](./tasks/W3-REF.md) | [receipts/W3-REF.md](./receipts/W3-REF.md) |

## 第二轮（串行写操作）

| 批次 | 范围 | 状态 | 任务书 | 回执 |
|---|---|---|
| W3-FIX-1 | lifecycle 工厂化 + client 复位 + 双实例探针 | **放行**（9 文件，83 probes） | [tasks/W3-FIX-1.md](./tasks/W3-FIX-1.md) | [receipts/W3-FIX-1.md](./receipts/W3-FIX-1.md) |
| W3-FIX-2 | client 复位补齐 | **通过（0 重复）** | [tasks/W3-FIX-2.md](./tasks/W3-FIX-2.md) | [receipts/W3-FIX-2.md](./receipts/W3-FIX-2.md) |
| W3-FIX-3 | 删空壳工具链 + peer 清理 | **放行**（12 文件，-110 行） | [tasks/W3-FIX-3.md](./tasks/W3-FIX-3.md) | [receipts/W3-FIX-3.md](./receipts/W3-FIX-3.md) |
| W3-FIX-4 | 入库 + 体积精确化 + 分叉登记 + 文档 | **放行**（58 A/M） | [tasks/W3-FIX-4.md](./tasks/W3-FIX-4.md) | [receipts/W3-FIX-4.md](./receipts/W3-FIX-4.md) |

## 第三轮（回归守卫）

| 任务 ID | 角色 | 归属 | 状态 | 回执 |
|---|---|---|
| W3-GUARD | 最终回归 | ① 全部复测 | **部分通过**（G2 索引债已由主智能体补正） | [receipts/W3-GUARD.md](./receipts/W3-GUARD.md) |

## 回执格式（已执行）

```
任务 ID / 产出物路径 / 验收命令原文 / 验收输出 / 结论 / 对工作台建议变更 / 需主智能体裁决
```

## 原子上报要点

1. 子智能体只写自己的回执与 `_raw`，不改他人回执。
2. 主智能体未重复子智能体的扫描：所有数字均引用回执中的命令输出，或主智能体亲自复跑同一命令（G1/G2/G3）。
3. `w3-fix2` 近乎空跑（FIX-1 已完成），已记录为「任务书下发前未核现状」的效率教训。

## 回执索引

- `receipts/W3-VERIFY.md` · `_raw/W3-VERIFY-*.log`
- `receipts/W3-REV.md` · `receipts/_raw/W3-REV-static.md` · `_probe/w3-double-instance.test.mjs`
- `receipts/W3-DEAD.md` · `_raw/W3-DEAD.md` · `_probe/w3-reach.mjs`
- `receipts/W3-CONTRACT.md` · `_raw/W3-CONTRACT.md`
- `receipts/W3-REF.md`
- `receipts/W3-FIX-1.md` … `W3-FIX-4.md`
- `receipts/W3-GUARD.md`
