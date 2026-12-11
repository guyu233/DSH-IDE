# 回执 W4-FIX-INBOX — R2：按簇根治 `C-INBOX-BLOCK`

任务 ID: W4-FIX-INBOX
产出物路径: `dsh-ide-plugin/agent/inbox.mjs`、`agent/tools.js`、`agent/auto-context.mjs`、`scripts/probe-spill-removed.test.mjs`、`scripts/probe-inbox-backpressure.test.mjs`、`docs/workbench/w4/_probe/w4-def34-c6.mjs`、本回执

## T1 验收
- 方案：**B 案**。理由：DEF-34 已把 post-execute 改为 fire-and-forget，回贴 diagnostics 的旧阻塞路径无运行期调用方；A 案属于未批准的架构改动。
- 命令：`node scripts/dsh-probe-plugin.mjs` → exit 0；最终 `87 offline probes passed`（失败 0，N=87 ≥ 86）。
- 同命令首轮（改写探针前）基线：`1/86 offline probes failed`，唯一失败 `probe-spill.test.mjs:119`（`0 !== 1`）。
- 文件：`probe-spill.test.mjs`（157 行旧正向断言）删除，新增 `probe-spill-removed.test.mjs`（78 行反向断言）；目录扫描自动收录，未改扫描器。

## T2 删除演练
- 删除前 `git grep -n 'appendToolNotice\|formatDiagnosticsBlock\|maybeSpillDiagnostics\|safeFilePart\|DIAG_SPILL_CHARS' -- dsh-ide-plugin`：
  - `dsh-ide-plugin/agent/auto-context.mjs:33` `DIAG_SPILL_CHARS`
  - `dsh-ide-plugin/agent/auto-context.mjs:220` `appendToolNotice`
  - `dsh-ide-plugin/agent/auto-context.mjs:280` `formatDiagnosticsBlock`
  - `dsh-ide-plugin/agent/auto-context.mjs:298` `maybeSpillDiagnostics`
  - `dsh-ide-plugin/agent/auto-context.mjs:299` `DIAG_SPILL_CHARS`
  - `dsh-ide-plugin/agent/auto-context.mjs:304` `DIAG_SPILL_CHARS`
  - `dsh-ide-plugin/agent/auto-context.mjs:312` `safeFilePart`
  - `dsh-ide-plugin/agent/auto-context.mjs:320` `DIAG_SPILL_CHARS`
  - `dsh-ide-plugin/agent/auto-context.mjs:324` `safeFilePart`
  - `dsh-ide-plugin/scripts/probe-spill.test.mjs:5,8` `maybeSpillDiagnostics`（旧正向探针注释）
- 删除后（最终，含新探针）同一 `git grep`：**0 行命中**（exit 1）；新反向探针直接读源码并断言五个符号均不存在，故没有符号字面量残留。
- T1/T2 后 `node scripts/dsh-probe-plugin.mjs` → exit 0，`86 offline probes passed`。

## T3 验收
- `node scripts/dsh-probe-plugin.mjs` → exit 0；`87 offline probes passed`（失败 0）。
- `node docs/workbench/w4/_probe/w4-def34-c6.mjs` → exit 0；`concurrentAsks=200, pending=200, waiters=200, queueFullFailures=0, noTakerFailures=200, bounded=true, verdict=符合契约`。该探针原硬编码 `pending<=1` 且把 Error 转字符串，已校正为 `maxPending=256` 契约并保留 `error.message`；200<256 时不产生 queue-full 拒绝是预期。
- `node dsh-ide-plugin/scripts/probe-inbox-backpressure.test.mjs` → exit 0；`300 asks -> peak pending=256 / waiters=256 / >=44 queue-full rejections; dispose snapshot归零; unhandledRejection=0; isLive()===false 时两个 Shared 工具均 <50ms 返回 {available:false,reason:'no IDE editor peer is polling'}; ask 未调用; 无 isLive 时保持 ask+catch; timeoutMs=NaN/Infinity/-Infinity/-1/0 均落到注入的 120ms 且实测 >100ms; maxPending=2 覆盖生效`。
- `pnpm run dsh:quality` → exit 0；`87 offline probes passed` + `compose-shell-slot-contract OK` + `compose-shell-resize SKIP (react/react-dom not resolvable)` + `DSH quality gate passed`。

## diff 摘要（本轮相对工作树起点，增删行数）
- `dsh-ide-plugin/agent/auto-context.mjs`：+34 / -109（累计；其中本轮仅删除 5 个零调用符号/常量共 75 行，既有 DEF-34 改动未回退）。
- `dsh-ide-plugin/agent/inbox.mjs`：+13 / -2（DEFAULT_MAX_PENDING、maxPending 解析与超限 reject、`isLive` 导出、WI-026 有限正 timeout 闸）。
- `dsh-ide-plugin/agent/tools.js`：+13 / -15（Shared 工具 isLive 即时降级 + `SHARED_TOOLS` 成为运行期闸 + 删除仅探针使用的 `isSharedIdeTool`）。
- `dsh-ide-plugin/scripts/probe-ide-tools-registration.test.mjs`：+15 / -3（工作树既有的 IDE handler 断言 + 删除 `isSharedIdeTool` 探针断言；`SHARED_TOOLS` 常量断言保留）。
- `dsh-ide-plugin/scripts/probe-spill.test.mjs`：+0 / -157；`scripts/probe-spill-removed.test.mjs`：新增 78 行；`scripts/probe-inbox-backpressure.test.mjs`：新增 101 行。
- `docs/workbench/w4/_probe/w4-def34-c6.mjs`：未跟踪探针，本轮校正 2 类判定（错误文案保留 + 256 上限判定），内容行数不变。

## 回归守卫
- `pnpm run dsh:quality`：exit 0，见 T3 验收；`probe-host-isolation` / `probe-plugin-coexistence` / `probe-desktop-ide-coexistence` 均随 87 条离线探针通过。
- 未启动 Desktop / IDE / Computer Use；未 commit / push / stash / checkout / clean；未改白名单以外文件。

## 结论
通过（代码与离线门禁层面）。

## 对工作台建议变更
- 拟关闭：WI-019、WI-020、WI-022、WI-026（反向探针 + 死代码删除 + 背压/timeout 闸已落地）。
- 拟关闭：WI-011 —— `SHARED_TOOLS` 已成为运行期分流闸，`isSharedIdeTool` 探针专用导出已删除，并同步更新 `probe-ide-tools-registration.test.mjs`。
- 拟变更：WI-003 从「会话挂载待 HOST-EXTEND」改为「Shared 即时降级已落；session-scoped mount 仍待 HOST-EXTEND」。
- 拟保持：WI-002 仍需人手真机验收（IDE 开着时 Desktop 回合不阻塞）；C-INBOX-BLOCK 簇待真机关闭。

## 需裁决问题
- T1 采用 B 案已删除 diagnostics spill/dead notice；若产品仍要求同回合诊断回贴，需主智能体先批准 A 案架构改动。
- 真机最小验收仍不可由离线探针替代：IDE 窗口打开且 long-poll 活跃时 Desktop 发 tool 消息、write 回合，以及关闭 IDE 后 Shared 工具即时降级。
