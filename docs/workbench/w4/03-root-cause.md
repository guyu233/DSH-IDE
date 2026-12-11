# ③ 根因表 · Wave-4（终态）

**规则：** 主智能体裁决分类；分类完成前不得进入根治写操作。
**分类枚举：** `RC-DOC` `RC-CONTRACT` `RC-LIFECYCLE` `RC-PATCH` `RC-DEAD` `RC-ARCH` `RC-PERF` `RC-ENV` `RC-UNKNOWN`

**来源：** 由 [`known-issues.md`](../../known-issues.md) §1.1 的「根因 · 证据」列派生，与登记册单一事实源一致。
**注：** WI-002 / WI-003 的根因字段引 `IDE-DEF-34`（产品缺陷编号）而非 `RC-*`，二者同属 Desktop↔IDE 共存契约，归 `RC-CONTRACT`。

| WI | 根因分类 | 所属簇 | 证据（截断） | 状态 |
|---|---|---|---|---|
| WI-001 | RC-ENV | C-BASELINE | 原证据 `git status`；关闭证据 `7166f78c` | 已根治 |
| WI-002 | RC-CONTRACT | C-INBOX-BLOCK | IDE-DEF-34 | 部分 |
| WI-003 | RC-CONTRACT | C-INBOX-BLOCK | 能力台账 R8 §3（挂载语义 vs 实现） | 部分 |
| WI-004 | RC-DOC | C-DOC-DRIFT | 证据 `docs/workbench/w3/M2-M6-PROGRESS.md:71` | 已根治 |
| WI-005 | RC-DOC | C-DOC-DRIFT | 证据 `docs/workbench/w3/W3-FINAL-JUDGMENT.md:82` | 已根治 |
| WI-006 | RC-ENV | C-BASELINE | 证据 `.gitignore:45`；`git check-ignore` exit 0 | 已根治 |
| WI-007 | RC-DOC | C-BASELINE | — | 已根治 |
| WI-010 | RC-DOC | C-DOC-DRIFT | 证据 `dsh-ide-plugin/README.md:3,5,13`（原） | 已根治 |
| WI-011 | RC-DEAD | C-INBOX-BLOCK | 证据 `agent/tools.js:47,219-222` | 已根治 |
| WI-012 | RC-PATCH | C-BASELINE | 证据 symlink + `cordis.patch.yml`；权威：契约 §0.0「安装可移植 · WI-042 包内携带」 | 待解决 |
| WI-013 | RC-ENV | C-BASELINE | 证据 W4-BASE 回执 §需裁决 4；同根 Wave-3 `RC-W3-06` | 待解决 |
| WI-014 | RC-ENV | C-BASELINE | 证据 W4-REV 回执 §需裁决 1 | 待解决 |
| WI-015 | RC-ENV | C-BASELINE | 证据 W4-REV 回执 §需裁决 2 | 已根治 |
| WI-016 | RC-LIFECYCLE | C-BASELINE | 证据 W4-REV 回执 §需裁决 3 | 未决 |
| WI-017 | RC-DOC | C-DOC-DRIFT | 证据 `dsh-ide-plugin/README.md:296,318`（原） | 已根治 |
| WI-018 | RC-DOC | C-DOC-DRIFT | 证据 `dsh-ide-plugin/README.md:268`（原 261） | 已根治 |
| WI-019 | RC-DEAD | C-INBOX-BLOCK | 证据 `agent/auto-context.mjs`（原 `:220,280,298,324`）；`scripts/probe-spill.test.mjs:119` | 已根治 |
| WI-020 | RC-DEAD | C-INBOX-BLOCK | 证据 `agent/auto-context.mjs:33`（原） | 已根治 |
| WI-021 | RC-ENV | C-BASELINE | 证据 取证 mtime 表（见 [`w4/05`](./workbench/w4/05-tasks-receipts.md) §W4-DEF34 裁决）；同现象见 [`w3/CHECK-REP | 待解决 |
| WI-022 | RC-CONTRACT | C-INBOX-BLOCK | 证据 `agent/inbox.mjs:179-184`（原） | 已根治 |
| WI-025 | RC-ENV | C-BASELINE | 证据 `scripts/dsh-probe-plugin.mjs` 注入 `DSH_PROBE_REAL_HOME` | 已根治 |
| WI-026 | RC-CONTRACT | C-INBOX-BLOCK | 证据 `agent/inbox.mjs:127,131,139`（原） | 已根治 |
| WI-028 | RC-CONTRACT | C-INBOX-BLOCK | 耦合 §4.3；能力台账 §2 `ide_diagnostics` | 已根治 |
| WI-033 | RC-ENV | C-BASELINE | 证据 mtime 09:54/09:55 早于 R3 13:37；当前探针 `probe-import-timing.test.mjs` 有 `finally rmSync` | 已根治 |
| WI-034 | RC-ENV | C-BASELINE | 证据 `dsh-ide-plugin/package.json:39`；`agent/tools.js:31` | 待解决 |
| WI-036 | RC-CONTRACT | C-INBOX-BLOCK | 证据 `agent/tools.js:31` vs 零调用；`agent/attach.mjs` 40 行已无 tools 路径 | 已根治 |
| WI-037 | RC-CONTRACT | C-INBOX-BLOCK | 证据 `agent/tools.js:52-56` | 已根治 |
| WI-038 | RC-CONTRACT | C-INBOX-BLOCK | 证据 `agent/auto-context.mjs:253-258` | 已根治 |
| WI-039 | RC-CONTRACT | C-INBOX-BLOCK | 证据 `agent/tools.js:83-95` | 已根治 |
| WI-040 | RC-DOC | C-DOC-DRIFT | — | 已根治 |
| WI-042 | RC-CONTRACT | C-BASELINE | `launch/app-dir.mjs`；`package.json:files[]` 无 `app/` | 部分 |
| WI-052 | RC-ARCH | C-BASELINE | 证据 `build/gulpfile.ts` 任务清单；`launch/app-dir.mjs:13-23` `isPackagedAppDir` 认 `node_modules.asar`/ | 待解决 |
| WI-043 | RC-DEAD | C-INBOX-BLOCK | 证据 `scripts/probe-plugin-lifecycle.test.mjs:364-376`；`git diff` 证明非 R7 削弱，是既有缺口 | 已根治 |
| WI-044 | RC-DEAD | C-INBOX-BLOCK | 证据 `scripts/probe-scm-status.test.mjs`；实现见 `agent/tools.js` 的 `groupCounts` | 已根治 |
| WI-045 | RC-CONTRACT | C-INBOX-BLOCK | 证据 `agent/auto-context.mjs` `formatContextSnapshot`（`slice` 与 `filter` 顺序） | 已根治 |
| WI-046 | RC-CONTRACT | C-INBOX-BLOCK | 证据 `agent/auto-context.mjs`（单条 ≤200 / 列表项 ≤120 / ≤8 / ≤4 ⇒ 上界 1772 < 2000） | 已根治 |
| WI-047 | RC-CONTRACT | C-INBOX-BLOCK | 证据 `agent/tools.js` `execute`（`resolve(args?.path ?? '.')` 对非字符串抛错） | 已根治 |
| WI-048 | RC-ENV | C-BASELINE | 证据 git status `??` | 已根治 |
| WI-049 | RC-ENV | — | `dsh-cua/lib/bridge.js:396/409`；`getCapabilities()` 正常 | 待解决 |
| WI-050 | RC-ENV | C-BASELINE | 证据 `launch/app-dir.mjs:9-11,30-41`；`launch/install-prepare.mjs:32-42`；`scripts/dsh-clean.mjs:15- | 已根治 |
| WI-051 | RC-DEAD | C-INBOX-BLOCK | 证据 `~/.dsh/dsh-ide-trace.log` 08:53–08:54Z；`agent/attach.mjs` disposer 同步返回 + `disposed` 标志；`scr | 已根治 |

## 分类统计

| 根因分类 | 条数 |
|---|---:|
| `RC-ENV` | 12 |
| `RC-CONTRACT` | 13 |
| `RC-DOC` | 7 |
| `RC-DEAD` | 6 |

| `RC-PATCH` | 1 |
| `RC-LIFECYCLE` | 1 |
| `RC-ARCH` | 1 |

## 已查清的 RC-UNKNOWN（不得再当未知处理）

| 候选 | 结论 | 证据 |
|---|---|---|
| schemastery 双副本 → `instanceof` 失效是否阻断 `config.mjs` | **不阻断** | `Schema.from` 走 `Symbol.for("schemastery")` duck-typing；实测跨副本可识别（WI-023） |
| `globalThis.__schemastery_*` 是否本插件写入 | **不是**，上游行为 | 上游 `schemastery/lib/index.mjs` 明文（WI-024） |
| `config.appDir` 宽松校验是否致空路径启动 | **不会**，下游安全回退 | 实测 `configuredEmpty/NUL/10k => D:\DSH-IDE`（WI-027） |
| `out/vs` 是否可从 Harness 借用 | **不可借用** | Harness `app.asar.unpacked` 只有 `dsh/` 与 `lib/`，无 `vs/` 树（WI-042） |
| `ready-stamp` 是否在 `out/` 消失后失效 | **会**，已正确失效 | `assertReadyStamp` 校验 `isAppDir(appDir)` + `existsSync(cliJs)`（WI-050 期间实测） |
