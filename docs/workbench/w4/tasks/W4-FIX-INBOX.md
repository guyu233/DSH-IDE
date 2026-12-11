# 任务书 W4-FIX-INBOX — R2：按簇根治 `C-INBOX-BLOCK`

## 簇定义（主智能体裁决，一次覆盖全簇，禁止分次孤立修）

| 成员 | 症状 | 现状 |
|---|---|---|
| **WI-002** | Desktop 回合被 IDE inbox 阻塞 | 代码已由并行写入者改（fire-and-forget + 不共享挂载），**未验收**，余真机 |
| **WI-003** | 台账 §2 >「Shared 常驻 + IDE-only 按需」未实现 | 共享注册表当前零 `ide_*`（共存优先，正确），但「session-scoped」尚无实现，`{available:false}` 仍只在抛错后返回 |
| **WI-011** | `tools.js:47 SHARED_TOOLS` 运行期零消费者 | 未处理 |
| **WI-019** | `auto-context.mjs` 四个零调用函数 + `probe-spill` 红（**门禁红**） | 未处理 |
| **WI-020** | `DIAG_SPILL_CHARS` 零消费者 | 未处理 |
| **WI-022** | `inbox` 队列无背压 | 未处理 |

## 任务（三件，按序，每件独立验收）

### T1 — 门禁先回到全绿（P0，必须先做）
`probe-spill.test.mjs` 当前断言 `maybeSpillDiagnostics` 被调用一次，但该路径已随 DEF-34 的 fire-and-forget 改造失效。

**做法（二选一，需在回执里说明选了哪个并给理由）**：
- **B 案（推荐）**：把 `probe-spill.test.mjs` 改写为**反向断言**——断言 `agent/auto-context.mjs` 中**不再存在** spill/notice 路径（`assert.doesNotMatch(src, /maybeSpillDiagnostics/)`），并把探针改名为 `probe-spill-removed.test.mjs`（同步更新 `dsh-probe-plugin.mjs` 无需改，它是目录扫描）。
- **A 案**：若判定「回贴 diagnostics 仍是产品需求」，则把它改造成**非阻塞的下一回合注入**（写进 `systemPrompt.context` 而非 tool result），并保留 spill——**此为架构改动，须先经主智能体批准，不得直接实施**。

**验收**：`node scripts/dsh-probe-plugin.mjs` → `<N>/<N> offline probes passed`，exit 0，**N 必须 ≥ 86 且失败数 0**。

### T2 — 删死代码（依赖 T1 通过）
在 `agent/auto-context.mjs` 删除：`appendToolNotice`（约 `:220`）、`formatDiagnosticsBlock`（约 `:280`）、`maybeSpillDiagnostics`（约 `:298`）、`safeFilePart`（约 `:324`）、常量 `DIAG_SPILL_CHARS`（约 `:33`）。

**删除演练（必须先做，任务书强制）**：
1. `git grep -n 'appendToolNotice\|formatDiagnosticsBlock\|maybeSpillDiagnostics\|safeFilePart\|DIAG_SPILL_CHARS' -- dsh-ide-plugin` → 记录命中清单（应只有自身定义 + `probe-spill`）。
2. 若命中其它文件（含 `probe-spill`）→ **停止**，先处理调用方，不得直接删。
3. 删后重跑 T1 验收命令。

**验收**：`git grep -n ...` 命中 0 行（除已改写的反向断言探针里的字符串字面量，需在回执里单列说明）；`dsh:probe-plugin` 仍全绿。

### T3 — 补齐 `C-INBOX-BLOCK` 的两条实质缺口
1. **背压（WI-022）**：`createInbox` 的 `pending` 加硬上限（建议 `DEFAULT_MAX_PENDING = 256`，可 options 覆盖），超限时 `ask` **立即 reject**（错误文本含 `inbox queue full`），不静默丢。已入队但超限的既有 job 不受影响。
2. **Shared 即时降级（WI-003 的残留）**：`agent/tools.js` 的 `ide_scm_status` / `ide_terminal_tail`，在 `inbox.isLive()` 为假时**不调用 `ask`**，直接返回 `{ available: false, reason: 'no IDE editor peer is polling' }`。`isLive` 若未暴露需在 `createInbox` 返回值中补（现已有内部 `isLive`，需导出）。

**验收命令（必须全部 exit 0 且输出可判定）**：
```
node scripts/dsh-probe-plugin.mjs                      # 全绿，失败 0
node docs/workbench/w4/_probe/w4-def34-c6.mjs          # 200 asks → 必须有拒绝，peak pending <= 256
```
外加**新增探针** `dsh-ide-plugin/scripts/probe-inbox-backpressure.test.mjs`：
- 断言并发 300 ask 时，`snapshot().pending <= 256`，且至少 44 个 ask 被 reject（错误含 `inbox queue full`）
- 断言 `dispose()` 后 `snapshot()` 归零、无 unhandledRejection
- 断言 `isLive()===false` 时 `ide_scm_status.execute` 在 **< 50 ms** 内返回 `{available:false}`（用 `performance.now()` 实测）

## 回执格式
`docs/workbench/w4/receipts/W4-FIX-INBOX.md`：
```
任务 ID: W4-FIX-INBOX
产出物路径:
T1 验收: <命令原文> → <exit code + 关键输出行>
T2 删除演练: <git grep 命中清单> / <删后命中行数>
T3 验收: <三条命令原文 + exit + 关键输出>
diff 摘要: <改了哪些文件、增删行数>
回归守卫: <dsh:quality 结果>
结论: 通过 / 失败 / 阻塞
对工作台建议变更: <含拟登记/关闭的 WI 行与状态>
需裁决问题:
```

## 禁止项
- **不得**用新补丁掩盖旧补丁（例：为了绕过 `probe-spill` 红而直接 `skip` 该探针 → 直接打回）
- **不得**改 `dsh/**`、`src/**`、`docs/known-issues.md`（登记册只有主智能体能改）
- **不得** commit / push
- **不得**启动 Desktop / IDE / Computer Use
- 每个写操作后必须重跑 `dsh:probe-plugin`；不做「攒着最后一起测」
- 报告里禁止「代码整洁/功能正常」这类语义描述
