# 任务书 W1-DOC · 文档契约核对

| 字段 | 内容 |
|---|---|
| 任务 | 按 checklist V-14..V-17 机械化核对文档声明与代码/磁盘；标出缺失/矛盾/过期 |
| 归属 | ① V-14, V-15, V-16, V-17；④ ST-*；必要时建议 ② 新偏差行 |
| 输入 | `docs/README.md` 权威序；控制面/形态/耦合§8/能力§2/DEF清单/重构台账/stock补丁清单；`dsh-ide-plugin/{README,LAYERS,package.json,agent/tools.js}` |
| 禁止 | 改代码；改文档正文（只写工作台建议）；跑长构建；子智能体互访 |

## 命令级步骤

1. 读权威文档状态句（M0–M6、G 关闭项、IDE-DEF 开/关、§2 tool 数量）。
2. 对 V-14：能力台账 §2 批准列表 vs `agent/tools.js` 是否零注册 + README 声明。
3. 对 V-15：抽查控制面 ↔ 形态 ↔ 耦合 ↔ DEF ↔ 台账 对同一 ID 的状态是否一致（至少 G16、G14、DEF-20/21、DEF-01、§2）。
4. 对 V-16：stock 清单每条 ROOM/HOOK/PEEL/已删 路径 `Test-Path` 或等价存在性；R1 已删项确认无残留符号。
5. 对 V-17：IDE-DEF P0 每条在声明落点做符号/字符串抽检（命中或漂移）。
6. 将矛盾写成建议偏差行（含复现：文件路径+摘录行号）。

## 验收命令（须在回执贴输出）

```powershell
# 1) §2 / tools 面：tools.js 是否仍空实现或未 register
Select-String -Path "D:\DSH-IDE\dsh-ide-plugin\agent\tools.js" -Pattern "register|ide_" | Select-Object -First 30
# 2) R1 残留符号（期望：无匹配或仅测试基线注释）
Select-String -Path "D:\DSH-IDE\src" -Pattern "forceOrientation|hidePaneHeaders" -SimpleMatch -ErrorAction SilentlyContinue | Select-Object -First 20 Path,LineNumber,Line
# 3) DEF-01 contain:strict 信号
Select-String -Path "D:\DSH-IDE\src" -Pattern "contain:\s*strict|contain:\s*strict" -ErrorAction SilentlyContinue | Select-Object -First 15
```

期望：命令可跑；回执据此判定 V-14/V-16/V-17 局部状态；V-15 以矛盾清单有无判定。

## 回执格式

只回：任务 ID、产出物路径（建议 `docs/workbench/receipts/W1-DOC.md`）、上列验收输出摘要（截断至关键命中）、结论、对①②④建议变更行、需裁决问题。不复述过程、不贴全文。
