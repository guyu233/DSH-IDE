# ⑥ 可逆性账本 · Wave-4

**规则：** 只记**实测**。基线来自 [`w3/W3-FINAL-JUDGMENT.md`](../w3/W3-FINAL-JUDGMENT.md) §5，本表在其上增量。

## 1. 基线（Wave-3 终态，2026-12-10）

| 项 | 前 | 后（Wave-3） |
|---|---|---|
| 模块级状态 | 9 处（lifecycle 4 + client 5） | 8 处实例化 + 1 处 G16 例外 |
| 双实例串扰 | 未测 | `probe-lifecycle-double-instance` exit 0 |
| Host factory 改写 | 1 处 `createEditorPeer` | 0 处 |
| dispose 残留 | 单实例绿 | 4 探针绿 |

## 2. Wave-4 增量（R1 实测，待 W4-REV 回执填入）

| 资源 | 位置 | 归属 | disposer | 实测结论 | 证据 |
|---|---|---|---|---|---|
| `presenceIdleTimer` | `agent/inbox.mjs:53,90-96` | inbox 实例 | `dispose():321-324` | 待测 | — |
| `poller.timer` | `agent/inbox.mjs:228-234` | inbox 实例 | `dispose():325-328` | 待测 | — |
| `waiter.timer``/`noTakerTimer` | `agent/inbox.mjs:131,192` | inbox 实例 | `dispose():330-334` | 待测 | — |
| `presenceListeners` / `notifyListeners` | `agent/inbox.mjs:46,48` | inbox 实例 | `dispose():336-337` | 待测 | — |
| `subscribePresence` 回调 | `agent/auto-context.mjs:93-101` | `disposers[]` | `:211-220` | 待测 | — |
| `subscribeNotify` 回调 | `agent/auto-context.mjs:109-113` | `disposers[]` | `:211-220` | 待测 | — |
| `systemPrompt.context` | `agent/auto-context.mjs:123-129` | `injected.effect` | Cordis scope | 待测 | — |
| `tools/pre-execute` / `post-execute` | `agent/auto-context.mjs:141,151` | `injected.effect` | Cordis scope | 待测 | — |
| `tools.register` ×7 | `agent/tools.js:69-72` | `disposers[]` | `:208-216`（reverse） | 待测 | — |
| `stopPresence` | `agent/attach.mjs:113-116` | effect 内闭包 | `:120-128` | 待测 | — |
| `inbox.dispose` | `index.js:55-61` | `ctx.effect` | 是 | 待测 | — |
| install 的 `.then` 竞态 | `index.js:71-86` | `ctx.effect` 的 `disposed` 标志 | 是（仅在 dispose 后不再 trace） | 待测：dispose 未取消 `install()` 的进行中 Promise | — |

## 3. 疑似缺口（待 W4-REV 裁决）

| 候选 | 疑点 | 影响 |
|---|---|---|
| `index.js:71-86` | `disposed` 只阻止 trace/report，**不取消**已在跑的 `launch.install()`；若该 Promise 在 dispose 后完成并写入磁盘，算「卸载不干净」 | 卸载语义 / 磁盘副作用 |
| `agent/attach.mjs:104` | `loading` Promise 在 dispose 时未 await；`.then` 里已检查 `disposed`，但 `registerIdeTools` 的返回 disposer 若在 dispose 之后才设置会泄漏（代码有 `if (disposed …) return` 保护，需实测确认） | 探针门禁 |
| `agent/tools.js:47` | `SHARED_TOOLS` 仅被**探针**使用，运行期 `registerIdeTools` 从不读它 | 死代码粘连（登记 WI-010） |
