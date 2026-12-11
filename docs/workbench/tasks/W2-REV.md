# 任务书 · W2-REV（可逆性审计）

| 字段 | 内容 |
|---|---|
| 任务 ID | W2-REV |
| 角色 | 可逆性审计 Agent |
| 归属 | ① **V-08, V-09**；② 建议关闭或改写 **DEV-REV-01**；可逆性账本数字 |
| 输入 | `dsh-ide-plugin/`；台账 §2 可逆性约束；禁止改代码 |
| 禁止 | 猜裸注册后改码；回执不贴全量 rg 输出 |

## 命令级步骤

1. 跑：`pnpm run dsh:probe-plugin` 若环境已有绿可只跑生命周期相关；否则至少确保下列探针有 exit：  
   - 含 `probe-plugin-lifecycle`  
   - 含 `probe-client-lifecycle`  
   - 含 `probe-lifecycle-regressions`  
   （若 monorepo 用 filter：在 `dsh-ide-plugin` 下按 package scripts 执行等价命令；以实际脚本名为准，回执写清命令。）  
2. 静态扫描候选裸注册（摘要计数即可）：  
   - `setInterval`/`setTimeout`/`addListener`/`on(` 未邻近 `ctx.effect` / disposer 的可疑点（Top 20 路径:行）  
   - `process.on(` / `ipc` 订阅  
3. 对照探针：inject flap 不 teardown Launch；并发 launch 串行；auto-context 无裸 timer  

## 验收

| ID | 期望 |
|---|---|
| V-08 | 三生命周期探针 exit 0；无残留断言失败 |
| V-09 | `probe-lifecycle-regressions` exit 0 |
| 账本 | 输出：`裸注册候选数=N`；`探针证明已包裹/干净=是/否` |

## 回执 · 写至 `docs/workbench/receipts/W2-REV.md`

任务 ID；产出物；各探针命令+exit+一行判据；候选表 Top N（路径:行+一句话）；结论；建议变更（V-08/09、DEV-REV-01）；需裁决项（若有真实裸注册：是否进入根治写操作）。  
