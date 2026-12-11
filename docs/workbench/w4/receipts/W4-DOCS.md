# W4-DOCS 回执（R4 · C-DOC-DRIFT）

## 任务

- 任务书：`docs/workbench/w4/tasks/W4-DOCS.md`
- 范围：T1（README WI-010/017/018）→ T2（M2-M6-PROGRESS WI-004）→ T3（W3-FINAL-JUDGMENT WI-005）→ T4（编辑器耦合 WI-028）
- 实现事实基线：七项 `ide_*` 定义保留于 `agent/tools.js`；共享注册表不挂载；`askShared` 无 live IDE 即时降级；四 live probe 位于 `dsh-ide-plugin/scripts/`；post-execute fire-and-forget。

## 验收命令（原文 + exit + 关键输出）

1. `Select-String -Path dsh-ide-plugin/README.md -Pattern 'not registered yet|尚未注册|None registered|impl pending|Shared degrade|Shared 降级'`
   - exit 0（PowerShell 无匹配仍 exit 0）；关键输出：`0`（0 命中）
2. `Select-String -Path dsh-ide-plugin/README.md -Pattern 'session-scoped' -AllMatches | Measure-Object`
   - exit 0；关键输出：`Count=4`（≥ 2）
3. `Select-String -Path dsh-ide-plugin/README.md -Pattern 'dsh-ide-plugin/scripts/probe-'`
   - exit 0；关键输出：`Lines=1 Occurrences=4`（同一行含 4 个 `dsh-ide-plugin/scripts/probe-...` 路径：`probe-bridge.mjs` / `probe-apps.test.mjs` / `probe-launch-focus.test.mjs` / `probe-ide-cdp-blank.mjs`；满足 ≥4）
4. `Select-String -Path docs/workbench/w3/M2-M6-PROGRESS.md -Pattern '已过期'`
   - exit 0；关键输出：`Count=2`（L3 文件头、L74 就地标注）
5. `Select-String -Path docs/workbench/w3/W3-FINAL-JUDGMENT.md -Pattern '3 项|wire alias'`
   - exit 0；关键输出：`Count=2`（L82 `3 项`、L92 `wire alias`）
6. `node scripts/dsh-probe-plugin.mjs`
   - exit 0；关键输出：`87 offline probes passed`（含 `probe-package-manifest`、`probe-locale-sync`、`probe-stable-guide-entries` 全绿）

## 6 处改动 before → after（每处 ≤3 行）

1. `README.md:3`（英文导语）
   before: `ide_*` tools: catalog §2 approved · not registered yet
   after: seven definitions in `agent/tools.js`, not mounted in the shared tools registry（IDE-DEF-34），mount deferred to HOST-EXTEND session-scope。
2. `README.md:5`（中文导语）
   before: 模型 `ide_*` tool：§2 已批准七项 · 代码尚未注册
   after: 七项定义位于 `agent/tools.js`，不挂进共享 tools 注册表（IDE-DEF-34），挂载留给 HOST-EXTEND 的 session-scoped mount。
3. `README.md:13`（Model tools 表行）
   before: None registered (catalog §2: seven approved · impl pending)
   after: Seven `ide_*` definitions in `agent/tools.js`（deferLoading），not mounted in shared tools registry，session-scoped mount deferred。
4. `README.md:296 / :318`（模型工具语义，中英各一处）
   before: IDE-only follow presence, Shared degrade / IDE-only 随 presence，Shared 降级 `{ available: false }`
   after: 不入共享注册表；`ide_scm_status`/`ide_terminal_tail` 由 `askShared` 即时返回 `{ available: false, reason: 'no IDE editor peer is polling' }`；其余五项待 session-scoped mount。
5. `README.md:268`（live probe 路径）
   before: `node scripts/probe-bridge.mjs`, `probe-apps.test.mjs`, `probe-launch-focus.test.mjs`, `probe-ide-cdp-blank.mjs`
   after: 四项全部写成 `node dsh-ide-plugin/scripts/probe-...`。
6. `M2-M6-PROGRESS.md:3-5 + :74`、`W3-FINAL-JUDGMENT.md:82 + :92`、`编辑器耦合.md:154`
   before: `:70` 读 `[data-dsh-search-view]`；peer 依赖 3→2；删 autoLaunch 行；`[IDE] … skipped`
   after: 顶部过期头 + 就地标注；peer **3 项**且 Wave-3 未删 peer；仅删 profile 字段、wire alias 保留；format fire-and-forget / diagnostics 结果不回贴且产品未决（WI-028）。

## 结论

- T1–T4 全部完成；6 条验收命令均满足期望；87/87 回归守卫绿灯，文档改动未影响门禁。
- 建议关闭：WI-004 / WI-005 / WI-010 / WI-017 / WI-018 的文档漂移部分。
- 需裁决：WI-028 产品二选一——恢复 `ide.diagnostics` 同回合回贴（需 HOST-EXTEND session-scoped mount），或确认放弃不回贴；`W3-FINAL-JUDGMENT.md` / `M2-M6-PROGRESS.md` 仅为历史判决就地更正，不重写全文。
- 未改代码、未改 §8 G 表、未做 git 写操作、未启动 Desktop/IDE/CU。
