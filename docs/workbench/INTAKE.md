# Wave-2 Intake（主智能体 · 2026-12-10）

## 一页判断

| 维度 | 判断 |
|---|---|
| **补丁分布** | 配置层：`cordis.patch.yml` 仅 `insert dsh-ide`（零废弃/重复）。代码层：C1–C8 + NP-1..4 **全部保留**（W1-PATCH 放行；可撕=0）。C4=legacy；C8 须入库非可撕。stock R1 已撕且磁盘无残留。 |
| **裸注册** | 文档目标「裸注册=0」；证据依赖 lifecycle 三探针 — **DEV-REV-01 未关**，本轮必须实证。 |
| **测试基线** | 重构台账记载历史 80 passed；**DEV-BASE-01** 使当次 exit 未刷新 — 本轮必须重跑 `dsh:probe-plugin` / `dsh:quality` / build / size。 |
| **体积热点** | 历史 packed ~97KB / 58 files；export-surface 已绿；closure/bindings 未齐 — 禁删死代码直至探针齐且回归绿。 |
| **外部调研** | 本轮**不派**：无新文档缺口/不可行契约触发；IDE-DEF/G14 属产品形态，已有缺陷清单，不在插件撕补丁范围内用外部参考覆盖。 |
| **产品边界** | M1/G16、IDE-DEF-20/21 已关。开放 P0：DEF-01/02/03/04/10（G14/G17）属产品程序，**本插件 Wave 不假装根治**；登记为 RC-ARCH 外置，不进入本波写操作。 |

## 本波目标（可关闭）

1. 关闭 DEV-BASE-01：V-01..V-04、V-05/06/11/12/13、V-18 有当次命令证据  
2. 关闭 DEV-REV-01：V-08/V-09 + 裸注册候选表  
3. 补齐 V-10：export-surface + closure/bindings（若仓库有对应 probe）  
4. 裁决：可撕补丁数、可删死代码数（预期均为 0 或仅文档/入库）  
5. 两页最终判决书  

## 禁止（本波）

- 无 characterization / probe 覆盖下撕 C*/NP*  
- 无全绿门禁下删「疑似」死代码  
- 把 M2/G14 / G17 产品项写成「本波已根治」  
