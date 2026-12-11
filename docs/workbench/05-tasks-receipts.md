# ⑤ 任务与回执归档

## Wave-0 · Intake（主智能体 · 已完成）

见 [`receipts/W2-INTAKE.md`](./receipts/W2-INTAKE.md)（含 Wave-2 边界）。

## Wave-2 · 收口（2026-12-10 · 完成）

| 任务 ID | 角色 | 归属 | 状态 | 回执 |
|---|---|---|---|---|
| W2-INTAKE | 主智能体 | — | **放行** | [`receipts/W2-INTAKE.md`](./receipts/W2-INTAKE.md) |
| W2-VERIFY | 验证（主例外跑） | V-01..V-13, V-18 | **放行** | [`receipts/W2-VERIFY.md`](./receipts/W2-VERIFY.md) |
| W2-REV | 可逆性（主例外跑） | V-08/09 | **放行** | [`receipts/W2-REV.md`](./receipts/W2-REV.md) |
| W2-DEAD | 死代码（主例外跑） | V-10 | **放行** | [`receipts/W2-DEAD.md`](./receipts/W2-DEAD.md) |
| W2-FINAL | 判决书 | 全表 | **放行** | [`receipts/W2-FINAL-JUDGMENT.md`](./receipts/W2-FINAL-JUDGMENT.md) |

说明：Task 子智能体中断后，用户「继续」+ 先前「全部都做完」→ 主智能体例外执行命令；原始输出在 `_raw/`。

---

## Wave-1 · 并行派发（只读 / 扫描 / 验证 · 禁止改代码）

| 任务 ID | 角色 | 归属表行 | 状态 | 子智能体 |
|---|---|---|---|---|
| W1-DOC | 文档契约核对 | ① V-14..V-17；④ ST-* 漂移 | **部分放行**（额度中断+短回收） | [W1-DOC](189129b6-3d75-4c7d-a968-b11fee7257e0) |
| W1-VERIFY | 验证执行 | ① V-01..V-13, V-18 | **阻塞·额度** | [W1-VERIFY](903c89ed-4791-4965-a280-1c7f055849cf) |
| W1-PATCH | 补丁溯源 | ④ CFG-1, C1–C8, NP-1..4 | **放行** | [W1-PATCH](5ecdfee1-ff04-479c-b3bd-e78aa73a22fd) |
| W1-REV | 可逆性审计 | ① V-08/V-09；可逆性账本种子 | **阻塞·额度** | [W1-REV](bcd15150-5264-4e54-adea-064d081be75e) |
| W1-DEAD | 死代码与冗余 | ① V-10；体积/导出初判 | **部分放行**（半成品+export-surface） | [W1-DEAD](69ba08c6-ace7-4fe1-9e83-fb6e7c3b3a33) |

---

### 回执槽 · W1-DOC

```
状态: 部分放行
任务 ID: W1-DOC
产出物路径: docs/workbench/receipts/W1-DOC.md
结论: 阻塞(额度)+短回收；V-14/V-17 通过；V-16 部分；V-15 阻塞
主裁决: DEV-DOC-01 登记；DEF 开放信号≠新偏差；写文档待用户放行
```

### 回执槽 · W1-VERIFY

```
状态: 阻塞
任务 ID: W1-VERIFY
产出物路径: docs/workbench/receipts/W1-VERIFY.md
验收命令原文与输出: （未执行）Weekly usage limit
结论: 阻塞
对工作台建议变更: V-01..V-13/V-18 保持未验证
需主智能体裁决: 额度恢复重派 vs 用户授权主智能体例外跑门禁
```

### 回执槽 · W1-PATCH

```
状态: 放行
任务 ID: W1-PATCH
产出物路径: docs/workbench/receipts/W1-PATCH.md
验收: tear-gate GAP OPEN createEditorPeer=0 exit 0；CFG-1 仅 insert；路径全 True
结论: 通过
主裁决: 全部保留（C4=legacy）；可撕=0；C8 须入库非可撕；C6 位点双文件；in-tree≠asar 原生
```

### 回执槽 · W1-REV

```
状态: 阻塞
任务 ID: W1-REV
产出物路径: docs/workbench/receipts/W1-REV.md
结论: 阻塞（额度中断，无完整探针输出）
需主智能体裁决: 额度恢复按原任务书重派
```

### 回执槽 · W1-DEAD

```
状态: 部分放行
任务 ID: W1-DEAD
产出物路径: docs/workbench/receipts/W1-DEAD.md
结论: export-surface exit0；unreachableRuntime=0；closure/bindings 未齐
主裁决: V-10 部分通过；禁删；额度后补两探针
```
