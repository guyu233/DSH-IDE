# ⑥ 可逆性账本 · Wave-4（终态 · 全部实测）

**规则：** 只记**实测**。基线来自 [`w3/W3-FINAL-JUDGMENT.md`](../w3/W3-FINAL-JUDGMENT.md) §5，本表在其上增量。
**终态日期：** 2026-12-11 · HEAD `bd5613d6` · 门禁 `90 offline probes passed`

## 1. 基线（Wave-3 终态，2026-12-10）

| 项 | 前 | 后（Wave-3） |
|---|---|---|
| 模块级状态 | 9 处（lifecycle 4 + client 5） | 8 处实例化 + 1 处 G16 例外 |
| 双实例串扰 | 未测 | `probe-lifecycle-double-instance` exit 0 |
| Host factory 改写 | 1 处 `createEditorPeer` | 0 处 |
| dispose 残留 | 单实例绿 | 4 探针绿 |

## 2. Wave-4 实测结果（W4-REV + R7/R10 增量）

| 资源 / 能力 | 位置 | 归属 | disposer | 实测结论 | 证据 |
|---|---|---|---|---|---|
| `presenceIdleTimer` | `agent/inbox.mjs` | inbox 实例 | `dispose()` | **无泄漏**：dispose 后三计数归零，子进程 **53 ms** 自然退出（25 s 看门狗未触发） | `receipts/W4-REV.md` C1 |
| `poller.timer` | `agent/inbox.mjs` | inbox 实例 | `dispose()` | 同上 | 同上 |
| `waiter.timer` / `noTakerTimer` | `agent/inbox.mjs` | inbox 实例 | `dispose()` | 同上；满队列 dispose 亦归零 | W4-REV C1 + `probe-inbox-backpressure` |
| `presenceListeners` / `notifyListeners` | `agent/inbox.mjs` | inbox 实例 | `dispose()` 清空 | **无泄漏**：dispose 后旧 listener 不再触发 | W4-REV C3 |
| `subscribePresence` / `subscribeNotify` 回调 | `agent/auto-context.mjs` | `disposers[]` | 返回 disposer | **各调用 1 次**，dispose 后不再触发 | W4-REV C3（行为法） |
| `systemPrompt.context` | `agent/auto-context.mjs` | `injected.effect` | Cordis scope | 2 轮 apply/dispose 后 `contexts` **归 0** | `probe-plugin-lifecycle` |
| `tools/pre-execute` / `post-execute` | `agent/auto-context.mjs` | `injected.effect` | Cordis scope | 同上；且**非阻塞**（hung inbox 下 <500 ms 返回） | `probe-desktop-ide-coexistence` |
| `tools.register`（HOST-TOOL `scm_status`） | `agent/tools.js` → `agent/attach.mjs` | `injected.effect` 返回值 | 同步返回 disposer | **对称**：3 次 inject 重入后 `registered` **恒为 1** | `probe-inject-flap` A |
| 异步加载中途 dispose | `agent/attach.mjs` | `disposed` 标志 | — | **0 注册**，无 unhandledRejection | `probe-inject-flap` B |
| `loadApi()` 抛错 | `agent/attach.mjs` | `reportPluginFault` + `scope.dispose()` | — | **被 contain**，无 unhandledRejection | `probe-inject-flap` C |
| `inbox.dispose` | `index.js` | `ctx.effect` | 是 | 2 轮 apply/dispose 后 `pending/waiters/pollers` 全 0 | W4-REV C2 |
| 路由 / 策略 / 认证 / 信号 | `peer/attach.mjs` 等 | `ctx.effect` / `injected.effect` | 是 | 2 轮后 routes=0 / policies=0 / auth 撤回 2 次 / signals 3×0 | `probe-plugin-lifecycle` |
| discovery 文件 | `peer/endpoint.mjs` | `clearDiscovery()` | 是 | endpoint / credential **已清除** | W4-REV C2 |
| 借用层文件写入 | `launch/borrow/*` | — | — | **只写自己的 mkdtemp fixture**，真实 `~/.dsh` mtime 前后不变 | `probe-borrow` |

## 3. 可逆性总表（7 项）

| 项 | 结果 |
|---|---|
| 无主 timer | ✅ dispose 后三计数归零，子进程 **53 ms** 自然退出 |
| load→dispose→load→dispose | ✅ routes/policies/contexts/tools/timers/signals **全 0**；endpoint/credential 已清除 |
| inject 域重入 ×3 | ✅ `registered` **恒为 1**（disposer 对称，无泄漏） |
| 异步未完成时 dispose | ✅ **0 注册**（`disposed` 标志）；无 unhandledRejection |
| 双实例 | ✅ A 的 job 不被 B 取走 |
| 全局副作用 | ✅ `process.env` 差集空；process 监听 0→1→0；`scrub-env` 不改 `process.env` |
| 模块级可变状态 | ✅ 仅 2 项不可变常量（`MUTATING_TOOLS`、`OWNER_PRINCIPAL`） |

## 4. 已关闭的疑似缺口

| 候选 | 裁决 |
|---|---|
| `index.js` 的 `install()` 在 dispose 后仍可能完成并写盘 | **已解决**：`install-prepare.mjs` 有 `signal` 取消边界，`aborted()` 在**任何持久写之前**与异步 import 之后各检查一次 |
| `agent/attach.mjs` 的 `loading` Promise 在 dispose 时未 await | **已解决**：`disposed` 标志 + `probe-inject-flap` B 例实测 0 注册 |
| `agent/tools.js` `SHARED_TOOLS` 仅探针使用 | **已撕**（R6/R7）：`askShared` / `SHARED_TOOLS` / `isSharedIdeTool` 全部删除，全仓 grep 0 命中 |

## 5. 仍然开放的观察项

| ID | 内容 | 状态 |
|---|---|---|
| **WI-051** | inject 域重入此前无探针覆盖（生产 trace 实证 55 秒内 7 次重入） | **已关闭**：`probe-inject-flap` 三例全绿 |
| **WI-043** | `probe-plugin-lifecycle` 的 HMR **二次 unload** 段缺 tool 残留断言 | **已关闭**（R9）：`:375` 补 `toolRegistrations.length === 0` |
| **WI-016** | 真机 Cordis `ctx.inject` 生命周期未实测（C6 用合成 Host 模拟） | **未决**：需重启 Desktop Host，会打断用户当前会话 |
| **WI-030** | `noTakerTimer` 与 ask timer 延迟相等时错误文案由「先注册者」决定 | **不修**：实测时长正确（121.871 ms），仅文案平局不确定；修它会把 `noTakerTimer` 语义耦合到 ask timer |

## 6. 方法学限制

**WI-014**：`process._getActiveHandles()` 在 Node v24.22.3 对 `Timeout` 返回 0，无法直接枚举未清 timer。因此本账本的「无主 timer」结论采用**联合断言**：`snapshot()` 三计数归零 + ask 被拒 + 子进程自然退出（若有未清 `Timeout`，进程会挂到 25 s 看门狗）。此限制已在登记册登记，不影响结论可判定性。
