# 任务书 W1-REV · 可逆性审计

| 字段 | 内容 |
|---|---|
| 任务 | 扫描裸注册、未包裹 disposer 的 timer/watcher/连接、apply 外资源；给包裹建议 + load→dispose 检查命令 |
| 归属 | ① V-08, V-09；可逆性账本种子（回执内表） |
| 输入 | `dsh-ide-plugin/{index.js,agent,launch,peer,catalog,shared}`；`probe-*-lifecycle*.mjs` |
| 禁止 | 改代码；扩大到整个 `src/vs`；把 probe 绿直接等于裸注册=0（须代码证据） |

## 命令级步骤

1. 枚举 `setInterval`/`setTimeout`/`addListener`/`process.on`/`ctx.on`/`register`/`subscribe` 于插件运行期目录。
2. 对每处判定：是否在 `ctx.effect` / 返回 disposer / `inject` 作用域内；否则记裸注册。
3. 对照 `probe-plugin-lifecycle` / `probe-client-lifecycle` / `probe-lifecycle-regressions` / `probe-auto-context-timers` / `probe-host-exit-hooks` 覆盖缺口。
4. 给出「包裹修复建议」表（文件:行 · 资源 · 建议 effect 名）——只建议不实施。
5. 跑生命周期相关探针，贴验收输出。

## 验收命令

```powershell
cd D:\DSH-IDE
# 扫描候选（计数 + 样例路径）
rg -n "setInterval|setTimeout|process\.on\(|addListener\(|ctx\.on\(" dsh-ide-plugin --glob "!scripts/**" --glob "!node_modules/**" --glob "!dist/**"
rg -n "ctx\.effect\(" dsh-ide-plugin --glob "!scripts/**" --glob "!node_modules/**"
node dsh-ide-plugin/scripts/probe-plugin-lifecycle.test.mjs
node dsh-ide-plugin/scripts/probe-client-lifecycle.test.mjs
node dsh-ide-plugin/scripts/probe-lifecycle-regressions.test.mjs
node dsh-ide-plugin/scripts/probe-auto-context-timers.test.mjs
node dsh-ide-plugin/scripts/probe-host-exit-hooks.test.mjs
```

期望：扫描计数；每探针 exit；裸注册候选列表（可为 0）。

## 回执格式

产出物：`docs/workbench/receipts/W1-REV.md`  
含：裸注册候选数、已 effect 包裹样例数、探针五列结果、建议 ① V-08/V-09 状态、需裁决项。
