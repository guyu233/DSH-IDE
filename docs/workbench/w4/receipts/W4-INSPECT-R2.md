# W4-INSPECT-R2 回执 — R2 改动后巡检（变化区 + 邻区）

- 任务 ID：W4-INSPECT-R2
- 执行时间：2026-12-11（Asia/Shanghai）
- 环境：Windows / pwsh 7.7.1 / Node v24.22.3 / ESM；未启动 Desktop / IDE / Computer Use。
- DSH_HOME 隔离：全部 Node 探针显式设 `$env:DSH_HOME = Join-Path $env:TEMP 'w4-r2-home-dbcc3d75-a7e0-4441-b865-cd63987ad24b'`；唯一例外是 `node scripts/dsh-probe-plugin.mjs` 门禁（用默认真实 `%USERPROFILE%\.dsh`，因其子探针 `probe-import-timing.test.mjs` 依赖真实 profile 解析 `@deepseek-ai/schemastery`；实测空 DSH_HOME 下该探针 1/87 失败，见「需裁决」第 1 条）。
- 写入范围：`docs/workbench/w4/receipts/W4-INSPECT-R2.md` 与 `docs/workbench/w4/_probe/w4-r2-*.mjs`（共 10 个探针文件）。未改 `dsh-ide-plugin/**`、`dsh/**`、`src/**`、`docs/known-issues.md`；无 git 写操作。
- 所有耗时均由 `performance.now()` 实测，单位 ms；无推算。

## 门禁基线

`node scripts/dsh-probe-plugin.mjs`：exit `0`，`87 offline probes passed`（最终复跑；同命令在隔离空 DSH_HOME 下 `1/87 failed`，唯一失败 `probe-import-timing.test.mjs: cannot resolve @deepseek-ai/schemastery`，为环境问题，见需裁决）。

## 8 条逐条判定

| # | 期望 | 实测（关键数字 / 命令 / exit） | 判定 |
|---|---|---|---|
| 1 | 背压满时 `ask` 立即 reject、不使 presence 变真；`take()` 清空后 presence 恢复 | `node docs/workbench/w4/_probe/w4-r2-backpressure-presence.mjs` → exit 0：`maxPending=2`，满时 `snapshot={pending:2,waiters:2,pollers:0,live:false}`, `isLive()=false`, 第 3 个 ask `rejected: inbox queue is full (2/2)`；`take()` 两次后 `snapshot={pending:0,waiters:2,live:true}`, `presence=[false,true]`, 两个 ask 均 resolved | 通过 |
| 2 | 满队列 dispose：所有 waiter 被 reject、无 unhandledRejection、`snapshot()` 归零 | `node docs/workbench/w4/_probe/w4-r2-backpressure-dispose.mjs` → exit 0：20 asks / `maxPending=4`，peak `{pending:4,waiters:4}`；dispose 后 4 个 pending waiter → `rejected:dsh-ide inbox disposed`，16 个超额 ask → `rejected:inbox queue is full`（立即拒绝，先于 dispose）；`after={pending:0,waiters:0,pollers:0,disposed:true,live:false}`, `unhandledRejection=0` | 通过 |
| 3 | timeout 闸：NaN/Infinity/-Infinity/-1/0/字符串/null/undefined → 落到注入 `askTimeoutMs=120`；2\*\*31 → 钳到 2147483647（不得 1ms）；2\*\*31-1 → 原样 | `node docs/workbench/w4/_probe/w4-r2-timeout-gate.mjs` → exit 0（10/10 符合契约）；8 个 fallback 类实测 `121.927/125.585/126.299/124.048/125.269/123.163/124.001/123.611 ms`，错误均含 `within 120ms`；2\*\*31 与 2\*\*31-1 用 active poller + 250ms abort 验证：abort 前 `waiters=1` 未超时，`253.625/264.171ms` 时 cancelled（非 1ms/120ms 快失败）。补充 `node .../w4-r2-timeout-string.mjs` exit 0：`'10'/'abc'/''/'Infinity'` 全落 120ms | 通过 |
| 4 | `noTakerTimer` = `Math.max(1, Math.min(noTakerGraceMs, timeoutMs))` 在 timeout 闸后仍生效；NaN 不 30s 空等；极小 timeout=1 正确；grace>timeout 以 timeout 为准 | `node docs/workbench/w4/_probe/w4-r2-timeout-notaker.mjs` → exit 0（5/5 符合契约）：①无 poller + NaN + grace=150/ask=120 → `121.871ms` 快失败（不是 30s，也不是 1ms）；②NaN + grace=120/ask=60000 → `124.577ms` 且含 `no editor peer`；③timeout=1 → `16.089ms`（1ms timer + 事件循环开销，<100ms）；④grace=200/timeout=80 → `93.345ms`（timeout 胜出/平局，非 200ms）；⑤grace=80/timeout=200 → `93.360ms` + `no editor peer`（grace 胜出）。关键发现：当两个 timer 延迟相等时（如 ①④③），先注册的 ask timer 可能抢到错误文案，但时长正确，非缺陷 | 通过 |
| 5 | `isLive()===false` 时两个 Shared 工具 <50ms 返回 `{available:false, reason:'no IDE editor peer is polling'}` 且不调用 ask；无 isLive 时回退 ask+catch | `node docs/workbench/w4/_probe/w4-r2-shared-fallback.mjs` → exit 0：`ide_scm_status=0.036ms`, `ide_terminal_tail=0.008ms`, `askCalls=0`；无 isLive 回退 `result={available:false,reason:'legacy failure'}, askCalls=1` | 通过 |
| 6 | `git grep isSharedIdeTool` 0 命中；5 个 spill 符号 0 命中；动态/字符串引用演练无配置驱动引用 | `git grep -n 'isSharedIdeTool' -- dsh-ide-plugin` → exit 1（0 命中）；`git grep -n 'appendToolNotice\|formatDiagnosticsBlock\|maybeSpillDiagnostics\|safeFilePart\|DIAG_SPILL_CHARS' -- dsh-ide-plugin` → exit 1（0 命中）。`node docs/workbench/w4/_probe/w4-r2-deadcode-sweep.mjs D:\DSH-IDE` → exit 0：生产代码 0 命中、plugin 生产代码字符串/拼接引用 0。**注意**：未跟踪的 `probe-spill-removed.test.mjs` 含 5 个符号作为**反向断言测试字面量**（第 17-21 行），git grep 因文件未跟踪不计入；不是生产/配置引用 | 通过（字面量事实记入拟登记问题¹） |
| 7 | DEF-34 不回归：C1/C2 <5ms（基线 T1 C1=0.16ms, C2 pre=0.17ms/write=0.44ms） | `node docs/workbench/w4/_probe/w4-def34-c1.mjs` → exit 0：`preExecuteMs=0.12ms`（<5ms），verdict 符合契约；`node docs/workbench/w4/_probe/w4-def34-c2.mjs` → exit 0：`preSeries(3).totalMs=0.19ms`, `writeTurn.totalMs=0.33ms`（均 <5ms），verdict 符合契约 | 通过 |
| 8 | 区域指纹重算 agent/scripts/root-files，与 W4-BASE 对比，列出变化文件清单 | `node docs/workbench/w4/_probe/w4-r2-fingerprint.mjs D:\DSH-IDE` → exit 0：`agent=ccd0800e...`（BASE `4c0ae23a...`，文件数 4→4）；`scripts=850c976f...`（BASE `7e620ca6...`，92→94）；`root-files=1d650008...`（BASE `b919e414...`，6→7）。变化文件清单见下节 | 通过（指纹变化均归因已记录） |

## 区域指纹详情

聚合算法：按相对路径排序后对 `"<rel>\0<sha256(content)>\n"` 逐行拼接再 sha256（同 W4-BASE）。

| 区域 | W4-BASE | W4-INSPECT-B（中间态） | R2 当前 | R2 是否变化 |
|---|---|---|---|---|
| agent (4) | `4c0ae23a...` | `c4f5ab2c...` | `ccd0800e0e906a766101eb224ab583db8a3fd76295461f9b91a56eaae353a9c6` | **变了**（R2 改 `inbox.mjs`/`tools.js`/`auto-context.mjs`） |
| scripts (94) | `7e620ca6...` (92) | `766b5ae6...` (93) | `850c976fdebac71f7b07b3cd6b3c844768b57f99209c89dc83ba87f10e042d84` | **变了**（R2 增删探针，见清单） |
| root-files (7) | `b919e414...` (6) | `1d650008...` (7) | `1d6500080d0a0b40420de796f738c34a44bd273fb77dd6cca02aaf5139aedebd` | R2 未变（hash 与 INSPECT-B 一致；BASE→INSPECT-B 的变化由并行写入 `LAYERS.md`/`README.md` 引起） |

**变化的文件清单（R2 引入，相对 W4-INSPECT-B）：**

`agent/`（R2 修改 3 个，INSPECT-B 已改 2 个）:
- `agent/inbox.mjs` — R2：DEFAULT_MAX_PENDING/maxPending/maxPending reject/isLive/timeout 闸
- `agent/tools.js` — R2：SHARED_TOOLS 运行期闸 + isLive 即时降级 + 删 isSharedIdeTool
- `agent/auto-context.mjs` — R2：删 5 个零调用 spill 符号（INSPECT-B 时已因并行写入变化）

`scripts/`（R2 变化 4 个）:
- `scripts/probe-spill.test.mjs` — **删除**（157 行旧正向断言）
- `scripts/probe-spill-removed.test.mjs` — **新增**（78 行反向断言）
- `scripts/probe-inbox-backpressure.test.mjs` — **新增**（101 行）
- `scripts/probe-ide-tools-registration.test.mjs` — 修改（删 `isSharedIdeTool` 探针断言）

`root-files/`: R2 无变化。

**未变区**（catalog/launch/peer/shared）按任务书「不重复跑未变区」要求，仅做邻区接口契约验证：`node docs/workbench/w4/_probe/w4-r2-neighbor-contract.mjs D:\DSH-IDE` → exit 0（6/6 符合契约）。发现任务书对邻区关系的两处描述已过时：① `peer/open-routes.mjs`、`peer/startup-routes.mjs` 不直接调 `createSession` / `inbox.take`（实际由 `peer/attach.mjs` 创建 session 并注入 inbox，路由仅用 handlers）；② `catalog/client.js` 无 `/ide/take`、`/ide/complete` 字面量（presence 由 `peer/session.mjs` long-poll 驱动）。接口契约本身未破坏。

## 违规清单

无。本巡检仅写入允许路径（本回执 + 10 个 `w4-r2-*.mjs` 探针）；未改 `dsh-ide-plugin/**`、`dsh/**`、`src/**`、`docs/known-issues.md`；未执行任何 git 写操作（无 commit/stash/checkout/clean/rm）；未启动 Desktop / IDE / Computer Use。

## 拟登记问题（全字段）

### 问题 1：`probe-spill-removed.test.mjs` 含 5 个符号字面量，与任务书「git grep 0 命中（含探针）」的字面要求冲突

- **标题**：反向断言探针的符号字面量使「含探针 0 命中」不可兼得
- **现象**：`git grep -n 'appendToolNotice\|formatDiagnosticsBlock\|maybeSpillDiagnostics\|safeFilePart\|DIAG_SPILL_CHARS' -- dsh-ide-plugin` exit 1（0 命中，因 `probe-spill-removed.test.mjs` 未跟踪）；但原始文件系统扫描（`w4-r2-deadcode-sweep.mjs`）在该探针第 17-21 行发现 5 个符号字符串字面量（测试断言数据）。
- **复现**：`node docs/workbench/w4/_probe/w4-r2-deadcode-sweep.mjs D:\DSH-IDE` → `testLiteralHits` 含 5 行；`git grep ... -- dsh-ide-plugin` → exit 1。
- **期望**：任务书 §6 要求「git grep 0 命中（含探针）」；字面理解为所有探针文件中也不得出现符号文本。
- **实际**：反向断言探针必须引用符号名才能断言其不存在；这是测试范式固有矛盾。git grep 因文件未跟踪恰好 0 命中；生产代码 + 动态引用演练 0 命中。
- **判定**：按动态引用演练的意图（配置驱动/字符串键引用）为通过；按字面「含探针 0 命中」则不可满足。需裁决口径。
- **建议**：若要求字面 0 命中，将 5 个符号拆成字符数组拼接（如 `'append'+'ToolNotice'`）或 base64 解码；否则在任务书澄清「含探针」指 git 跟踪探针，测试字面量豁免。
- **严重度**：低（仅测试字面量，非生产代码、非配置驱动引用）。
- **归属**：W4-FIX-INBOX / probe-spill-removed.test.mjs。

### 问题 2：`nodeTakerTimer` 与 ask timer 延迟相等时错误文案归属不稳定

- **标题**：timeout=grace 时快失败错误文案可能是通用 timeout 而非 no-peer
- **现象**：`askTimeoutMs=120, noTakerGraceMs=150, timeoutMs=NaN` → 两 timer 均 ~120ms；实测 `121.871ms` 返回 `within 120ms`（ask timer 先注册先触发），而 `noTakerGraceMs=120 < askTimeoutMs=60000` 时返回 `no editor peer is polling`。
- **复现**：`node docs/workbench/w4/_probe/w4-r2-timeout-notaker.mjs`，case R2-04a vs R2-04a2。
- **期望**：任务书 §4 只要求「该分支生效且不被破坏」——时长正确即可。
- **实际**：时长正确（均 ~120ms 快失败），仅文案在平局时不确定；非功能缺陷。
- **判定**：符合契约（巡检探针已按「平局文案任一」断言）。
- **建议**：如产品要求稳定文案，可让 noTakerTimer 在注册前先 `clearTimeout(timer)` 或调整触发顺序；当前无需改动。
- **严重度**：低。
- **归属**：agent/inbox.mjs:201-216。

### 问题 3：任务书邻区关系描述与当前工作树不符

- **标题**：任务书 §"必须重扫的邻区" 两处描述已过时
- **现象**：① `peer/open-routes.mjs` / `peer/startup-routes.mjs` 不直接调 `createSession` / `inbox.take`（实际在 `peer/attach.mjs:136`）；② `catalog/client.js` 无 `/ide/take` / `/ide/complete` 字面量（presence 由 `peer/session.mjs:296` long-poll 驱动）。
- **复现**：`node docs/workbench/w4/_probe/w4-r2-neighbor-contract.mjs D:\DSH-IDE`，case R2-N05/R2-N06。
- **判定**：接口契约未破坏；任务书描述需更新。
- **严重度**：低（文档准确性）。
- **归属**：W4-INSPECT-R2 任务书。

## 需裁决

1. `node scripts/dsh-probe-plugin.mjs` 门禁在隔离空 DSH_HOME 下 1/87 失败（`probe-import-timing.test.mjs: cannot resolve @deepseek-ai/schemastery`），用默认真实 DSH_HOME 下 87/87 通过。本回执取真实 profile 下的 87/87 为验收数字（与 lead 独立复跑一致）。请裁决门禁是否必须接受「空 DSH_HOME + 真实 profile 只读视图」双轨口径。
2. 问题 1 中「含探针 git grep 0 命中」的口径是否需要收紧（当前反向断言探针含符号字面量）。
3. 问题 3 中任务书邻区描述是否需要修订后再归档。
