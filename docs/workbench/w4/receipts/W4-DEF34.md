# 回执 W4-DEF34 — 隐藏缺陷探测（P0 共存断点）

- **任务 ID**：W4-DEF34
- **产出物路径**：`docs/workbench/w4/receipts/W4-DEF34.md`；`docs/workbench/w4/_probe/w4-def34-*.mjs`
- **执行环境**：Windows / pwsh 7.7.1 / Node v24.22.3；未启动 Desktop / IDE / Computer Use；全部 fake inbox / fake tools；耗时均 `performance.now()` 实测。
- **重要时间线**：首轮读取源码时 `attach.mjs` 仍 presence→`registerIdeTools(7)`、`auto-context.mjs` 仍 `await` inbox（pre 20 s / format 20 s / diagnostics 15 s / refresh 20 s）。本轮执行期间工作树被并行修改：`auto-context.mjs` mtime `2026/12/11 12:12:54`、`attach.mjs` mtime `2026/12/11 12:15:12`，当前实现已把 shared registry 保持干净且 pre/post 改为 fire-and-forget。**因此本回执同时记录 T0（修复前源码快照）实测与 T1（当前工作树）复测**；两者均非推算。

## 1. 验收命令原文 + 输出（每用例 ≤5 行）

### C1 pre-execute 阻塞（T0 修复前 / T1 当前）

命令：`node docs/workbench/w4/_probe/w4-def34-c1.mjs`

```text
T0: preExecuteMs=20015.06; snapshotAfter={pending:0,waiters:1,pollers:1,live:true}; verdict=违反契约（ide.context 20s await）
T1: preExecuteMs=0.16;    snapshotAfter={pending:0,waiters:1,pollers:0,live:true}; verdict=符合契约（hook 不再 await inbox）
```

### C2 串行叠加（T0 / T1）

命令：`node docs/workbench/w4/_probe/w4-def34-c2.mjs`

```text
T0: preSeries(3)=24032.28ms（backoff 抑制后仅 1 次 20s 入队）；writeTurn total=22031.35ms（format 20s 命中，diagnostics 抛错后短路）
T0: upperBoundMs=75000 = pre20 + format20 + diagnostics15 + refresh20（静态时间窗；非实测总时长）
T1: preSeries(3)=0.17ms；writeTurn total=0.44ms；verdict=符合契约（fire-and-forget）
```

### C3 IDE-only 无快失败（T0 可达路径 / T1 当前 shared registry）

命令：`node docs/workbench/w4/_probe/w4-def34-c3.mjs`；`node docs/workbench/w4/_probe/w4-def34-c3-c5-presence.mjs`

```text
T0: direct registerIdeTools + ide_diagnostics.execute → 30009.53ms rejected（默认 ask 30s，无 Desktop 快失败）
T1: shared registry registeredCount=0（presence=false 与 presence=true 均为 []）→ C3 路径当前不可从 Desktop 触发
T1 判定：符合契约（shared registry 不再挂载 ide_*；direct execute 30s 仅为未来 session-scoped 工具的风险）
```

### C4 Shared 降级失效（T0 可达路径 / T1 当前 shared registry）

命令：`node docs/workbench/w4/_probe/w4-def34-c4.mjs`

```text
T0: ide_scm_status.execute → 30009.55ms 后返回 {available:false, reason:'IDE did not answer ide.scmStatus within 30000ms'}（空等 30s 才降级）
T1: registerIdeTools 未被 presence 调用；shared registry 无 ide_scm_status，故该 30s 路径当前不可从 Desktop 触发
T1 判定：符合契约（shared registry 干净）；残留风险：若未来 session-scoped mount 复用 tools.js，仍需即时降级
```

### C5 无 IDE 时是否挂载

命令：`node docs/workbench/w4/_probe/w4-def34-c5.mjs`；`node docs/workbench/w4/_probe/w4-def34-c3-c5-presence.mjs`

```text
T0: presence=false → registeredCount=0（与台账「Shared 无 IDE 仍挂」不符，违反契约）
T1: presence=false → registeredCount=0；presence=true → registeredCount=0（shared registry 保持 Desktop-clean）
T1 判定：符合契约（presence 不再触发全量挂载；Shared 工具改由未来 session-scoped 机制承载）
```

### C6 队列无上限

命令：`node docs/workbench/w4/_probe/w4-def34-c6.mjs`

```text
200 concurrent asks: enqueue=3.11ms; peak={pending:200,waiters:200,pollers:0,live:false}
settle=2003.41ms（noTakerGrace=2s 后 200/200 快速失败）; heapUsedDelta=835152 bytes
verdict=违反契约：pending/waiters 无上限、无背压；实测内存增量 ~0.84 MiB/200 asks
```

### 默认常量校验

命令：`node docs/workbench/w4/_probe/w4-def34-constants.mjs`

```text
createInbox() 无 options：askMs=2001.54（no-taker grace 2s）；错误文本含 within 30000ms，静态默认 ask=30000ms
静态：DEFAULT_ASK_TIMEOUT_MS=30000, DEFAULT_POLL_TIMEOUT_MS=25000, DEFAULT_NO_TAKER_GRACE_MS=2000, PRESENCE_GRACE_MS=35000, NO_TAKER_STALE_MS=5000
auto-context 静态：ide.context=20_000ms；ide.format=20_000ms；ide.diagnostics=15_000ms
```

## 2. 结论

- **T0（缺陷快照）**：C1/C2/C3/C4/C5/C6 全部违反契约 §0.0；最坏耗时按静态时间窗 `3×20s + 20s + 15s + 20s = 115s`（3 次 pre + write post 的 format/diagnostics/refresh），另加 IDE-only 工具 `30s`。实测单条 pre=20.015s、IDE-only=30.010s、Shared 30.010s 才降级、200 asks 队列无上限。
- **T1（当前工作树）**：C1/C2/C3/C5 已在 shared-agent 路径符合契约；`attach.mjs` 不再 presence-mount 7 个工具，`auto-context.mjs` pre/post 不再 `await` inbox。**仍需人手真机验收** IDE 开着时 Desktop 发消息与写工具回合不被阻塞。
- **T1 残留**：C4 的 `tools.js` `{available:false}` 仍只在 ask 抛错后返回（direct 路径 30s）；C6 inbox 队列仍无背压。二者当前不直接命中 Desktop shared registry，但属于未来 session-scoped 挂载与 IDE 高频 dirty push 的风险项。
- **未测（纯 Node 无法复现）**：真 Desktop Composer sending 状态、上游 0 bytes、IDE 真窗口 long-poll 节奏；建议最小真机步骤见「需裁决问题」。

## 3. 拟登记问题（登记册全字段）

| 字段 | 值 |
|---|---|
| ID 建议 | `IDE-DEF-34` |
| 描述 | 装 `dsh-ide` 后 Desktop 发消息卡住（T0 已实测：pre-execute 20.015s、write post 22.031s、IDE-only 30.010s；T1 shared-agent 路径已改 fire-and-forget，待人手验收） |
| 类型 | P0 共存断点 / 性能 / 宿主隔离 |
| 最小复现 | T0：fake presence（take(1)+hung poller）→ `tools/pre-execute` → 20.015s；当前：`node docs/workbench/w4/_probe/w4-def34-c1.mjs` |
| 期望 vs 实际 | 期望 Desktop 回合不被 IDE inbox 往返阻塞（§0.0）；T0 实测 20–30s，T1 实测 0.16ms（pre）/0.44ms（写回合） |
| 根因+证据位置 | T0：`dsh-ide-plugin/agent/auto-context.mjs` pre/post `await inbox.ask`；`attach.mjs` presence→`registerIdeTools(7)`；`tools.js` IDE-only 无快失败；`inbox.mjs` 默认 ask 30s + 单队列无上限。T1：`attach.mjs:8-20,44-69`、`auto-context.mjs:147-153,171-` 已修 shared-agent 路径 |
| 簇ID | `CLUSTER-DEF34` |
| 关系 | 归属 M4 auto-context 副作用；与 `IDE-DEF-26`（warm↔push 序）、NP-4 同轴；修复后与 DEF-29/30/32 独立 |
| 状态 | T1 代码已落 · **余人手验收**（T0 全部违反；T1 主路径符合，残留 C4/C6 需裁决） |
| 影响面 | Desktop 与 IDE 共用 Host Agent；T0 时所有 Desktop tools 回合受影响；T1 影响收敛至未来 session-scoped `ide_*` 与 inbox 背压 |
| 优先级 | P0（宿主共存）/ 残留 C6 建议 P1 |

## 4. 需裁决问题

1. **T0/T1 双快照采信**：本轮执行期间源码被并行修改；建议主智能体按工作树最终 mtime 采信 T1，T0 作为缺陷根因证据保留。
2. **C4 残留**：`tools.js` Shared 降级仍要等 30s（direct 路径 30.010s）。是否要求在 session-scoped mount 前改为「未确认 take 即 `{available:false}`」？建议：是。
3. **C6 背压**：200 ask 峰值 `pending=200/waiters=200`/`+0.84 MiB`。是否给 inbox 加上限/每会话配额？当前无上限，建议 P1。
4. **真机最小验收（不可由本探针替代）**：保持 IDE 窗口打开且 long-poll 活跃 → Desktop 发 1 条会触发 tool 的消息 → Composer 不应停在 sending；再做 1 次 `write` 工具回合，确认不出现 20s/15s/20s 串行等待；最后连续关闭 IDE 再发消息，确认无残留 30s ask。
