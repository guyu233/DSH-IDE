# 任务书 W4-INSPECT-R2 — R2 改动后的全项目巡检（变化区 + 邻区）

## 背景
R2 已落地（`C-INBOX-BLOCK` 簇）：
- `agent/inbox.mjs`：`DEFAULT_MAX_PENDING=256` + `maxPending` 覆盖 + 超限立即 reject + 导出 `isLive` + 有限正 timeout 闸（`Number.isFinite(raw) && raw > 0 ? Math.min(raw, 2_147_483_647)`）
- `agent/tools.js`：`SHARED_TOOLS` 成为运行期闸（`askShared`），删 `isSharedIdeTool` 导出
- `agent/auto-context.mjs`：删 5 个零调用符号（`appendToolNotice`/`formatDiagnosticsBlock`/`maybeSpillDiagnostics`/`safeFilePart`/`DIAG_SPILL_CHARS`）
- `scripts/`：`probe-spill.test.mjs` 删除 → `probe-spill-removed.test.mjs` 新增；`probe-inbox-backpressure.test.mjs` 新增；`probe-ide-tools-registration.test.mjs` 同步

## 任务：按巡检门禁重扫「变化区 + 其邻区」

### 必须重扫的邻区（有调用/配置/事件/依赖关系）
| 邻区 | 与变化区的关系 |
|---|---|
| `index.js` | 创建 inbox、`ctx.effect` 包 `inbox.dispose` |
| `agent/attach.mjs` | 用 inbox 的 `subscribePresence`；用 `tools.js` 的 `IDE_TOOL_NAMES`/`registerIdeTools` |
| `peer/attach.mjs`、`peer/session.mjs` | 把 inbox 交给 `createSession`（`take`/`complete`/`notify`/`snapshot`） |
| `peer/open-routes.mjs`、`peer/startup-routes.mjs` | 调 `inbox.take` |
| `catalog/client.js` | 长轮询 `/ide/take` 与 `/ide/complete` 的节奏 = presence 来源 |

### 必须构造的探测（R2 专属，逐条实测）
1. **背压与 presence 交互**：`maxPending` 满时 `ask` 立即 reject，是否影响 `publishPresence()`（新 ask 不该让 presence 变真）；`take()` 清空队列后 presence 是否恢复。
2. **背压 + dispose**：队列满时 dispose，是否所有 waiter 都被 reject、无 unhandledRejection、`snapshot()` 归零。
3. **timeout 闸回归**：`timeoutMs` 传 `NaN`/`Infinity`/`-Infinity`/`-1`/`0`/`2**31`/`2**31-1`/字符串/`null`/`undefined`，**逐一**测实际等待毫秒，断言：非有限或 ≤0 → 落到 `askTimeoutMs`（用注入 120ms 验证）；`2**31` → 钳到 `2_147_483_647`（不得 clamp 到 1ms）；`2**31-1` → 原样。
4. **timeout 闸 vs noTakerTimer**：`ask` 无 poller 时仍走 `noTakerGraceMs` 快失败（`Math.max(1, Math.min(noTakerGraceMs, timeoutMs))`）——验证该分支在 timeout 闸改造后仍生效且不被 `Math.min(raw, 2^31)` 破坏。
5. **Shared 即时降级**：`isLive()===false` 时 `ide_scm_status`/`ide_terminal_tail` 必须 **< 50 ms** 返回 `{available:false, reason:'no IDE editor peer is polling'}` 且**不调用** `ask`；`isLive` 缺失时（旧 inbox 形状）必须回退到「ask + catch」。
6. **死代码删除连带**：`git grep -n 'isSharedIdeTool'` 应 0 命中（含探针）；`git grep -n 'appendToolNotice\|formatDiagnosticsBlock\|maybeSpillDiagnostics\|safeFilePart\|DIAG_SPILL_CHARS'` 应 0 命中。**动态引用演练**：在 `dsh-ide-plugin` 内搜字符串形式（`'appendToolNotice'`、模板拼接）确认没有配置驱动/字符串键引用。
7. **DEF-34 不回归**：以 T1 数值为基线，复测 `w4-def34-c1.mjs`、`w4-def34-c2.mjs` 必须仍 < 5 ms（不是 20000 ms）。
8. **区域指纹**：重算 `agent`/`scripts`/`root-files` 三区指纹，与 W4-BASE 基线（`agent=4c0ae23a…`、`scripts=7e620ca6…`、`root-files=b919e414…`）对比，说明哪些区变了、哪些区未变（未变区本轮跳过重复扫描）。

### 允许写入
`docs/workbench/w4/receipts/W4-INSPECT-R2.md` 与 `docs/workbench/w4/_probe/w4-r2-*.mjs`。
**严禁**改 `dsh-ide-plugin/**`、`dsh/**`、`src/**`、`docs/known-issues.md`；严禁 git 写操作。

### 验收命令
- `node scripts/dsh-probe-plugin.mjs` → 必须 `87/87 passed` exit 0（你自己跑，记录实际数字）
- 上述 8 条每条的探针命令 + exit code + 关键数字

### 回执
`docs/workbench/w4/receipts/W4-INSPECT-R2.md`：8 条逐条（期望/实测/判定）+ 违规清单（含最小复现）+ 拟登记问题全字段 + 需裁决。

### 禁止
- 不启动 Desktop / IDE / Computer Use
- 不重复跑未变区（`launch/`、`shared/`、`peer/` 源码未变 → 只做「邻区接口契约」验证，不做全量重扫）
- 无实测不得下结论
