# DSH-IDE 问题登记册（Known Issues Registry）

> **地位：** 全项目**唯一**问题登记与状态权威（`WI-*`）。缺陷根因编号 `IDE-DEF-*`（→ [`缺陷根因清单`](./DSH-IDE-缺陷根因清单.md)）；工程债 `C*/NP*`（→ [`重构台账`](./DSH-IDE-重构台账.md)）。本册不另立平行产品编号。  
> **索引：** [`README.md`](./README.md)（文件夹地图 §0）· 能力通道定案 → [`给DSH补充能力` §2–§3](./DSH-IDE-给DSH补充能力.md)。  
> **写入纪律：** 只有主智能体能改状态；子智能体只交「拟登记行」。未当场根治 → 必须登记为 `待解决`。  
> **基线备注：** `HEAD=92b3a991` + 工作树大量未提交（2026-12-11 · WI-001）。

## 0. 字段定义（强制）

| 字段 | 取值 |
|---|---|
| `ID` | `WI-NNN`（三位，递增，不复用） |
| `类型` | 文档偏差 / 代码缺陷 / 配置缺陷 / 依赖问题 / 生命周期 / 性能退化 / 隐藏-错误路径 / 隐藏-边界 / 隐藏-时序并发 / 隐藏-状态残留 / 隐藏-契约漂移 / 隐藏-死代码粘连 / 隐藏-全局副作用 |
| `最小复现` | **可执行命令**或**编号步骤**；隐藏问题必须有，否则不予登记 |
| `期望 vs 实际` | 期望引自**文档条款**（给文件+§）；实际引自**实测输出** |
| `根因` | `RC-DOC` / `RC-CONTRACT` / `RC-LIFECYCLE` / `RC-PATCH` / `RC-DEAD` / `RC-ARCH` / `RC-PERF` / `RC-ENV` / `RC-UNKNOWN` + 证据位置 `文件:行` / commit / probe |
| `簇` | 根因簇 ID（`C-*`，见 §2），无则 `—` |
| `关系` | 共享根因 / 因果触发 / 同源 / 相互依赖 |
| `状态` | **待解决** / 根治中 / 已根治 / 未决（附阻塞原因）/ 不修（附理由+影响评估） |
| `影响面` | Desktop 宿主 / IDE 壳 / 插件 L1–L4 / 探针门禁 / 文档 |
| `优先级` | P0 / P1 / P2 / P3 |

---

## 1. 登记表

### 1.1 全部问题（状态列权威；`待解决` 与 `已根治` 共表）

| ID | 问题 | 类型 | 最小复现 | 期望 vs 实际 | 根因 · 证据 | 簇 | 关系 | 状态 | 影响面 | 优先级 |
|---|---|---|---|---|---|---|---|---|---|---|
| **WI-001** | 工作树 ≠ 诚实基线：HEAD `92b3a991` 不含 18 个运行期/权威文档文件，`git archive HEAD` 不可重建可运行插件 | 隐藏-契约漂移 | `git status --porcelain -- dsh-ide-plugin \| Select-String '^\?\?'`（5 项）＋ `git ls-files --error-unmatch docs/README.md`（失败） | `docs/README.md` §5.5「未经用户明确要求，不执行 git commit」＋ Wave-3 §9「索引已可重建」 ⇒ 期望「任一时刻存在可重建基线」；实际 863 项未提交、`dsh-ide-plugin` 内 5 个 `??` | `RC-ENV`（工程债/操作顺序） · 证据 `git status --porcelain` 863 行；`peer/editor-ai-{store,routes}.mjs` 未跟踪但被 `peer/session.mjs:15` import | `C-BASELINE` | **已根治（R5 提交）**：`7166f78c` 提交 162 文件（+11 050 / −1 251）；`git status -- dsh-ide-plugin docs` 归零；`git archive HEAD dsh-ide-plugin` 解出 155 文件，`probe-config-schema` / `probe-plugin-lifecycle` 均 exit 0 | **待解决** | 全项目（构建可复现性） | **P0** |
| **WI-002** | 装 `dsh-ide` 后 Desktop 发消息长时卡住：Agent 回合被 IDE inbox / 共享 `ide_*` 污染 | 隐藏-时序并发 | [`probe-desktop-ide-coexistence`](../dsh-ide-plugin/scripts/probe-desktop-ide-coexistence.test.mjs)；[`W4-DEF34`](./workbench/w4/receipts/W4-DEF34.md) | 契约 §0.0 ⇒ Desktop 不等 IDE | **IDE-DEF-34** | `C-INBOX-BLOCK` | 与 WI-003 同簇 | **代码已落 · 余人手**（不再共享挂载 `ide_*`；pre/post 不 await） | Desktop 宿主 | **P0** |
| **WI-003** | Host tool 过滤机制 vs「同一 Agent Host」通道二分 | 隐藏-契约漂移 | 台账 §2–§3 | **用户定案（2026-12-11）**：**取消过滤**；HOST-TOOL=双方可用；需 IDE=IDE-CAP；编排/确认/子 Agent=DROP；人终端尾改 IDE-CAP | 台账 R8 · §3 | `C-INBOX-BLOCK` | 与 WI-002 | **定案已落文档** · 实现：删 `tools.js` IDE-only 注册、attach 无 presence 过滤、按 §3 表落地 | 插件 L4 | **P1** |
| **WI-004** | `M2-M6-PROGRESS.md` 过期：仍称 `ide.searchView` 读 `[data-dsh-search-view]` DOM 切片，该选择器已不存在 | 文档偏差 | `git grep -n 'data-dsh-search-view'` | 文档 §M4 ⇒ 期望描述当前实现（`ISearchViewModelWorkbenchService.searchModel`）；实际文档写的是已删除的死选择器 | `RC-DOC` · 证据 `docs/workbench/w3/M2-M6-PROGRESS.md:71` | `C-DOC-DRIFT` | 同源（与 WI-005） | **已根治（R4）**：加文件头「已过期」+ 就地 `（**已过期 → 见文件头**）`；`Select-String -Pattern 已过期` → 2 命中 | 文档（工作台） | P1 |
| **WI-005** | `W3-FINAL-JUDGMENT.md` §6 账「peer 依赖 3 → 2」，实际 `package.json.peerDependencies` 仍为 3 项 | 文档偏差 | `node -e "console.log(Object.keys(require('./dsh-ide-plugin/package.json').peerDependencies))"` | Wave-3 §6 ⇒ 期望 2；实际 3（`dsh-subprocess` / `schemastery` / `dsh-tools`） | `RC-DOC` · 证据 `docs/workbench/w3/W3-FINAL-JUDGMENT.md:82` | `C-DOC-DRIFT` | 同源（与 WI-004） | **已根治（R4）**：`W3-FINAL-JUDGMENT.md:82` 改为「**3 项**，Wave-3 未删任何 peer」；`:92` 改为「删 **profile 配置字段** `autoLaunch`；wire alias（`peer/session.mjs:185-190`）保留」 | 文档 / 依赖面 | P2 |
| **WI-006** | 构建产物 `dsh-ide-plugin/dist/*.tgz` 与源码不同步（12:09 构建 vs 12:12–13:04 源码改动）；**`.gitignore:45 dist` 已覆盖，不是入树问题**（原判为误判，已更正） | 隐藏-死代码粘连 | `Get-ChildItem dsh-ide-plugin/dist` | 期望「产物与源码对齐」；原实际 106 701 B 产物早于 R2 源码改动 | `RC-ENV` · 证据 `.gitignore:45`；`git check-ignore` exit 0 | `C-BASELINE` | 共享根因（与 WI-001） | **已根治（R3）**：重跑 `build-plugin.mjs` → **106 258 B / 60 files / sha256 `fc9754d6…`**，与 `dsh-size-audit` 精确字节一致；`tar -tzf` 60 entries / 0 dirs | 体积账 / 产物新鲜度 | P3 |
| **WI-007** | 工作树含 20 个 `D` 删除（`.agents/skills/launch/**`、`docs/DSH-IDE-重构基线.md` 等）未提交，探针与文档引用可能指向已删路径 | 隐藏-死代码粘连 | `git status --porcelain \| Select-String '^ D'` | 期望「文档/脚本引用的路径都存在」；实际 20 条删除未提交，`docs/` 内仍有文档链到 `重构基线.md` | `RC-DOC` / `RC-ENV` · 证据 `git status --porcelain` 20 行 `D`；`docs/README.md` §5.4 已声明吸收但仍可能被旧链接引用 | `C-BASELINE` | **已根治（R5 提交）**：范围内 4 个删除全部入库（3 个已被 `docs/README.md` §5.4 声明吸收的旧文档 + `probe-spill`）；`Select-String` 复查：无任何文档仍链到这 3 个文件 | **待解决** | 文档链接 / 探针 | P2 |
| **WI-010** | **同一文件内自相矛盾**：`dsh-ide-plugin/README.md` 行 3/5/13 称 `ide_*`「未注册 / None registered / impl pending」，行 289/311 又称七项「全部 `deferLoading: true`」。M4 已落，行 3/5/13 是 M4 之前的旧文案 | 文档偏差 | `Select-String -Path dsh-ide-plugin/README.md -Pattern 'not registered\|尚未注册\|None registered\|impl pending'` → 3 行；`Select-String -Pattern 'Model tools \(M4\)'` → 289/311 | 期望「一份文档内部一致」；实际同文件两处相反陈述 | `RC-DOC` · 证据 `dsh-ide-plugin/README.md:3,5,13`（原） | `C-DOC-DRIFT` | 同源（与 WI-004/005） | **已根治（R4）**：`:3`/`:5`/`:13` 改为「七项定义在 `agent/tools.js`、不挂共享注册表（IDE-DEF-34）、留给 HOST-EXTEND session-scoped」；banned-phrase grep **0 命中** | 文档（插件包首屏，对外可见） | **P1** |
| **WI-011** | `agent/tools.js:47` `SHARED_TOOLS` 在运行期**没有任何调用方**；`isSharedIdeTool` 也只被探针调用 | 隐藏-死代码粘连 | 原：`Select-String 'isSharedIdeTool\|IDE_TOOL_NAMES'` → 仅 `tools.js` 与探针 | 期望「常量/导出用于运行期分流」；原实际运行期无分流 | `RC-DEAD` · 证据 `agent/tools.js:47,219-222` | `C-INBOX-BLOCK` | 相互依赖（与 WI-003） | **已根治（R2）**：`SHARED_TOOLS` 成为 `askShared` 的运行期闸（`tools.js:79`）；`isSharedIdeTool` 已删，`git grep` 全仓 0 命中 | 插件 L4 / 探针门禁 | P2 |
| **WI-012** | 插件从**工作树符号链接**加载，而不是 dist 产物：`~/.dsh/profiles/desktop/node_modules/dsh-ide` 是 `SymbolicLink → D:\DSH-IDE\dsh-ide-plugin`；profile 层 `cordis.patch.yml` 末段还手写了 `- id: dsh-ide … config: {appDir: D:\DSH-IDE}`，并带注释「installed plugin cannot discover appDir via pluginRoot/..」 | 配置缺陷 | `(Get-Item "$env:USERPROFILE\.dsh\profiles\desktop\node_modules\dsh-ide").LinkType` → `SymbolicLink`；`Select-String -Path "$env:USERPROFILE\.dsh\profiles\desktop\cordis.patch.yml" -Pattern 'dsh-ide' -Context 2,3` | 期望「profile 安装不可变产物（tgz）」＝契约 **§0.0 安装可移植 P1–P4**（2026-12-11 已落文档）；实际是指向工作树的软链 + 手写 checkout 专用 `appDir` → 插件行为随工作树随时变化，且 `appDir` 是开发机绝对路径，不能随包分发 | `RC-PATCH` / `RC-ENV` · 证据 `profiles/desktop/node_modules/dsh-ide` symlink；`profiles/desktop/cordis.patch.yml` 末段；权威：契约 §0.0「安装可移植」 | `C-BASELINE` | 共享根因（与 WI-001） | **待解决**（**要求已入契约 · 代码/安装路径未改**） | 插件加载来源 / 可复现性 | **P0** |
| **WI-013** | `pnpm.ps1` / `npx.ps1` 的 exit code 不可作门禁真值：`pnpm.ps1` 首轮 exit `-1`，`npx.ps1` 把参数吞成空 | 隐藏-错误路径 | `pnpm run dsh:probe-plugin`（经 `pnpm.ps1`）vs `pnpm.exe run dsh:probe-plugin` | 期望「exit code 反映命令结果」；实际 PowerShell 包装层产生假阴性，同命令换 exe 即 exit 0 | `RC-ENV` · 证据 W4-BASE 回执 §需裁决 4；同根 Wave-3 `RC-W3-06` | `C-BASELINE` | 同源（与 WI-014） | **待解决** | 门禁口径 | P2 |
| **WI-014** | 无法用 `process._getActiveHandles()` 直接计数 Node `Timeout`（v24.22.3 返回 0），timer 泄漏只能靠「进程能否自然退出 + 状态归零」间接判定 | 隐藏-边界（方法学） | 见 [`w4-rev-exit.mjs`](./workbench/w4/_probe/w4-rev-exit.mjs) | 期望「能直接枚举未清 timer」；实际只能联合断言 | `RC-ENV` · 证据 W4-REV 回执 §需裁决 1 | `C-BASELINE` | 同源（与 WI-013） | **待解决**（方法学限制，非代码缺陷） | 探针门禁 | P3 |
| **WI-015** | 探针隔离目录 `%TEMP%\w4-rev-home-*` / `w4-rev-life-*` 残留，无统一清理约定 | 隐藏-状态残留 | `Get-ChildItem $env:TEMP -Filter 'w4-rev-*'` | 期望「探针自清理或登记清理责任」；实际部分保留供复核，无账 | `RC-ENV` · 证据 W4-REV 回执 §需裁决 2 | `C-BASELINE` | 同源（与 WI-033 同类） | **已根治（卫生轮）**：`scripts/dsh-clean.mjs` 纳入 `%TEMP%` 的 `w4-*` / `dsh-ide-probe-*` 等；本轮清掉 157 条 TEMP + 复查 dirs/files=0 | 探针卫生 | P3 |
| **WI-016** | 「真机 Cordis `ctx.inject` 生命周期」未实测：C6 用合成 Host 手动 reverse-dispose 模拟 | 生命周期 | 见 [`w4-rev-lifecycle.mjs`](./workbench/w4/_probe/w4-rev-lifecycle.mjs) | 期望「disposer 归属由真实运行时证明」；实际是合成 ctx | `RC-LIFECYCLE` · 证据 W4-REV 回执 §需裁决 3 | `C-BASELINE` | 因果触发（需重启 Host） | **未决**（阻塞：需重启 Desktop Host，会打断用户当前会话） | 插件 L4 | P2 |
| **WI-017** | 插件 README 的 tool 挂载语义未随 DEF-34 修复同步：`README.md:296` / `:318` 仍写「IDE-only follow presence, Shared degrade to `{available:false}`」，与现行实现（**不** presence-mount，session-scoped 属 HOST-EXTEND）相反。`LAYERS.md:34` 已于 12:20 改写为正确表述，README 未改 | 文档偏差 | `Select-String -Path dsh-ide-plugin/README.md -Pattern 'Shared degrade\|Shared 降级'` | 期望文档 = 实现（不挂 + HOST-EXTEND）；实际 README 仍承诺 presence 挂载 + 降级 | `RC-DOC` · 证据 `dsh-ide-plugin/README.md:296,318`（原） | `C-DOC-DRIFT` | 同源（与 WI-010） | **已根治（R4）**：改为「不入共享注册表；`ide_scm_status`/`ide_terminal_tail` 由 `askShared` 即时 `{available:false, reason:'no IDE editor peer is polling'}`；其余五项待 session-scoped mount」 | 文档（插件包首屏） | **P1** |
| **WI-018** | 插件 README 的 live probe 路径失效：`README.md:261` 把 `probe-bridge.mjs` / `probe-apps.test.mjs` / `probe-launch-focus.test.mjs` / `probe-ide-cdp-blank.mjs` 写成根 `scripts/` 下，实际全在 `dsh-ide-plugin/scripts/` | 文档偏差 | `node -e "for(const p of ['scripts/probe-bridge.mjs','scripts/probe-apps.test.mjs','scripts/probe-launch-focus.test.mjs','scripts/probe-ide-cdp-blank.mjs'])console.log(require('fs').existsSync(p)?'OK':'MISSING',p)"` → 全 MISSING | 期望示例命令可直接执行；实际 4 条路径全部不存在于该位置 | `RC-DOC` · 证据 `dsh-ide-plugin/README.md:268`（原 261） | `C-DOC-DRIFT` | 同源（与 WI-017） | **已根治（R4）**：4 个 live probe 路径改为 `dsh-ide-plugin/scripts/…`；grep `dsh-ide-plugin/scripts/probe-` **4 命中** | 文档（可执行性） | P2 |
| **WI-019** | **DEF-34 修复后遗留死代码 + 门禁红**：四个 spill 函数 + 一常量零调用；`probe-spill` 断言旧阻塞行为 → `1/86 offline probes failed` | 隐藏-死代码粘连 | 原：`node scripts/dsh-probe-plugin.mjs` → `1/86 failed` | 期望「全绿 + 无零调用死函数」；原实际 1 红 | `RC-DEAD` · 证据 `agent/auto-context.mjs`（原 `:220,280,298,324`）；`scripts/probe-spill.test.mjs:119` | `C-INBOX-BLOCK` | **因果触发**（DEF-34 修复的下游） | **已根治（R2）**：删 5 符号（`auto-context.mjs` −75 行）；`probe-spill` → `probe-spill-removed`（反向断言）；`87/87 passed` exit 0 | 插件 L4 / **探针门禁** | **P0** |
| **WI-020** | spill 常量 `DIAG_SPILL_CHARS` 已无有效消费者 | 隐藏-死代码粘连 | 原：`Select-String -Pattern 'DIAG_SPILL_CHARS'` | 期望常量有消费者；原实际只有死函数引用 | `RC-DEAD` · 证据 `agent/auto-context.mjs:33`（原） | `C-INBOX-BLOCK` | 同源（与 WI-019） | **已根治（R2）**：随 WI-019 一并删除，`git grep` 全仓 0 命中 | 插件 L4 | P2 |
| **WI-021** | **并行写入者在会话进行中改插件源码**：12:12–12:20 间 7 个文件被改（`auto-context.mjs` / `attach.mjs` / 两个探针 / `LAYERS.md` / `README.md` / `AGENTS.md`），导致同一轮取证快照不一致（W4-DEF34 被迫 T0/T1 双录）；无锁、无 commit、无通知 | 隐藏-时序并发 | `Get-Item dsh-ide-plugin/agent/*.mjs,README.md,LAYERS.md \| Select LastWriteTime`（对照取证开始 11:55） | 期望「取证窗口内源码稳定」；实际取证期间被改 | `RC-ENV` · 证据 取证 mtime 表（见 [`w4/05`](./workbench/w4/05-tasks-receipts.md) §W4-DEF34 裁决）；同现象见 [`w3/CHECK-REPORT-2026-12-11.md`](./workbench/w3/CHECK-REPORT-2026-12-11.md) §D1 | `C-BASELINE` | 因果触发（污染所有取证） | **待解决** | 全项目 | **P0** |
| **WI-022** | `inbox` 队列无上限/无背压：200 并发 ask → `pending=200` / `waiters=200` / heap +0.84 MiB | 隐藏-时序并发 | 原：`node docs/workbench/w4/_probe/w4-def34-c6.mjs`；现：`node dsh-ide-plugin/scripts/probe-inbox-backpressure.test.mjs` | 期望「有上限」；原实际 `pending.push` 无检查 | `RC-CONTRACT` · 证据 `agent/inbox.mjs:179-184`（原） | `C-INBOX-BLOCK` | 同源（与 WI-002/003） | **已根治（R2）**：`inbox.mjs:25 DEFAULT_MAX_PENDING=256`、`:40-42`、`:130-132` 超限立即 reject；实测 300 ask → peak 256 / ≥44 queue-full | 插件 L4 / Host 内存 | P1 |
| **WI-025** | `probe-import-timing` 依赖 `DSH_PROBE_REAL_HOME`（真实 profile 目录），纯隔离环境不可判 | 隐藏-边界（探针可移植性） | 原：`node dsh-ide-plugin/scripts/probe-import-timing.test.mjs`（不设 `DSH_PROBE_REAL_HOME`） | 期望「探针自足」；原实际依赖外部真实 home | `RC-ENV` · 证据 `scripts/dsh-probe-plugin.mjs` 注入 `DSH_PROBE_REAL_HOME` | `C-BASELINE` | 因果触发（由 WI-001 的「无可信基线」派生） | **已根治（R3）**：探针自建临时 profile fixture（`@deepseek-ai/schemastery` stub + `DSH_PROFILE_DIR`），并 `delete process.env.DSH_PROBE_REAL_HOME`；主智能体独立复跑**空 DSH_HOME → 87/87 exit 0** | 探针门禁 | P2 |
| **WI-026** | `inbox.ask` 的类型闸放行非有限 `timeoutMs` → `setTimeout` 被 Node clamp 到 **1 ms**，错误文案失真 | 隐藏-边界 | 原：`w4-ia-inbox.mjs`（IA-03/IA-04）；现：`w4-r2-timeout-gate.mjs` | 期望「非有限/超 int32 显式钳制并如实告知」；原实际 silent clamp 1 ms + `within NaNms` | `RC-CONTRACT` · 证据 `agent/inbox.mjs:127,131,139`（原） | `C-INBOX-BLOCK` | 同源（与 WI-022 同一 inbox 类型闸面） | **已根治（R2）**：`inbox.mjs:138` `Number.isFinite(raw) && raw>0 ? Math.min(raw, 2_147_483_647) : askTimeoutMs`；实测 10/10 落 120 ms、`2**31` 不 clamp 到 1 ms | 插件 L4 / 未来 session-scoped `ide_*` | **P1** |
| **WI-028** | 写后诊断进模型的通道：旧 G7「同回合 tool result 回贴」vs VS Code/Cursor「按需读 Problems」 | 隐藏-契约漂移 | 对照耦合 §4.3；`auto-context` post-execute 无同回合 notice | **用户定案（2026-12-11）**：对齐 VS Code `get_errors` / Cursor lint——**禁止**写工具同回合自动回贴；Problems 仅经按需 `ide_diagnostics`（日后 session-scoped） | `RC-CONTRACT` · 耦合 §4.3；能力台账 §2 `ide_diagnostics` | `C-INBOX-BLOCK` | 与 WI-003（按需挂载）同向 | **已根治（产品定案）**：废弃旧 G7 同回合回贴；文档已写清 | 产品契约 | **P1** |
| **WI-033** | `%TEMP%` 下两枚遗留 fixture 目录 `dsh-ide-import-timing-iso` / `-iso2`（创建 09:54/09:55），来自更早手工实验，非当前探针泄漏 | 隐藏-状态残留 | `Get-ChildItem $env:TEMP -Filter 'dsh-ide-import-timing-*'` → 2 枚；`node docs/workbench/w4/_probe/w4-r3-fixture-hygiene.mjs D:\DSH-IDE` → `ADDED=0` | 期望「无遗留」；实际 2 枚历史目录 | `RC-ENV` · 证据 mtime 09:54/09:55 早于 R3 13:37；当前探针 `probe-import-timing.test.mjs` 有 `finally rmSync` | `C-BASELINE` | 因果触发（历史手工实验遗留） | **已根治（R5 清理）**：经核对两枚目录 `items=0`（空）且位于 `%TEMP%` 根下，主智能体逐个绝对路径校验后 `Remove-Item`，复查 `count=0` | 探针卫生 | P3 |
| **WI-034** | `@deepseek-ai/dsh-tools` 在 `peerDependencies` 中声明，但**运行期零 import**（`tools.js` 只经 `api.defineTool` 参数接收） | 依赖问题 | `git grep -n 'dsh-tools' -- dsh-ide-plugin ':!dsh-ide-plugin/scripts'` → 仅注释/参数契约/`package.json:39` | 期望「声明的 peer 有运行期消费者」；实际仅参数契约 | `RC-ENV` · 证据 `dsh-ide-plugin/package.json:39`；`agent/tools.js:31` | `C-BASELINE` | 同源（HOST-EXTEND 挂载未落） | **待解决**（观察项：挂载落地后自然消解） | 依赖面 | P3 |
| **WI-036** | **R8 只落半边**：`scm_status` 定义存在但生产代码**零挂载点**；R6 巡检构造 4 行 inject 后 `registered=1` 且三态 execute 正常（102/121/50 ms），证明只差这一个挂载点 | 代码缺陷 | 见 `w4-r6-mount-gap.mjs` | 期望 HOST-TOOL 可达；实际生产 `registered=0` | `RC-CONTRACT` · 证据 `agent/tools.js:31` vs 零调用；`agent/attach.mjs` 40 行已无 tools 路径 | `C-INBOX-BLOCK` | 因果触发 | **已根治（R7）**：`attach.mjs` 在 `ctx.inject(['tools'])` 内同步捕获 `injected.tools`，无条件注册唯一 HOST-TOOL，disposer 同步返回；巡检实测「异步 100 ms 中途 dispose → `mounted=0` / `unhandledRejection=0`」 | 插件 L4 / 能力可用性 | **P1** |
| **WI-037** | `groupCounts` 按字符 includes 归类，porcelain v1 两列 XY 语义被吞：`DD`→Deletion、`R `→Addition、`UU`→Other、`AA`→Addition | 代码缺陷 | 见 `w4-r6-groupcounts.mjs` | 期望按 XY 两列语义分类；实际冲突/重命名误归类 | `RC-CONTRACT` · 证据 `agent/tools.js:52-56` | `C-INBOX-BLOCK` | 同源 | **已根治（R7）**：`groupCounts` 改按 porcelain v1 两列 XY 分类（`U > ?? > R > C > D > A > M/T > Other`）；巡检实测 11×11 = 121/121 全匹配，另加 24 组合全中 | 工具语义 | **P1** |
| **WI-038** | **IDE 上下文注入无总长上限**：极端输入下 `systemPrompt.context` 可达 88 448 字符（`openEditors` 只截 12 条、`folders` 完全不截、路径无上限） | 性能退化 | 见 `w4-r6-context-cap.mjs` | 契约 §0.0「token/上下文占用小」⇒ 期望有上限；实际只有 openEditors 截 12 | `RC-CONTRACT` · 证据 `agent/auto-context.mjs:253-258` | `C-INBOX-BLOCK` | 因果触发 | **已根治（R7）**：`formatContextSnapshot` 加双重上限（单条 ≤200 / 列表项 ≤120 / openEditors ≤8 / folders ≤4 / 总长 ≤2000）；实测最宽合法快照 1772 字符（原极端输入 88 448） | 上下文开销 | **P1** |
| **WI-039** | `scm_status` 的 `path` 指向无效目录时，`spawn git ENOENT` 被误报成 git 错误 | 隐藏-错误路径 | 见 `w4-r6-scm-errors.mjs` | 期望 cwd 无效与 git 不可用可区分；实际 catch 一刀切 | `RC-CONTRACT` · 证据 `agent/tools.js:83-95` | `C-INBOX-BLOCK` | 同源 | **已根治（R7）**：先 `existsSync + statSync.isDirectory()` 校验 cwd，失败即返回 `cwd is not an existing directory` 且**不 spawn**（实测 0.05–0.10 ms）；git ENOENT 有独立文案 | 可诊断性 | P2 |
| **WI-040** | 能力台账三处过期：`:82` 宜改中性名（已改）、`:85` 暂未挂/旧符号待删（旧符号已删但仍未挂）、`:119` 仍写「若实现不依赖 IDE UI」 | 文档偏差 | `Select-String -Path docs/DSH-IDE-给DSH补充能力.md -Pattern '暂未挂'` | 期望文档=实现；实际三处过期 | `RC-DOC` · 证据 `docs/DSH-IDE-给DSH补充能力.md:82,85,119` | `C-DOC-DRIFT` | 同源 | **待解决** | 文档（能力 SSOT） | **P1** |
| **WI-042** | **产物不可独立安装（P1/P3 硬违规）**：干净机器只装 `dsh-ide-*.tgz` 时 `resolveAppDir` 返回 `null` → `installPrepare` 报 `IDE application not found`，IDE 起不来。tgz 的 `files[]` **不含** `app/`（实测 60 entries 全在 `package/` 下，无 `app/`、无 `out/main.js`、无 `node_modules.asar`）；`resolveAppDir` 四个候选（configured → `DSH_IDE_APP_DIR` → `pluginRoot/app` → `pluginRoot/..`）在干净安装下**全部落空** | 代码缺陷 / 配置缺陷 | 解包 tgz 到 `%TEMP%` → `node -e "import('.../launch/app-dir.mjs').then(m=>console.log(m.resolveAppDir({pluginRoot})))"` → `null`（主智能体已实测） | 契约 §0.0 **P1/P3** ⇒ 期望「仅装 tgz 即可启用并起 IDE」；实际**必须**有本仓 checkout 或手写 `appDir` | `RC-CONTRACT` · 证据 `launch/app-dir.mjs:31-41`（四候选）；`launch/install-prepare.mjs:32-42`（null 即失败）；`package.json:files[]` 无 `app/**`；tgz 60 entries 实测 | `C-BASELINE` | **因果触发**（WI-012 的产品面：软链 + 手写 `appDir` 正是为了绕开这个缺口） | **待解决** | **安装可移植 / 产品可用性** | **P0** |
| **WI-043** | `probe-plugin-lifecycle` 的 **HMR 二次 unload 段缺 tool 残留断言**：首次 unload 有 `toolRegistrations.length === 0`（`:338`），但 `:364-376` 的二次 unload 只查 routes/policies/contexts/timers/endpoint，**不查 tools** | 隐藏-状态残留 | `Select-String -Path dsh-ide-plugin/scripts/probe-plugin-lifecycle.test.mjs -Pattern toolRegistrations` → `:292`（注册）`:338`（首次 unload）**无二次 unload 命中** | 期望「apply→unload→apply→unload 的工具面也归零」；实际二次 unload 无此守卫 | `RC-DEAD`（探针覆盖缺口） · 证据 `scripts/probe-plugin-lifecycle.test.mjs:364-376`；`git diff` 证明**非 R7 削弱**，是既有缺口 | `C-INBOX-BLOCK` | 同源（与 WI-036 同一挂载面） | **待解决** | 探针门禁 / 可逆性 | **P1** |
| **WI-044** | `probe-scm-status` 的 XY 语料只 7 例：`C `（Copied）、`AA`/`AU`/`UA`/`DU`/`UD`、`!!`、` R`/`RM` 全零覆盖；实现本身经 121/121 全组合验证正确，但**契约未被探针钉死** | 隐藏-边界（探针覆盖） | `Select-String -Path dsh-ide-plugin/scripts/probe-scm-status.test.mjs -Pattern 'C \|AA\|AU\|UA\|DU\|UD\|!!'` | 期望「XY 全组合有断言」；实际仅 7 例 | `RC-DEAD`（覆盖缺口） · 证据 `scripts/probe-scm-status.test.mjs`；实现见 `agent/tools.js` `groupCounts` | `C-INBOX-BLOCK` | 同源（与 WI-037 同一分类面） | **待解决** | 探针门禁 | P2 |
| **WI-045** | `formatContextSnapshot` 的列表截断按**槽位**切：`slice` 在 `filter(Boolean)` **之前**，垃圾槽会挤掉真实项（`[null,…,{path:'real1.ts'},'real2.ts']` → 只剩表头） | 代码缺陷 | 见 [`w4-r7-context-budget.mjs`](./workbench/w4/_probe/w4-r7-context-budget.mjs) | 期望「先滤无效项再截断」；实际先截后滤 | `RC-CONTRACT` · 证据 `agent/auto-context.mjs` `formatContextSnapshot`（`slice` 与 `filter` 顺序） | `C-INBOX-BLOCK` | 同源（与 WI-038 同一上限实现） | **待解决** | 上下文正确性 | P2 |
| **WI-046** | `CONTEXT_TOTAL_LIMIT=2000` + `…(truncated)` **不可达**：最宽合法快照实测 1772 字符，1296 组合语料 **0 例**触发截断 → 兜底分支无测试覆盖 | 隐藏-边界 | 见 [`w4-r7-context-budget.mjs`](./workbench/w4/_probe/w4-r7-context-budget.mjs) | 期望「兜底分支可达且被测」；实际恒不触发 | `RC-CONTRACT` · 证据 `agent/auto-context.mjs`（单条 ≤200 / 列表项 ≤120 / ≤8 / ≤4 ⇒ 上界 1772 < 2000） | `C-INBOX-BLOCK` | 同源（与 WI-038/045） | **待解决** | 探针门禁 | P3 |
| **WI-047** | `scm_status.execute({path: 123})` 抛 `ERR_INVALID_ARG_TYPE` **逃出工具边界**（0.09 ms，未 spawn） | 隐藏-错误路径 | 见 [`w4-r7-cwd.mjs`](./workbench/w4/_probe/w4-r7-cwd.mjs) | 期望「非字符串 path 返回 `{available:false}`」；实际抛出到调用方 | `RC-CONTRACT` · 证据 `agent/tools.js` `execute`（`resolve(args?.path ?? '.')` 对非字符串抛错） | `C-INBOX-BLOCK` | 同源（与 WI-039 同一入参校验面） | **待解决** | 工具健壮性 | P2 |
| **WI-048** | `probe-desktop-ide-coexistence.test.mjs` **从未入 git**（`??`），因此「pre/post 半段一字未动」只能在 commit 内自证，**无 R6 基线可 diff** | 隐藏-契约漂移（可审计性） | `git status --porcelain -- dsh-ide-plugin/scripts/probe-desktop-ide-coexistence.test.mjs` → `??` | 期望「守卫有可 diff 的历史」；实际未入库 | `RC-ENV` · 证据 git status `??` | `C-BASELINE` | 因果触发（WI-001 未提交面） | **已根治（R5 提交）**：`probe-desktop-ide-coexistence.test.mjs` 已随 `7166f78c` 入库，现在有可 diff 的历史 | 探针门禁 / 可审计性 | P2 |
| **WI-049** | **DSH CUA 桥在 Windows 上枚举即崩**：`listApps()` / `getState()` 返回的 app 条目缺 `identity` 字段，被 schema 校验拒绝（`ZodError: expected string, received undefined`，173 条）；`findApps()` 在 Windows 直接 `UNSUPPORTED`。→ 用户授权的 Computer Use 真机验证路径**当前不可用** | 依赖问题（宿主侧） | `cua.listApps()` / `cua.getState()` → ZodError；`cua.findApps('DeepSeek')` → `UNSUPPORTED: Windows discovers selectable applications with listApps` | 期望「CU 可用于用户授权的真机验证」；实际**枚举层就崩**，无法驱动任何窗口 | `RC-ENV`（宿主 CUA 桥缺陷，非本仓） · 证据 `dsh-cua/lib/bridge.js:396`（`listApps`）/`:409`（`getState`）；`cua.getCapabilities()` 本身正常（`sessionLocked=false`、`accessibility`/`screenRecording` 均 true） | —（不归本仓簇） | 因果触发（阻塞 WI-002 / WI-008 的真机验证） | **待解决**（需重启 DSH 宿主或升级 CUA 桥） | 真机验收通道 | **P1** |
| ~~WI-035~~ | ~~R8 只落了半边~~ | — | — | — | — | — | — | **并入 WI-036**（同一根因，禁止平行编号；R6 巡检已给出「补 4 行即通」的实证） | — | — |

### 1.2 根治中

| ID | 问题 | 当前动作 | 负责 | 起始 |
|---|---|---|---|---|
| — | （本轮空缺） | — | — | — |

### 1.3 已根治 · 证据补充（**不是第二次登记**；状态以 §1.1 为准，本表只补「根治动作 + 验收证据」）

| ID | 问题 | 根治动作 | 验收证据 |
|---|---|---|---|
| **WI-011** | `SHARED_TOOLS` 零运行期消费者 | `askShared` 以 `SHARED_TOOLS.has(name) && inbox.isLive()===false` 作运行期闸；删 `isSharedIdeTool` | `git grep isSharedIdeTool` 全仓 0 命中；`probe-ide-tools-registration` exit 0 |
| **WI-019** | 四个 spill 函数 + 一门禁红 | 删 `appendToolNotice`/`formatDiagnosticsBlock`/`maybeSpillDiagnostics`/`safeFilePart`（−75 行）；`probe-spill` → `probe-spill-removed`（反向断言） | `87 offline probes passed` exit 0；`git grep` 生产代码 0 命中 |
| **WI-028** | 写后诊断通道 | 用户定案对齐 VS Code `get_errors` / Cursor lint：禁同回合回贴；按需 `ide_diagnostics` | 耦合 §4.3；能力台账 §2；登记册状态「已根治」 |
| **WI-006** | 构建产物与源码不同步 | 重跑 `build-plugin.mjs`：**106 258 B / 60 files / sha256 `fc9754d6…`** | `node scripts/dsh-size-audit.mjs` → `packed 0.1 MB (106258 B) / unpacked 0.3 MB (325451 B) / 60 files`；`tar -tzf` 60 entries / 0 dirs；三处字节一致 |
| **WI-025** | `probe-import-timing` 依赖真实 profile | 探针自建临时 profile fixture（schemastery stub + `DSH_PROFILE_DIR`），`delete process.env.DSH_PROBE_REAL_HOME` | 主智能体独立复跑 **空 `DSH_HOME` → `87 offline probes passed` exit 0** |
| **WI-022** | `inbox` 无背压 | `DEFAULT_MAX_PENDING=256` + `maxPending` 覆盖 + 超限立即 reject | `probe-inbox-backpressure` exit 0：300 ask → peak 256 / ≥44 queue-full |
| **WI-026** | 非有限 timeout 被 clamp 到 1 ms | `Number.isFinite(raw) && raw>0 ? Math.min(raw, 2_147_483_647) : askTimeoutMs` | `w4-r2-timeout-gate.mjs` 10/10 落 120 ms；`2**31` 不 clamp |
| — | （Wave-3 的 12 项见 [`w3/W3-FINAL-JUDGMENT.md`](./workbench/w3/W3-FINAL-JUDGMENT.md) §2，不在此重复） | — | — |

### 1.4 未决

| ID | 问题 | 阻塞原因 | 下一步验证手段 |
|---|---|---|---|
| **WI-008** | 所有「人手真机验收」项（M2/G14、M3/G2–G4/G12/G17、M4/G6、M5/G15、G8、编辑器 AI 两槽）无法由智能体关闭 | 质量纲领 §3.2 定案：真机验收由人手执行，不再以 Computer Use 关单 | 用户在真实 Desktop 上按 [`质量纲领`](./DSH-IDE-质量纲领.md) 清单逐项签字 |

### 1.5 不修
| **WI-041** | `inbox` 的 `isLive` / `snapshot` 在 R8 后零运行期消费者 | R8 把 `askShared`/`SHARED_TOOLS` 删掉后，这两个导出的**唯一消费者**消失；但 `isLive` 仍被 `inbox` 内部 `publishPresence()` 使用（`:83`），`snapshot()` 仅探针使用。**保留**理由：它们是 inbox 的**观测面**，探针靠它们断言状态归零；删掉会让「dispose 归零」失去可测入口 | 仅导出面积；不影响运行期行为。若将来 HOST-EXTEND 的 session-scoped 挂载需要 `isLive` 判定，可直接复用 |

| ID | 问题 | 理由 | 影响评估 |
|---|---|---|---|
| **WI-009** | `dsh/client/connection` 等 `dsh/client/*/src` 与 `lib` 并存 254 KB 大目录树（上游镜像，非本仓分叉） | 上游源码镜像用于对照与重建 `lib`；删除会破坏 §0.1c 外部对照与 `lib` 重建路径 | 仅磁盘占用；不进插件产物（`files[]` 不含 `dsh/`） |
| **WI-023** | schemastery 同 Host 内两个物理副本；`instanceof` 跨副本 `false` | **实测已证明不是缺陷**：schemastery 用 `Symbol.for('schemastery')` duck-typing（`Schema.from`），跨副本可识别；`instanceof` 差异不在消费路径上 | 仅「若将来改用 `instanceof Schema` 判定」才需重评；当前无影响 |
| **WI-024** | schemastery 加载后 `globalThis.__schemastery_index__` / `__schemastery_refs__` 新增 | 来自**上游**包（`lib/index.mjs` 明文），本插件不可控；键名已 `__schemastery_*` 命名空间化；`refs__` 在 `toJSON()` 末尾复位为 `undefined`，`index__` 仅单调计数器 | 无跨插件冲突证据；不计入契约 §0.0 违规 |
| **WI-027** | `config.mjs` 的 `appDir` 只校验 `string`：空串 / 10 000 字符 / 含 NUL / 含 `..` 全部通过 schema | `launch/app-dir.mjs resolveAppDir` 实测对四类输入**全部安全回退**到 checkout（`D:\DSH-IDE`），未产生空路径 `spawn`；加 schema 约束会让用户合法长路径被拒，收益为负 | 无功能影响；仅「配置错误时错误信息不够具体」 |
| **WI-029** | 「死代码删除后 `git grep` 应 0 命中」口径不可同时满足（反向断言探针必须含符号字面量） | 反向断言必须引用符号名才能断言其不存在，这是测试范式固有；要求「连测试里也不能出现」会迫使写 `'append'+'ToolNotice'` 这类规避写法，可读性更差 | 口径已改为「`dsh-ide-plugin` 内非 `scripts/` 的代码 0 命中 + `scripts/` 内仅允许出现在反向断言的字面量列表」 |
| **WI-030** | `noTakerTimer` 与 ask timer 延迟相等时，快失败错误文案由「先注册者」决定 | 实测时长正确（121.871 ms），仅文案在平局时不确定；修它会把 `noTakerTimer` 语义耦合到 ask timer，收益为负 | 用户侧观感一致（「IDE 没答」），可诊断性无实质差别 |
| **WI-031** | R2 任务书对邻区关系描述过时（`peer/{open,startup}-routes` 不直接调 `createSession`/`inbox.take`；`client.js` 无 `/ide/take` 字面量） | 代码无缺陷（真实路径 `peer/attach.mjs:136` + `peer/session.mjs:296`）；任务书为一次性文档，已在回执留档 | 无（文档准确性） |
| **WI-032** | `probe-import-timing` 的 fixture 用**手写 stub** 替代真实 `@deepseek-ai/schemastery`（`{ object, string }` 的最小形状），因此它测的是「本插件 `index.js` 冷导入 + `host-package.mjs` 解析路径」，**不是**「真实 schemastery 的导入开销」 | 真实包在纯 Node 下不可读（asar），要测真包只能依赖真实 profile → 与 WI-025「探针自足」直接冲突；两者不可兼得。当前 fixture 仍断言了 `typeof mod.Config === 'function'`，能捕获「schemastery 解析失败 → Config 变成 undefined」这一类真回归 | 冷导入数值（27.9–30.7 ms）与 W4-INSPECT-B 的 25.987 ms 同量级，说明解析开销未被掩盖；真实包体积差异（22 988 B）不足以改变 2000 ms 上限的判定 |

---

## 2. 根因簇

| 簇 ID | 根因描述 | 成员 | 根治动作（一次覆盖全簇） | 验收证据 | 状态 |
|---|---|---|---|---|---|
| **C-INBOX-BLOCK** | **Host Agent ↔ IDE inbox 缺少「调用者身份 / 会话面」与「背压/时限」边界**。`inbox.ask` 是单一全局队列，无「哪个会话/哪一面在问」的概念；`auto-context` 对**任何会话的任何 tool 调用**都可能 await；IDE-only 工具无快失败；`attach` 用单一 presence 布尔代替「Shared 常驻 + IDE-only 按需」 | **已关 6**：WI-011、WI-019、WI-020、WI-022、WI-026、**WI-028（产品定案）** · **仍开 3**：WI-002（余人手）、WI-003（HOST-EXTEND 按需 `ide_diagnostics`）、WI-030（不修观察） | ①按会话面分流 → fire-and-forget + 不共享挂载（**已落**）；②写后诊断 = VS Code/Cursor 按需通道（**WI-028 定案**）；③IDE-only 会话挂载 → HOST-EXTEND（**未做**）；④背压 + timeout 闸（**已落**） | `87 offline probes`；耦合 §4.3 | **部分根治**（6/9 已关；余 2 开 + 1 不修） |
| **C-BASELINE** | **缺可重建基线与构建卫生**：大量未提交改动、未跟踪但被 import 的运行期模块、删除未提交、构建产物入树 | WI-001、WI-006、WI-007 | `git add` 运行期与权威文档 → 一次性 commit（**需用户授权**）+ `.gitignore` 覆盖 `dist/` + 清理 `D` 项 | 待：`git archive HEAD` 后跑 `probe-config-schema`/`probe-plugin-lifecycle` | **待解决**（阻塞于用户 commit 授权） |
| **C-DOC-DRIFT** | **文档靠手工记账，代码改动后未回写**：同一批文档里既有「已修」也有「未修前描述」并存 | **已关 6**：WI-004、WI-005、WI-010、WI-017、WI-018、**WI-028** · **不修 2**：WI-029、WI-031 | ①README 统一；②历史判决过期头；③peerDeps 账；④耦合 §4.3 写后诊断定案（对齐 VS Code/Cursor） | 耦合 §4.3；`87/87` | **可判定部分已根治**（6/8；余 2 不修） |

## 3. 关系图（边列表）

| 源 | 目标 | 关系类型 | 说明 |
|---|---|---|---|
| WI-001 | WI-007 | 因果触发 | 未提交改动堆积 → 删除也堆积未提交 |
| WI-001 | WI-006 | 共享根因 | 同一「无提交纪律 + 无 .gitignore 覆盖」根因 |
| WI-001 | WI-002 | 相互依赖 | 卡住问题无法从 HEAD 复现，只能在工作树验证 → 证据链依赖 WI-001 |
| WI-002 | WI-003 | 共享根因 | 同一 `attach/inbox` 边界缺失；台账漂移是同一改动的文档面 |
| WI-003 | WI-002 | 因果触发 | 台账允许「Shared 常驻」→ 常驻即可能阻塞（放大 WI-002） |
| WI-004 | WI-005 | 同源 | 同一「M2–M6 收尾未回写」批次 |
| WI-004 | WI-001 | 相互依赖 | 工作台文档未跟踪 → 无可信基线 → 过期描述长期存活 |
| WI-010 | WI-004 | 同源 | 同一「M2–M6 收尾只回写判决书、未回写各文档正文」批次 |
| WI-010 | WI-003 | 因果触发 | README「未注册」与「Shared 常驻」两种文案都源于 M4 落地时未统一回写 |
| WI-011 | WI-003 | 相互依赖 | `SHARED_TOOLS` 的语义要等 WI-003 的分流真做出来才有调用方；若不做分流，就应删常量并删探针断言 |
| WI-012 | WI-001 | 共享根因 | 同一「无产物化安装 + 无提交纪律」根因的两个面 |
| WI-012 | WI-002 | 因果触发 | 工作树热加载 ⇒ 用户实际跑的是未验证工作树 ⇒ DEF-34 的证据链随工作树漂移 |
| WI-013 | WI-014 | 同源 | 同一「Windows/PowerShell 取证环境不可靠」根因：一个影响 exit code 真值，一个影响 timer 观测手段 |
| WI-017 | WI-010 | 同源 | 同一「README 未随 M4/DEF-34 回写」批次（WI-010 是「未注册」旧文案，WI-017 是「presence 挂载」旧语义） |
| WI-018 | WI-017 | 同源 | 同一文件、同一批未回写 |
| WI-019 | WI-002 | 因果触发 | DEF-34 的 fire-and-forget 修复抽掉了 spill/notice 的调用方 → 留下死函数且探针仍断言旧阻塞行为 |
| WI-020 | WI-019 | 同源 | 同一批 spill 机制被架空 |
| WI-021 | WI-001 | 共享根因 | 同一「无提交纪律」根因：无 commit 边界 ⇒ 无稳定取证快照 |
| WI-021 | WI-019 | 因果触发 | 并行写入者改 `auto-context.mjs` 直接制造了 WI-019 的死函数 |
| WI-022 | WI-002 | 同源 | 同一 `inbox` 边界缺失的两个面：一面阻塞、一面无背压 |
| WI-025 | WI-001 | 因果触发 | 无可信基线 ⇒ 探针被允许依赖「本机真实 profile」这种不可复现前提 |
| WI-023 | WI-024 | 同源 | 同一「schemastery 双副本/上游全局」议题，已一并查清并判不修 |
| WI-026 | WI-022 | 同源 | 同一 `inbox` 类型闸面：一个漏背压、一个漏非有限数值 |
| WI-028 | WI-002 | 因果触发 | 为消 Desktop 阻塞放弃同回合回贴；用户定案对齐 VS Code/Cursor 按需通道（耦合 §4.3）后关闭 |
| WI-028 | WI-003 | 共享根因 | 按需 `ide_diagnostics` 仍待 session-scoped 挂载（HOST-EXTEND）才对模型当面可用 |

| WI-025 | WI-032 | 因果触发 | 「探针自足」与「测真实包开销」二选一，选了自足就必须用手写 stub |
| WI-033 | WI-025 | 同源 | 同一探针 fixture 机制的两个时间点：早期手工实验泄漏了两枚目录，后来才补上 `finally rmSync` |

## 4. 状态分布（滚动）

| 状态 | 数量 | ID |
|---|---:|---|
| 待解决 | 15 | WI-001 · WI-007 · WI-012 · WI-013 · WI-014 · WI-021 · WI-034 · WI-040 · WI-042 · WI-043 · WI-044 · WI-045 · WI-046 · WI-047 · WI-049 |
| 根治中 | 0 | — |
| 已根治 | 20 | WI-004 · WI-005 · WI-006 · WI-010 · WI-011 · WI-015 · WI-017 · WI-018 · WI-019 · WI-020 · WI-022 · WI-025 · WI-026 · WI-028 · WI-033 · WI-036 · WI-037 · WI-038 · WI-039 · WI-048 |
| 部分（代码已落 · 验收未关） | 2 | WI-002 · WI-003 |
| 未决 | 2 | WI-016 · WI-008 |
| 不修 | 9 | WI-041 · WI-009 · WI-023 · WI-024 · WI-027 · WI-029 · WI-030 · WI-031 · WI-032 |

**合计 49 个编号**（WI-001..WI-048；其中 **WI-035 已并入 WI-036**，不重复计）= 待解决 15 + 已根治 20 + 部分 2 + 未决 2 + 不修 9 + 已并入 1。

## 5. 变更日志

| 日期 | 轮次 | 变更 |
|---|---|---|
| 2026-12-11 | W4-R1 | 建册；登记 WI-001..009；建簇 C-INBOX-BLOCK / C-BASELINE / C-DOC-DRIFT；建 6 条关系边 |
| 2026-12-11 | W4-R1 | 主智能体自查补登 WI-010 / WI-011 / WI-012；关系边增至 11 条 |
| 2026-12-11 | W4-R1 | 四份回执裁决完毕（放行 4 / 打回 0）；补登 WI-013..022；关系边增至 19 条；`WI-002` 因并行写入者已改代码 → 状态改「代码已落 · 余人手」，簇仍未关 |
| 2026-12-11 | W4-R1 | 巡检 B 段（副作用/依赖/性能）回执裁决：新增 WI-023/024（均 `不修`，附实测反证）、WI-025（`待解决`）；关系边增至 21 条 |
| 2026-12-11 | W4-R1 | 巡检 A 段（错误路径/边界值，61 例 / 违反 2）裁决：新增 WI-026（`待解决`，P1，`inbox` 非有限 timeout）、WI-027（`不修`，`appDir` schema 宽松但下游安全）；关系边增至 22 条 |
| 2026-12-11 | **W4-R2** | 按簇根治 `C-INBOX-BLOCK`：**已根治 5 条**（WI-011 / WI-019 / WI-020 / WI-022 / WI-026）；门禁 `1/86 红` → **`87/87 passed` exit 0**（主智能体独立复跑）；删死代码 75 行；新增 2 个探针（`probe-spill-removed`、`probe-inbox-backpressure`）。新增 WI-028（契约漂移，P1 待产品决策）/ WI-029·030·031（`不修`）。误判更正：WI-006 从「产物入树」改判「产物新鲜度」并降 P3（`.gitignore:45 dist` 已覆盖）。关系边增至 24 条 |
| 2026-12-11 | **W4-R3** | `C-BASELINE` 可离线部分根治：**WI-025**（探针自建 fixture，空 `DSH_HOME` 下 `87/87 exit 0`，主智能体独立复跑）、**WI-006**（产物重建 **106 258 B / 60 files / `fc9754d6…`**，与 `dsh-size-audit` 一致）。新增 **WI-032**（探针 fixture 用手写 stub，测的是解析路径而非真包开销，`不修` 附论证）。`C-BASELINE` 余 7 条仍开（001/007/012 阻塞于 commit 授权；021 只能缓解；013/014/015 为环境/方法学） |
| 2026-12-11 | **W4-R3 后关系图** | 现有 **26 条边**（因果触发 8 / 共享根因 5 / 同源 9 / 相互依赖 3 + `WI-025 → WI-032` 因果触发 1）。`WI-006` 已关（其边保留作历史）。 |
| 2026-12-11 | **W4-R3 后** | 新增 **WI-033**（`%TEMP%` 两枚历史 fixture 残留，待清理；非当前探针泄漏）。状态：待解决 16 + 已根治 7 + 未决 2 + 不修 8 = **33**。关系边 27 条（含 `WI-033 → WI-025` 同源：同一探针 fixture 机制）。 |
| 2026-12-11 | **W4-R4** | `C-DOC-DRIFT` 根治：**已根治 5 条**（WI-004 / WI-005 / WI-010 / WI-017 / WI-018）；6 条验收命令全绿（含 `dsh:probe-plugin` **87/87 exit 0**，证明改文档未弄红门禁）。`WI-028` 文档侧已如实改正、**产品决策仍未决**。状态：待解决 11 + 已根治 12 + 未决 2 + 不修 8 = **33**。 |
| 2026-12-11 | **W4-R5 清理** | **WI-033 已根治**：`%TEMP%` 两枚空目录经逐个绝对路径校验后删除，复查 count=0。状态：待解决 10 + 已根治 13 + 未决 2 + 不修 8 = **33**。 |
| 2026-12-11 | **产品定案** | **WI-028 关闭**：对齐 VS Code/Cursor——禁写工具同回合回贴 Problems。权威：[`编辑器耦合` §4.3](./DSH-IDE-编辑器耦合.md)。 |
| 2026-12-11 | **产品定案** | Host tool 收窄 + IDE-CAP 分流（初版）。 |
| 2026-12-11 | **产品定案** | **取消 tool 过滤**；HOST-TOOL / IDE-CAP / DROP 三分；编排·确认·子 Agent 不收；人终端→IDE-CAP；精确替换/语义搜等→HOST-TOOL 或 HOST-EXTEND。权威：[`给DSH补充能力` §2–§3](./DSH-IDE-给DSH补充能力.md)。 |
| 2026-12-11 | **W4-R6** | R8 能力三分落代码：删 6 项 IDE-CAP 误注册；旧 `ide_scm_status` → HOST-TOOL `scm_status`（Host git，无 IDE 依赖）；`attach.mjs` 200→40 行、`tools.js` 7963→4036 B。**门禁 `87/87 exit 0`（主智能体独立复跑）**。新增 **WI-034**（`dsh-tools` peer 零运行期消费者，观察项）、**WI-035**（**R8 只落半边**：`scm_status` 已定义但零挂载点 → P1）。状态：待解决 12 + 已根治 13 + 未决 2 + 不修 8 = **35**。 |
| 2026-12-11 | **卫生轮** | **WI-015 已根治**：`pnpm run dsh:clean`（`scripts/dsh-clean.mjs`）纳入 `%TEMP%` 探针残留；本轮删 `.build`/`out`/`out-vscode` + 157 TEMP，复查 `w4-*`/`dsh-ide-*` = 0。未动 `%LOCALAPPDATA%\dsh-ide`（产品 userdata）与工作台证据树。 |
| 2026-12-11 | **产品定案（仅文档）** | **安装可移植**写入契约 §0.0（P1–P4）：不耦合本机开发环境；他人仅装 tgz 即可用。同步 README / 质量纲领 / AGENTS / 插件 README。**WI-012 仍待解决**（要求已入契约 · 代码/安装路径未改）。 |
| 2026-12-11 | **产品定案（仅文档）** | **语言边界**写入架构分层 **§7**（+ 契约 §6 / 形态 §0.1c / 质量纲领 / AGENTS）：TS/JS 主体 + 可选边车；禁整仓多语言 / 弃 Electron。§0.1c 背书：VS Code ripgrep & tree-sitter-wasm、Cursor NAPI 边车、napi-rs、Zed 反例。未改代码。 || 2026-12-11 | **W4-R7** | 能力可用性与开销收敛：**已根治 4 条**（WI-036 挂载点 / WI-037 XY 分类 / WI-038 context 上限 / WI-039 cwd 校验）。门禁 `89 offline probes passed`。R7 巡检 7 条：4 通过 / 1 条件通过 / 2 部分削弱；主智能体复核 3 条 P1 中 **2 条为误判**（lifecycle「丢断言」实为既有缺口 → WI-043；S1 为畸形 fake ctx）。R7 越权改 `README.md`（内容正确，根因是我的白名单没预见连带失真）。主智能体自查补修 `README.md:137` 过期行。新增 WI-043..048。 |
| 2026-12-11 | **W4-R5 提交（用户授权）** | commit `7166f78c`：162 文件（+11 050 / −1 251）。**已根治 3 条**：WI-001（`git archive HEAD` 解出 155 文件，`probe-config-schema` / `probe-plugin-lifecycle` 均 exit 0）、WI-007（范围内 4 个删除全部入库）、WI-048（coexistence 探针入库）。**新增 WI-042**（干净机器只装 tgz 时 `resolveAppDir` 返回 `null` → IDE 起不来，P1/P3 硬违规）与 **WI-049**（DSH CUA 桥 Windows 枚举崩，用户授权的 CU 真机验证当前不可用）。 |
