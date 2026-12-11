# 任务书 · W2-DEAD（死代码与冗余 · 收口）

| 字段 | 内容 |
|---|---|
| 任务 ID | W2-DEAD |
| 角色 | 死代码与冗余依赖 Agent |
| 归属 | ① **V-10**；体积初判；衔接 W1-DEAD（export-surface 已绿） |
| 输入 | `dsh-ide-plugin/`；`docs/workbench/receipts/W1-DEAD.md`；禁止删文件 |
| 禁止 | 删除依赖/文件；改 package.json；回执不贴整棵依赖树 |

## 命令级步骤

1. 确认/重跑：`probe-export-surface`（须 exit 0）  
2. 补齐 W1 未齐：`probe-closure` / `probe-bindings` 或仓库内等价脚本名（在 `dsh-ide-plugin/scripts` 与 package.json scripts 中定位；无则诚实写「脚本不存在」并改用静态可达性分析）  
3. 分级清单（每级 ≤15 条）：未使用依赖 / 未使用导出 / 孤儿文件 / barrel 阻断  
4. Top 5 可行动项 + 预估收益（字节或文件数，基于当前数据，禁止空想）  
5. 明确：**本轮建议删除 = 空集或列条件**（须有 probe 覆盖才可删）

## 验收

| 项 | 期望 |
|---|---|
| V-10 | export-surface exit 0；若有 closure/bindings 则 exit 0 或登记缺口 |
| 分级表 | 四类均有「条数」；0 也可 |
| 禁删声明 | 回执含「建议删除：无」或带探针名的条件句 |

## 回执 · `docs/workbench/receipts/W2-DEAD.md`

任务 ID；命令+exit；分级表；Top 5；结论；建议变更 V-10；需裁决（若强烈建议删某文件：列路径+覆盖探针）。  
