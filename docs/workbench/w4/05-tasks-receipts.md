# ⑤ 任务与回执归档 · Wave-4

**规则：** 任务书在 `tasks/`，回执在 `receipts/`，原始大输出进 `receipts/_raw/`。主智能体在此登记放行裁决；**只在子智能体自述「已完成」不构成放行**，必须有验收输出。

## 1. R1（2026-12-11）派发与裁决

| 任务 | 类型 | 写作用域 | 回执 | 结论 | 主智能体裁决 | 备注 |
|---|---|---|---|---|---|---|
| `W4-BASE` | 验证执行 + 区域指纹 | `receipts/W4-BASE.md`、`_raw/` | `receipts/W4-BASE.md` | 通过 | **放行**（见 §4 裁决 A1–A4） | 四门 + 指纹 |
| `W4-CONTRACT` | 文档契约核对 | `receipts/W4-CONTRACT.md` | 同 | 通过（偏差 5） | **放行**（见 §4 裁决 C1–C4） | 8 条断言：通过 3 / 偏差 5 |
| `W4-REV` | 可逆性审计 | `receipts/W4-REV.md`、`_probe/` | 同 | 通过 | **放行**（见 §4 裁决 B1–B3） | 6 项实测 + 6 探针 |
| `W4-DEF34` | 隐藏缺陷探测 P0 | `receipts/W4-DEF34.md`、`_probe/` | 同 | 通过（T0/T1 双录） | **放行**（见 §4 裁决 D1–D4）**但簇未关** | C1–C6 + 常量校验 |

**并行依据：** 四路均为只读源码 + 独立写入路径，无共享写文件；不触碰 `dsh-ide-plugin/**`、`dsh/**`、`src/**`。
**串行约束（本轮硬性）：** 本轮回执齐 → 主智能体裁决 → 才允许 R2 的任何写操作。

## 2. 回执模板（强制）

```
任务 ID:
产出物路径:
验收命令原文:
验收输出:        （逐条，最多 3 行/条；长输出放 _raw/）
结论:            通过 / 失败 / 阻塞
对工作台的建议变更: （拟登记问题须含登记册全字段）
需主智能体裁决的问题:
```

## 3. 打回记录

| 回执 | 打回原因 | 重派 |
|---|---|---|
| — | — | — |

## 4. 放行裁决（主智能体亲读验收输出）

### W4-BASE · 裁决 **放行**

主智能体已亲自核对回执 §「验收命令原文」与 `_raw/` 关键行，确认：

| 裁决 | 问题 | 结论 | 依据 |
|---|---|---|---|
| **A1** | 指纹要求 10 行，任务书只列 7 区域 | **接受** | 实际要求是「覆盖所有区域」，10 行 = 7 真实区域 + 3 派生汇总（七区合计 / `files[]` 受控集合 / `dist tgz`）。派生行有用（`seven-combined` 是后续轮次判定「区域是否变化」的总指纹），保留。**一次不重复执行**（成本控制）。 |
| **A2** | `tsc` 无输出，任务书期望 `0 errors` | **按通过** | `tsc --noEmit` 无 error 时**不打印**任何文本；`exit 0` + 空输出即 `0 errors` 的等价证据。接受，但后续轮次**仍须记录 exit code + 空输出**，不能只写「通过」。 |
| **A3** | `manifest OK … 59 shipped files` vs `files: 60` | **两口径都成立，门禁取 `60`** | 读 `dsh-ide-plugin/scripts/build-plugin.mjs:95` —— `runtimeFiles` 计算时**显式排除 `package.json`**（`path !== 'package.json'`），`:98` 补入 `scripts/dsh-ide-open.mjs`，`:142` 打印其长度 59；`:182` 的 `packedPaths` 来自 `npm pack --json` 的 `artifact.files`，含 `package.json` → **59 + 1 = 60**，恒定。`tar -tzf` 实测 60 entries / 60 files（0 目录）二次确认。**体积账与文件账一律用 60**；59 只作为「`files[]` 展开数」的中间量，不单独入账。 |
| **A4** | `pnpm.ps1` 首轮 exit `-1`；`npx.ps1` 参数被吞 | **记录为环境事实，不算失败** | 与 Wave-3 `RC-W3-06`（pwsh 包装把 node stderr 提升为 NativeCommandError）同根。**新登记 WI-013**（`RC-ENV`）：pwsh 包装层的 exit code 不可作为门禁真值，必须以 `pnpm.exe` / `node npx-cli.js` 的 exit code 为准。此条**不是代码缺陷**，但会让「全绿」结论产生假阴性 → 必须写入登记册，供后续所有轮次统一口径。 |

**附加裁决（回执未提，主智能体自查）**：回执说 `docs/workbench/w4/01-verification-checklist.md` 不存在 —— 属实，因为主智能体在建该表**之前**就派发了任务。**不是子智能体违约**。该表已由主智能体补齐（见 ①），子智能体只写回执的做法正确。**打回 0 份。**

### W4-REV · 裁决 **放行**

主智能体亲读回执 §「验收命令原文+输出」的 5 条实测输出（含 C1–C6 具体数字），并**独立复核了两个被引用为「有 disposer」的关键点**：

| 复核 | 命令 | 结果 |
|---|---|---|
| `launch/controller.mjs:63` interval 是否真被 teardown 清理 | `Select-String -Path dsh-ide-plugin/launch/controller.mjs -Pattern 'setInterval\|stopIdeExitWatch\|unref\|teardown'` | `:63 const timer = setInterval(...)`、`:80 timer.unref?.()`、`:84 function stopIdeExitWatch()`、`:118 stopIdeExitWatch()`（在 `teardown()` 内）→ **回执判定成立** |
| `catalog/client.js:1720` interval 是否在 disposer 清理 | `Select-String -Path dsh-ide-plugin/catalog/client.js -Pattern 'queuedAttachTimer'` | `:1880-1883` 在 disposer 中 `clearInterval` + 置 null + `queuedAttach = null` → **回执判定成立** |

| 裁决 | 问题 | 结论 | 依据 |
|---|---|---|---|
| **B1** | `process._getActiveHandles()` 在 Node v24.22.3 对 `Timeout` 返回 0，无法直接计数 | **接受联合断言** | 「`snapshot()` 三计数归零 + ask 被拒 + 子进程 53 ms 自然退出」三者合起来是**可判定**证据：若有未清 `Timeout`，进程会挂到 25 s 看门狗。**但需登记为方法学限制**（WI-014，见下），供后续轮次复用同一口径、不重复探索。 |
| **B2** | `%TEMP%\w4-rev-home-*` 隔离目录保留 | **不清理，保留** | 它们是本轮证据的可复核载体（回执引用了具体路径）。清理动作属破坏性写，子智能体禁止项已正确阻止。由主智能体在 Wave-4 收尾时统一处置（列入 WI-015 候选）。 |
| **B3** | C6 用「手动 reverse-dispose inject scope」模拟 Cordis | **接受，但标为「模拟」而非「真机」** | 真实 `ctx.inject()` 的 disposer 归属由运行时管理；本轮回执明确标注了这一点，未冒称真机。**真机 ctx.inject 生命周期实测**列入未决（WI-016），阻塞原因：需要重启 Desktop Host（会打断用户当前会话）。 |

**新增登记（主智能体裁决产生）**

| ID | 问题 | 类型 | 最小复现 | 期望 vs 实际 | 根因 · 证据 | 簇 | 状态 | 优先级 |
|---|---|---|---|---|---|---|---|---|
| **WI-013** | `pnpm.ps1` / `npx.ps1` 的 exit code 不可作门禁真值：`pnpm.ps1` 首轮 exit `-1`，`npx.ps1` 把参数吞成空 | 隐藏-错误路径 | `pnpm run dsh:probe-plugin`（经 `pnpm.ps1`）vs `pnpm.exe run dsh:probe-plugin` | 期望「exit code 反映命令结果」；实际 PowerShell 包装层产生假阴性，同一命令换 exe 即 exit 0 | `RC-ENV` · 证据 `W4-BASE` 回执 §需裁决问题 4；同根 Wave-3 `RC-W3-06` | `C-BASELINE` | **待解决** | P2 |
| **WI-014** | 无法用 `process._getActiveHandles()` 直接计数 Node `Timeout`（v24.22.3 返回 0），timer 泄漏只能靠「进程能否自然退出 + 状态归零」间接判定 | 隐藏-边界（方法学） | 见 [`w4-rev-exit.mjs`](./workbench/w4/_probe/w4-rev-exit.mjs)、[`w4-rev-inbox.mjs`](./workbench/w4/_probe/w4-rev-inbox.mjs) | 期望「能直接枚举未清 timer」；实际只能联合断言 | `RC-ENV` · 证据 `W4-REV` 回执 §需裁决问题 1 | `C-BASELINE` | **待解决**（方法学限制，非代码缺陷） | P3 |
| **WI-015** | 探针隔离目录 `%TEMP%\w4-rev-home-*` / `w4-rev-life-*` 残留，无统一清理约定 | 隐藏-状态残留 | `Get-ChildItem $env:TEMP -Filter 'w4-rev-*'` | 期望「探针自清理或登记清理责任」；实际部分保留供复核，无账 | `RC-ENV` · 证据 `W4-REV` 回执 §需裁决问题 2 | `C-BASELINE` | **待解决** | P3 |
| **WI-016** | 「真机 Cordis `ctx.inject` 生命周期」未实测：C6 用合成 Host 手动 reverse-dispose 模拟 | 生命周期 | 见 [`w4-rev-lifecycle.mjs`](./workbench/w4/_probe/w4-rev-lifecycle.mjs) | 期望「disposer 归属由真实运行时证明」；实际是合成 ctx | `RC-LIFECYCLE` · 证据 `W4-REV` 回执 §需裁决问题 3 | `C-BASELINE` | **未决**（阻塞：需重启 Desktop Host，会打断用户当前会话） | P2 |

### W4-CONTRACT · 裁决 **放行**（偏差 5 条全部成立）

主智能体逐条复跑了回执的关键命令，**5 条偏差全部复现成立**（其中 A7/A8 由 W4-CONTRACT 提供、主智能体另在 §「自查」独立复现 WI-004/WI-010）。裁决：

| 裁决 | 问题 | 结论 | 理由 |
|---|---|---|---|
| **C1** | DEV-01（A2a 挂载语义）是否只并入 `IDE-DEF-34`、不新开 DEF | **采纳** | 同一根因已有产品编号 `IDE-DEF-34`；再开平行 DEF 违反「同根多手势写一行」的纪律（缺陷根因清单 §0 规则 5）。**但**插件侧仍需一条 `WI` 记录「台账意图 vs 实现」的**工程面**证据链 → 已由 **WI-003** 承载，不新增。 |
| **C2** | DEV-02（A2b 文档未同步）归属 | **采纳为 `C-DOC-DRIFT` 成员** | `README.md:296,318` + `LAYERS.md:34` 仍写「Shared 常驻/降级」。但注意 **`LAYERS.md:34` 已在 12:20:10 被并发写入者改写为「are not presence-mounted … session-scoped mount is HOST-EXTEND」**（主智能体实测），故该行**已部分修复**；`README.md:296,318` **仍未修**。裁决：登记 **WI-017**（见下），状态 `待解决`，并注明「LAYERS 已修 / README 未修」。 |
| **C3** | DEV-03（peerDeps 账 3→2） | **采纳** | 已并入 **WI-005**。 |
| **C4** | DEV-04（profile 层重复 `dsh-ide` 行 + symlink 加载） | **采纳为 WI-012 的完整证据** | 已登记（P0）。**并追加裁决**：这不是「用户乱配」，而是**插件自身缺少 `appDir` 的正当发现路径**导致的绕行补丁（`profiles/desktop/cordis.patch.yml:696` 注释自陈「installed plugin cannot discover appDir via pluginRoot/..」）。→ 该注释是**代码层补丁**（打补丁者的自辩），必须进补丁台账 **C12**（见 ④ §B）。 |
| **C5** | DEV-05（`M2-M6-PROGRESS.md:70` 过期 + `README.md:261` probe 路径失效） | **采纳，拆两条** | `M2-M6-PROGRESS.md:70` → 已并入 **WI-004**；`README.md:261` 四个 live probe 写成根 `scripts/` 实际在 `dsh-ide-plugin/scripts/` → 新登记 **WI-018**。 |
| **C6** | 「`autoLaunch` 是否改判为判决书表述过期而非死字段」 | **采纳：判决书表述过期** | 实测 `peer/session.mjs:185-190` + `README.md:195-196` 的 `autoLaunch` 是**协议 wire alias**（导出给旧客户端读），不是配置字段。Wave-3 删的是**配置字段**（正确），`W3-FINAL-JUDGMENT.md:92` 写成「删 autoLaunch 行」易被误读为「连 wire alias 一起删」。→ 并入 **WI-005**（同一「Wave-3 账未同步」簇）。 |

**新增登记**

| ID | 问题 | 类型 | 最小复现 | 期望 vs 实际 | 根因 · 证据 | 簇 | 状态 | 优先级 |
|---|---|---|---|---|---|---|---|---|
| **WI-017** | 插件 README 的 tool 挂载语义未随 DEF-34 修复同步：`README.md:296` / `:318` 仍写「IDE-only follow presence, Shared degrade to `{available:false}`」，与现行实现（**不** presence-mount、session-scoped 属 HOST-EXTEND）相反 | 文档偏差 | `Select-String -Path dsh-ide-plugin/README.md -Pattern 'Shared degrade\|Shared 降级'` | 期望文档 = 实现（不挂 + HOST-EXTEND）；实际 README 仍承诺 presence 挂载 + 降级 | `RC-DOC` · 证据 `dsh-ide-plugin/README.md:296,318`；对照 `agent/attach.mjs:57-69`（已 deferred）；`LAYERS.md:34` 已于 12:20 改写为正确表述 | `C-DOC-DRIFT` | **待解决** | **P1** |
| **WI-018** | 插件 README 的 live probe 路径失效：`README.md:261` 把 `probe-bridge.mjs` / `probe-apps.test.mjs` / `probe-launch-focus.test.mjs` / `probe-ide-cdp-blank.mjs` 写成根 `scripts/` 下，实际全在 `dsh-ide-plugin/scripts/` | 文档偏差 | `node -e "for(const p of ['scripts/probe-bridge.mjs','scripts/probe-apps.test.mjs','scripts/probe-launch-focus.test.mjs','scripts/probe-ide-cdp-blank.mjs'])console.log(require('fs').existsSync(p)?'OK':'MISSING',p)"` → 全 MISSING | 期望示例命令可直接执行；实际 4 条路径全部不存在于该位置 | `RC-DOC` · 证据 `dsh-ide-plugin/README.md:261` | `C-DOC-DRIFT` | **待解决** | P2 |
| **WI-019** | **DEF-34 修复后遗留死代码**：`agent/auto-context.mjs` 的 `appendToolNotice`（`:220`）、`formatDiagnosticsBlock`（`:280`）、`maybeSpillDiagnostics`（`:298`）、`safeFilePart`（`:324`）在改为 fire-and-forget 后**运行期零调用方**，但 `probe-spill.test.mjs` 仍通过旧路径断言它们 → **探针红**（实测 `1/86 offline probes failed`，`probe-spill` (a) 断言 `saveCalls.length` 0!==1） | 隐藏-死代码粘连 | `node scripts/dsh-probe-plugin.mjs` → `1/86 offline probes failed`；单独 `node dsh-ide-plugin/scripts/probe-spill.test.mjs` → exit 1 | 期望「探针全绿 + 无零调用死函数」；实际 86 个探针中 1 个红，且红的原因是**断言一个已被移除的阻塞行为** | `RC-DEAD` · 证据 `agent/auto-context.mjs:220,280,298,324`（定义）vs 全文无调用；`scripts/probe-spill.test.mjs:119` 断言失败 | `C-INBOX-BLOCK` | **待解决** | **P0**（门禁红） |
| **WI-020** | `DIAG_SPILL_CHARS` 等 spill 常量仍在校验/未校准 | 隐藏-死代码粘连 | 同上 | 期望「常量有消费者」；实际只有死函数引用 | `RC-DEAD` · 证据 `agent/auto-context.mjs:33` | `C-INBOX-BLOCK` | **待解决**（随 WI-019 一并） | P2 |

### W4-DEF34 · 裁决 **放行，但簇未关**

**先记录一个必须写进档案的事实**：本轮执行期间**有并行写入者**在改插件源码。主智能体实测 mtime：

| 文件 | mtime | 变化 |
|---|---|---|
| `agent/auto-context.mjs` | 12:12:54 | pre/post-execute 由 `await inbox` 改为 `void hostSafePromise(...)`（fire-and-forget） |
| `agent/attach.mjs` | 12:15:12 | 由 presence→`registerIdeTools(7)` 改为**完全不挂**共享注册表（`deferred` + HOST-EXTEND） |
| `scripts/probe-auto-context-visibility.test.mjs` | 12:15:17 | 同步改写断言 |
| `scripts/probe-desktop-ide-coexistence.test.mjs`（`??` 新文件） | 12:15:58 | 新增共存探针 |
| `LAYERS.md` | 12:20:10 | 补 §0.0 共存段 + 改写 L4 语义 |
| `README.md` | 12:20:22 | 补「Shared Agent 不得挂 `ide_*`」 |
| `AGENTS.md` | 12:20:00 | 补 B1/B2/B3 与 DEF-34 |

**这不是子智能体造成的**（W4-* 四个子智能体的禁止项都含「不得改 `dsh-ide-plugin/**`」，且它们只写了回执/探针）。来源是**本会话之外的并行写入者**（与 `docs/workbench/w3/CHECK-REPORT-2026-12-11.md` §D1 记录的同一现象）。→ 新登记 **WI-021**。

| 裁决 | 问题 | 结论 | 理由 |
|---|---|---|---|
| **D1** | 采信 T0 还是 T1 | **双录，结论取 T1，T0 作为根因证据** | T0 是**未修改源码**的实测（pre 20 015.06 ms / write 22 031.35 ms / IDE-only 30 009.53 ms / Shared 30 009.55 ms），证明缺陷**真实存在**且量级在 20–30 s。T1 是当前工作树（pre 0.16 ms / write 0.44 ms），证明改动**消除了该路径**。二者都非推算，必须并存：只有 T0 能证明「为什么修」，只有 T1 能证明「修了有效」。 |
| **D2** | C4 是否要求 session-scoped mount 前即时降级 | **要求，但不在本轮** | `tools.js:179-184,200-205` 的 `{available:false}` 只在 `ask` **抛错后**返回，direct 路径实测 30 s。当前不可从 Desktop 触发（未挂载），故非 P0；但一旦 HOST-EXTEND 做 session-scoped mount 就会复活为 P0。→ 并入 **WI-003**，优先级 P1，**根治动作绑定到 C-INBOX-BLOCK 簇**。 |
| **D3** | C6 是否给 inbox 加上限/背压 | **要，P1** | 实测 200 并发 ask → `pending=200 / waiters=200`、`heapUsedDelta=835 152 B`、无上限。IDE 高频 `ide.context.dirty` push 时可放大。→ 新登记 **WI-022**（簇 `C-INBOX-BLOCK`）。 |
| **D4** | 真机最小验收不可由纯 Node 替代 | **接受，登记为未决** | 真机步骤：①IDE 开着 + long-poll 活跃 → Desktop 发会触发 tool 的消息 → Composer 不停在 sending；②做一次 `write` 回合 → 无 20 s/15 s/20 s 串行等待；③关 IDE 后再发 → 无 30 s 残留 ask。→ 并入 **WI-008**（人手验收未决）。 |

**簇 `C-INBOX-BLOCK` 状态更新：`待解决`（部分子项已由并行写入者改动，未经验证；C4/C6 与本轮新发现 WI-019/WI-020 仍未处理）。**

**新增登记**

| ID | 问题 | 类型 | 最小复现 | 期望 vs 实际 | 根因 · 证据 | 簇 | 状态 | 优先级 |
|---|---|---|---|---|---|---|---|---|
| **WI-021** | **并行写入者在会话进行中改插件源码**，导致同一轮内取证快照不一致（W4-DEF34 被迫 T0/T1 双录）；无锁、无 commit、无通知 | 隐藏-时序并发 | `Get-Item dsh-ide-plugin/agent/*.mjs \| Select LastWriteTime`（对照取证开始时间 11:55） | 期望「取证窗口内源码稳定」；实际 12:12–12:20 间 7 个文件被改 | `RC-ENV` · 证据 本表 mtime 表；同现象见 `w3/CHECK-REPORT-2026-12-11.md` §D1 | `C-BASELINE` | **待解决** | **P0**（污染所有取证结论） |
| **WI-022** | `inbox` 队列无上限/无背压：200 并发 ask → `pending=200/ waiters=200`、heap +0.84 MiB | 隐藏-时序并发 | `node docs/workbench/w4/_probe/w4-def34-c6.mjs` | 期望「有上限或每会话配额」；实际无上限 | `RC-CONTRACT` · 证据 `agent/inbox.mjs:40,42,179-184`（`pending.push` 无检查） | `C-INBOX-BLOCK` | **待解决** | P1 |

### W4-INSPECT-B · 裁决

回执 [`receipts/W4-INSPECT-B.md`](./receipts/W4-INSPECT-B.md)。主智能体**亲读**四张表并独立复核了最关键的一条：

| 复核 | 命令 | 结果 |
|---|---|---|
| 「schemastery 双副本 → `instanceof` 失效 → `config.mjs` schema 被 Host 拒识」是否成立 | `node --input-type=module -e "…Schema.from(sA)…"` 实测跨副本 | **`kSchema cross: true` / `Schema.from recognizes cross-copy: yes`** —— schemastery 用 `Symbol.for('schemastery')` 做 duck-typing，**不是** `instanceof`。→ 该风险**不成立**，判 **不修**（见 WI-023）。 |

| 裁决 | 问题 | 结论 | 理由 |
|---|---|---|---|
| **E1** | 双副本 `instanceof` 失效是否阻断 `config.mjs` | **不阻断，判「不修」** | 上面实测：`Schema.from()` 走 `kSchema` 符号判定，跨副本可用。`instanceof` 差异存在于 prototype 层但**不在消费路径上**。登记 **WI-023**，状态 `不修`，附影响评估。 |
| **E2** | `globalThis.__schemastery_index__` / `__schemastery_refs__` 是否计入 §0.0 | **不计入，判「不修」** | 来自**上游** `@deepseek-ai/schemastery`（在 `lib/index.mjs` 明文可见 `globalThis.__schemastery_index__??=0`），不是本插件写的；且 `__schemastery_refs__` 在 `toJSON()` 末尾被置回 `undefined`，`index__` 只是单调计数器。登记 **WI-024**，`不修`。 |
| **E3** | `probe-import-timing` 依赖 `DSH_PROBE_REAL_HOME` | **要修，P2** | 该探针依赖真实 profile 目录存在才可测 → 在纯隔离环境会 skip/失真。登记 **WI-025**。 |
| **E4** | tgz hash 变但 size 不变（并行改源码未重建） | **要重建，但归 R3** | `dist/*.tgz` 本身就不该入树（WI-006）。重建属于「体积账」动作，与 C-BASELINE 一起做。**不追加登记**（已有 WI-006 覆盖）。 |

**B 段正向结论（记入账，不改）**：`process.env` 差集 `added=[] removed=[]`（apply/dispose 前后）；`exit/SIGINT/SIGTERM` 0→1→0；`uncaughtException`/`unhandledRejection` 恒 0；`scrub-env` 不改 `process.env`；真实 `~/.dsh` mtime 前后不变。冷导入中位 **25.987 ms**；apply **9.94 ms** / heap **+673 968 B**；热路径 `take` **1.82 µs/op**、`ask+take+complete` **8.91 µs/op**；1000 次 ask 无单调增长。

**新增登记**

| ID | 问题 | 类型 | 最小复现 | 期望 vs 实际 | 根因 · 证据 | 簇 | 状态 | 优先级 |
|---|---|---|---|---|---|---|---|---|
| **WI-023** | schemastery 在同一 Host 内存在**两个物理副本**：插件 `node_modules/@deepseek-ai/schemastery/index.js`(322 B，指向 asar) 与 profile `node_modules/@deepseek-ai/schemastery/lib/index.mjs`(22 988 B)；`instanceof` 跨副本为 `false` | 依赖问题 | `node --input-type=module -e "…见上复核…"` | 期望「风险存在」；实际 **`Schema.from` 用 `Symbol.for('schemastery')` 判定，跨副本可用** | `RC-UNKNOWN`→**已查清** · 证据 `schemastery/lib/index.mjs` 的 `const kSchema=Symbol.for('schemastery')` + `Schema.from` 分支；`config.mjs:20-21` | —（不归簇） | **不修**（影响评估：`instanceof` 差异不影响 config schema 消费路径；若将来引入 `instanceof Schema` 判定需重新评估） | P3 |
| **WI-024** | schemastery 加载后 `globalThis.__schemastery_index__` / `__schemastery_refs__` 永久新增 | 隐藏-全局副作用 | 见 [`w4-ib-global-side-effects.mjs`](./workbench/w4/_probe/w4-ib-global-side-effects.mjs) | 期望「插件不污染 globalThis」；实际有 2 个键 | `RC-UNKNOWN`→**已查清** · 证据 **上游** `schemastery/lib/index.mjs`：`globalThis.__schemastery_index__??=0`；`__schemastery_refs__` 在 `toJSON()` 末尾 `=undefined` | —（不归簇） | **不修**（理由：本插件无法控制上游；键名 `__schemastery_*` 已命名空间化；`index__` 仅单调计数器，`refs__` 会复位；影响评估：无跨插件冲突证据） | P3 |
| **WI-025** | `probe-import-timing` 依赖 `DSH_PROBE_REAL_HOME`（真实 profile 目录），纯隔离环境下不可判 | 隐藏-边界（探针可移植性） | `node dsh-ide-plugin/scripts/probe-import-timing.test.mjs`（不设 `DSH_PROBE_REAL_HOME`） | 期望「探针自足」；实际依赖外部真实 home | `RC-ENV` · 证据 `scripts/dsh-probe-plugin.mjs` 把 `DSH_PROBE_REAL_HOME` 传给每个探针 | `C-BASELINE` | **待解决** | P2 |

### W4-INSPECT-A · 裁决 **放行**（61 例 / 违反 2）

回执 [`receipts/W4-INSPECT-A.md`](./receipts/W4-INSPECT-A.md)，61 例逐行带命令与毫秒。主智能体**亲读** 61 行并独立复核了唯一违反点的代码：

| 复核 | 命令 | 结果 |
|---|---|---|
| `ask` 是否真的放行 `NaN`/`Infinity` | `Get-Content dsh-ide-plugin/agent/inbox.mjs \| Select -Skip 120 -First 25` | `:127 const timeoutMs = typeof exec.timeoutMs === 'number' ? exec.timeoutMs : askTimeoutMs` —— `typeof NaN === 'number'` 为 `true` → **确实放行**；`:139 setTimeout(…, timeoutMs)` 直接吃非有限值 → Node clamp 到 1ms。**违反成立。** |

| 裁决 | 问题 | 结论 | 理由 |
|---|---|---|---|
| **F1** | `NaN`/`Infinity`/`2**31` 是否算契约违反 | **算，登记 WI-026（P1，不是 P2）** | 三条理由：①`typeof` 类型闸放行了**语义非数**的值，属类型校验缺陷而非「边界事实」；②错误文案 `within NaNms` 是**失真文本**，会把排查者引向错误方向；③一旦 HOST-EXTEND 做 session-scoped mount，任何上游传 `Infinity`（「等着，别超时」是常见意图）都会变成 1ms 立即失败。**升级为 P1** 是因为它属于 `C-INBOX-BLOCK` 簇的**类型闸**面，与 WI-022（背压）同批根治成本几乎为零。 |
| **F2** | `probe-spill` 门禁红是否单列 | **不单列，已由 WI-019 覆盖** | 该红是 WI-019 的症状，已在 R1 登记为 P0。W4-INSPECT-A 的 61 例与其无关（回执已自证）。**成本控制**：不重复登记。 |
| **F3** | `config.appDir` 只校验 `string`（空/10k/NUL/穿越均通过）是否要在 schema 加限 | **不加，判「不修」** | 回执实测：`resolveAppDir` 对空串/10k/NUL **全部安全回退**到 checkout（`configuredEmpty=>D:\DSH-IDE`），未产生空路径启动。`NUL` 与 `..` 都到不了 `spawn` 参数（下游有 `existsSync` 闸）。**加 schema 约束会引入新的失败模式**（用户合法路径被拒），收益为负。登记 **WI-027**，`不修`，附影响评估。 |
| **F4** | `writeEditorAiState` 的 ESM monkeypatch 方法学 | **接受回执的替代方案** | 命名导入不可 patch 是 ESM 语义事实；回执用「`DSH_HOME` 指向文件」制造真实 `mkdirSync`/写盘失败，并实测拿到 `{ok:false,code:'write-failed',error:'EEXIST…'}`。这是**等价强度**更高的证据（真实系统调用而非 mock）。**接受，不登记缺陷。** |

**新增登记**

| ID | 问题 | 类型 | 最小复现 | 期望 vs 实际 | 根因 · 证据 | 簇 | 状态 | 优先级 |
|---|---|---|---|---|---|---|---|---|
| **WI-026** | `inbox.ask` 的类型闸放行非有限 `timeoutMs`：`typeof NaN === 'number'` 为真 → `setTimeout` 被 Node 静默 clamp 到 **1 ms**，错误文案却写 `within NaNms` / `within Infinityms`（失真）。`2**31` 同样触发 `TimeoutOverflowWarning` 并 clamp 到 1 ms | 隐藏-边界 | `$env:DSH_HOME=Join-Path $env:TEMP 'w4-ia-home-x'; node docs/workbench/w4/_probe/w4-ia-inbox.mjs`（IA-03 / IA-04）；`node docs/workbench/w4/_probe/w4-ia-timeout-overflow.mjs`（IA-58） | 期望「非有限/超 int32 的 timeout 显式拒绝，或钳到安全上限并如实告知」；实际 silent clamp 1 ms + 失真文案 | `RC-CONTRACT` · 证据 `agent/inbox.mjs:127,131,139`；实测 `NaN`→`TimeoutNaNWarning`+`within NaNms`（0.405 ms）、`Infinity`→`TimeoutOverflowWarning`+`within Infinityms`（15.038 ms） | `C-INBOX-BLOCK` | **待解决** | **P1** |

**判「不修」**（记入登记册 §1.5）

| ID | 问题 | 理由 | 影响评估 |
|---|---|---|---|
| **WI-027** | `config.mjs` 的 `appDir` 只校验 `string`：空串 / 10 000 字符 / 含 NUL / 含 `..` 全部通过 schema | `launch/app-dir.mjs resolveAppDir` 实测对四类输入**全部安全回退**到 checkout（`configuredEmpty=>D:\DSH-IDE`、`NUL=>D:\DSH-IDE`、`10k=>D:\DSH-IDE`），未产生空路径 `spawn`；加 schema 约束会让用户的合法长路径被拒，收益为负 | 无功能影响；仅「配置错误时错误信息不够具体」 |

### W4-FIX-INBOX（R2）· 裁决 **放行**

主智能体**独立复跑**了全部三条验收命令（不看自述）：

| 复跑 | 命令 | 结果 |
|---|---|---|
| 全量门禁 | `node scripts/dsh-probe-plugin.mjs` | **exit 0 · `87 offline probes passed`** |
| 新背压探针 | `node dsh-ide-plugin/scripts/probe-inbox-backpressure.test.mjs` | exit 0 · `300 asks -> 256 pending / >=44 queue-full; live-aware shared downgrade <50ms; timeout gate` |
| 反向探针 | `node dsh-ide-plugin/scripts/probe-spill-removed.test.mjs` | exit 0 · `no diagnostics spill/notice path; accepted write returns next-layer decision unchanged` |
| 注册探针 | `node dsh-ide-plugin/scripts/probe-ide-tools-registration.test.mjs` | exit 0 · `7 tools, deferLoading, presence-safe shared fallback, reversible` |
| 死符号全仓 | `git grep -n 'isSharedIdeTool' -- .` | **exit 1（0 命中）** |
| 死符号全仓 | `git grep -n 'appendToolNotice\|formatDiagnosticsBlock\|maybeSpillDiagnostics\|safeFilePart\|DIAG_SPILL_CHARS' -- .` | 仅 1 命中，且是 `docs/workbench/w3/receipts/_raw/W3-REV-static.md:54`（历史静态扫描**存档**，非代码） |

并且**亲读**了实现（不只信回执）：

- `agent/inbox.mjs:25 DEFAULT_MAX_PENDING = 256`；`:40-42` `maxPending` 解析（`Number.isFinite && >= 1` → `Math.floor`，否则默认）；`:130-132` 超限 `Promise.reject('dsh-ide inbox queue is full (n/256); IDE is not draining requests')`；`:138 Number.isFinite(raw) && raw > 0 ? Math.min(raw, 2_147_483_647) : askTimeoutMs`；`:361` 导出 `isLive`。
- `agent/tools.js:47 SHARED_TOOLS` + `:76 unavailable()` + `:78-85 askShared`（`SHARED_TOOLS.has(name) && inbox.isLive() === false` → 直接 `{available:false, reason:'no IDE editor peer is polling'}`，**不调用 ask**）。
- `agent/auto-context.mjs`：五个 spill 符号 `Select-String` **零命中**。

| 裁决 | 问题 | 结论 | 理由 |
|---|---|---|---|
| **G1** | T1 选 B 案（删 spill 路径）还是 A 案（改造成下一回合注入） | **B 案成立，不动 A 案** | ①A 案是**产品功能新增**（同回合诊断回贴），不属于「撕补丁/删死代码」，且需 `systemPrompt.context` 的下一回合时序设计 → 应以独立产品决策立项，不得塞进本轮；②B 案把「零调用 + 门禁红」一次解决，且反向探针钉死了「不可回归」；③`docs/DSH-IDE-编辑器耦合.md:154` 仍写「写后 Silent format + `waitMarkersStable`；失败时工具结果 `[IDE] … skipped`（原 G7，已落地）」——**这条产品声明现在与实现不符**，必须登记（见 WI-028）。 |
| **G2** | 真机验收仍缺 | **接受，归入 WI-008 未决** | 真机三步（IDE 开+long-poll 时 Desktop 发 tool 消息 / write 回合 / 关 IDE 后 Shared 即时降级）不可由离线探针替代。 |

**R2 结论：`C-INBOX-BLOCK` 的「可离线根治」部分全部完成；剩余 2 个成员转为未决（阻塞原因明确）。**

### W4-INSPECT-R2（R2 后巡检）· 裁决 **放行**

回执 [`receipts/W4-INSPECT-R2.md`](./receipts/W4-INSPECT-R2.md)，10 个探针、8 条全过、违规 0。主智能体复核了两处最关键的：

| 复核 | 命令 | 结果 |
|---|---|---|
| 死符号全仓（含 docs） | `git grep -n 'appendToolNotice\|…' -- .` | 仅 `docs/workbench/w3/receipts/_raw/W3-REV-static.md:54`（历史存档） |
| 区域指纹变化归因 | 对照 ② 偏差表 | `agent` `4c0ae23a`→`ccd0800e`、`scripts` `7e620ca6`(92)→`850c976f`(94)、`root-files` 未变（`1d650008`）→ 与 R2 的 4 个脚本增删 + 3 个 agent 文件修改**完全吻合**，无未归因变化 |

| 裁决 | 问题 | 结论 | 理由 |
|---|---|---|---|
| **H1** | 门禁是否接受「真实 DSH_HOME 87/87 / 空 DSH_HOME 1/87」双轨 | **不接受双轨；单一口径 + 一条登记** | 门禁必须**读数唯一**，否则「全绿」永远可被解释。规定：验收数字**一律取真实 `DSH_HOME` 下 `87/87`**（与主智能体独立复跑一致）；空 `DSH_HOME` 的 1/87 失败**已登记为 WI-025**（`probe-import-timing` 依赖真实 profile），修掉它之后双轨自然消失。→ **不新增 WI**。 |
| **H2** | 反向探针含符号字面量，「含探针 git grep 0 命中」是否收紧 | **收紧为「生产代码 0 命中」，测试字面量豁免** | 反向断言必须引用符号名才能断言其不存在，这是测试范式固有；要求「连测试里都不能出现」会迫使写 `'append'+'ToolNotice'` 这类**可读性更差的规避写法**，属于为规则而规则。→ 裁决：口径改为「`dsh-ide-plugin` 内**非 `scripts/`** 的代码 0 命中 + `scripts/` 内仅允许出现在**反向断言的字面量列表**中」。登记 **WI-029**（口径修正，非缺陷）。 |
| **H3** | `noTakerTimer` 与 ask timer 延迟相等时错误文案归属不稳定 | **不修，登记为低危观察** | 实测时长正确（121.871 ms），只是「平局时先注册者赢」。用户看到的都是「IDE 没答」，可诊断性无实质差别；为稳定文案引入 `clearTimeout` 时序会让 `noTakerTimer` 语义耦合到 ask timer。登记 **WI-030**，`不修`。 |
| **H4** | 任务书邻区描述过时（routes 不直接调 `createSession`/`inbox.take`；`client.js` 无 `/ide/take` 字面量） | **接受为任务书缺陷，不改代码** | 已在 R2 任务书里描述错了两处；真实路径是 `peer/attach.mjs:136 createSession({… inbox})` 与 `peer/session.mjs:296` long-poll。登记 **WI-031**（`RC-DOC`，`不修` 代码 / 修文档）。 |

**新增登记**

| ID | 问题 | 类型 | 最小复现 | 期望 vs 实际 | 根因 · 证据 | 簇 | 状态 | 优先级 |
|---|---|---|---|---|---|---|---|---|
| **WI-028** | **产品契约漂移**：`docs/DSH-IDE-编辑器耦合.md:154` 声明「写后：Silent format + `waitMarkersStable`；失败时工具结果 `[IDE] … skipped`（原 G7，已落地）」，但 R2 之后 `ide.diagnostics` 的返回值**无人消费**（只 `await` 再丢弃），且**不再**回贴到 tool result | 隐藏-契约漂移 | `Select-String -Path dsh-ide-plugin/agent/auto-context.mjs -Pattern 'ide.diagnostics' -Context 0,8`（无赋值、无使用）；对照 `docs/DSH-IDE-编辑器耦合.md:154` | 文档 ⇒ 期望「失败时工具结果带 `[IDE] … skipped`」；实际 fire-and-forget，tool result **完全不带** IDE 通知 | `RC-CONTRACT` · 证据 `agent/auto-context.mjs:171-189`（`void hostSafePromise(...)`，结果丢弃）；`docs/DSH-IDE-编辑器耦合.md:154` | `C-INBOX-BLOCK` | **待解决**（产品二选一：改文档 或 立项 A 案） | **P1** |
| **WI-029** | 「死代码删除后 `git grep` 0 命中」口径不可同时满足（反向探针必须含符号字面量） | 文档偏差（口径） | `node docs/workbench/w4/_probe/w4-r2-deadcode-sweep.mjs D:\DSH-IDE` → `testLiteralHits` 5 行；而 `git grep -- dsh-ide-plugin` exit 1 | 期望「含探针也 0 命中」；实际反向探针第 17-21 行含 5 个符号字面量 | `RC-DOC` · 证据 `scripts/probe-spill-removed.test.mjs:15-20` | `C-DOC-DRIFT` | **不修**（口径已改：生产代码 0 命中 + 测试字面量豁免；HI-029 记录以便下轮沿用同一口径） | P3 |
| **WI-030** | `noTakerTimer` 与 ask timer 延迟相等时，快失败错误文案由「先注册者」决定（有时是 `within Xms`，有时是 `no editor peer is polling`） | 隐藏-时序并发 | `node docs/workbench/w4/_probe/w4-r2-timeout-notaker.mjs`（R2-04a vs R2-04a2） | 期望「文案稳定指明 no-peer」；实际平局时不确定性，**时长正确**（121.871 ms） | `RC-CONTRACT` · 证据 `agent/inbox.mjs:201-216` | `C-INBOX-BLOCK` | **不修**（影响评估：仅文案，不影响判定与超时；修它会把 noTakerTimer 语义耦合到 ask timer） | P3 |
| **WI-031** | R2 任务书对邻区关系的描述过时：`peer/{open,startup}-routes.mjs` 并不直接调 `createSession`/`inbox.take`；`catalog/client.js` 无 `/ide/take`、`/ide/complete` 字面量 | 文档偏差 | `node docs/workbench/w4/_probe/w4-r2-neighbor-contract.mjs D:\DSH-IDE`（R2-N05/N06） | 任务书 ⇒ 期望如描述；实际 `peer/attach.mjs:136` 创建 session 并注入 inbox，`peer/session.mjs:296` 长轮询 | `RC-DOC` · 证据 `docs/workbench/w4/tasks/W4-INSPECT-R2.md` §邻区表；`peer/attach.mjs:136`；`peer/session.mjs:296` | `C-DOC-DRIFT` | **不修**（代码无缺陷；任务书为一次性文档，已在回执留档） | P3 |

### W4-BASELINE（R3 改动）· 裁决 **放行**

主智能体**独立复跑**四条：

| 复跑 | 命令 | 结果 |
|---|---|---|
| 空 home 门禁 | ` $env:DSH_HOME=<全新空临时目录>; node scripts/dsh-probe-plugin.mjs ` | **exit 0 · ` 87 offline probes passed `** |
| 产物字节 | ` Get-ChildItem dsh-ide-plugin/dist/*.tgz ` | **106 258 B**，mtime ` 13:44:40 ` |
| 产物 sha256 | ` Get-FileHash -Algorithm SHA256 ` | ` c9754d605cc384311be0c03… ` 与 ` SHA256SUMS.txt ` **完全一致** |
| tgz 结构 | ` 	ar -tzf ` | **60 entries / 0 dirs** |

**亲读实现**：探针自建 ` profiles/desktop/node_modules/@deepseek-ai/schemastery `（` package.json ` + ESM ` index.js ` stub），设 ` process.env.DSH_PROFILE_DIR `，` delete process.env.DSH_PROBE_REAL_HOME `，` inally rmSync(fixtureRoot) `。` shared/host-package.mjs:42 ` 优先读 ` nv.DSH_PROFILE_DIR `，` :50-54 ` 把它当作 profile root → 解析链成立，**不是**写死 hack。

| 裁决 | 问题 | 结论 | 理由 |
|---|---|---|---|
| **I1** | 探针用**手写 stub** 而非真实 schemastery，是否算「作弊」 | **接受，但必须登记代价** | 真实包在纯 Node 下不可读（asar）；要测真包只能依赖真实 profile → 与「探针自足」直接冲突，二者不可兼得。stub 仍保留关键断言（` 	ypeof mod.Config === 'function' `），能捕获「解析失败 → Config 为 undefined」这类真回归；冷导入 23.1–30.7 ms 与 W4-INSPECT-B 真包 25.987 ms 同量级，开销未被掩盖。→ 登记 **WI-032**（` 不修 `，附本论证）。 |
| **I2** | 门禁读数是否终于单一 | **是，双轨消除** | 空 home 与真实 home 都是 ` 87/87 exit 0 `。R2 裁决 H1 设的「只认单一读数」现在两个环境给出同一读数，矛盾自动消失。 |

### W4-INSPECT-R3（R3 后巡检）· 裁决 **放行（第 6 条改判通过，第 1 条降级为有条件通过）**

回执 ` [eceipts/W4-INSPECT-R3.md](./receipts/W4-INSPECT-R3.md) `，3 个探针、6 条。子智能体主动**更正了第 1 条口径**（从「通过」改为「有条件通过 + 拟登记」），这一自我纠正**记功**。

| 裁决 | 问题 | 结论 | 理由 |
|---|---|---|---|
| **J1** | 第 6 条 iles[] 受控集合指纹 c1c2e4bc(59) → 9575d21d(59) 差异归因 | **改判通过；归因为「历史工作树漂移」** | 主智能体独立核对 ` iles[] ` 覆盖区 59 个文件的 mtime：最新 10 个全部落在 **13:04 之前**（` gent/tools.js 13:04 `、` inbox.mjs 12:36 `、` uto-context.mjs 12:35 `、` README/LAYERS 12:20 `、` ttach.mjs 12:15 `、` catalog/client.js 11:16 `、` peer/session.mjs 09:48 ` …）→ **R3（13:37 起）一个都没碰**。且 ` dist/ ` 不在 ` iles[] ` 展开集内。结论：差异是 **W4-T0 → 现在的累积漂移**，不是 R3 引入。**滚动基线必须带时点标注**，这正是 WHY 我在 ① §2.1 已建「后续时点指纹」表。 |
| **J2** | 第 1 条 fixture 残留（` %TEMP%/dsh-ide-import-timing-iso{,2} ` 两枚既有目录） | **登记 WI-033（P3，待清理）** | 实测 R3 **新增残留 0**（` ADDED=0 `），` inally rmSync ` 生效；两枚既有目录创建于 09:54/09:55，**早于 R3**（13:37），来自更早的手工实验。属真残留但非 R3 引入。 |
| **J3** | 第 3 条「stub 失效必须红」的反例设计是否有效 | **有效，且必须保留** | 回执实测：baseline exit 0、` 	hrow ` 变异 exit 1、` z.object 返回 object 而非 function ` exit 1（` AssertionError: index.js must re-export Config `）。这证明该探针**不是怎么写都绿**，是真正的 characterization。 |

**新增登记**

| ID | 问题 | 类型 | 最小复现 | 期望 vs 实际 | 根因 · 证据 | 簇 | 状态 | 优先级 |
|---|---|---|---|---|---|---|---|---|
| **WI-033** | ` %TEMP% ` 下两枚遗留 fixture 目录 ` dsh-ide-import-timing-iso ` / ` -iso2 `（创建 09:54/09:55），来自更早手工实验，非当前探针泄漏 | 隐藏-状态残留 | ` Get-ChildItem C:\Users\xiaow\AppData\Local\Temp -Filter 'dsh-ide-import-timing-*' ` → 2 枚；` 
ode docs/workbench/w4/_probe/w4-r3-fixture-hygiene.mjs D:\DSH-IDE ` → ` ADDED=0 ` | 期望「无遗留」；实际 2 枚历史目录 | ` RC-ENV ` · 证据 mtime 09:54/09:55 早于 R3 13:37；当前探针 ` probe-import-timing.test.mjs:50-56 ` 有 ` inally rmSync ` | ` C-BASELINE ` | **待解决**（P3，清理动作属破坏性写，留给用户或收尾轮） | P3 |
### W4-CAPSPLIT（R6 · R8 能力三分）· 裁决 **放行**

回执 ` [eceipts/W4-CAPSPLIT.md](./receipts/W4-CAPSPLIT.md) `。**本轮是「用户会话外定案 → 代码落地」**，不是加功能。

**主智能体独立复跑（全部自测，不看自述）**：

| 复跑 | 命令 | 结果 |
|---|---|---|
| 全量门禁 | ` 
ode scripts/dsh-probe-plugin.mjs ` | **exit 0 · 87 offline probes passed** |
| 旧 tool 名残留（生产） | ` git grep -n 'ide_diagnostics\|ide_buffers\|ide_open_diff\|ide_test_failures\|ide_search_view\|ide_terminal_tail\|ide_scm_status' -- dsh-ide-plugin ':!dsh-ide-plugin/scripts' ` | **0 命中** |
| ` egisterIdeTools 运行期调用方 ` | ` git grep -n 'registerIdeTools(' -- dsh-ide-plugin ':!dsh-ide-plugin/scripts' ` | 仅 ` 	ools.js:31 ` 定义 → **零调用方** |
| ` 	ools.register 调用点 ` | ` git grep -n 'tools.register' -- dsh-ide-plugin/agent ` | 仅 ` 	ools.js `（HOST-TOOL registrar）+ ` ttach.mjs:11 ` 注释禁止语 |
| new ` scm_status ` 行为 | 自建 ` git init ` 干净仓 / 脏仓 / 非仓三例 | **干净仓 epositoryCount:1, groups:[]（93.9 ms）** / 脏仓 groups:[{Untracked,1}] / 非仓 {available:false, reason:'fatal: not a git repository'} |
| README | ` (Get-Content README.md)[2],[4],[12] ` | 三行均已改为「one HOST-TOOL ` scm_status ` + six IDE-CAP 不进共享注册表」，**英文行也已改** |
| ` gent/attach.mjs ` | 全文 | **40 行**（原 200 行），**不 import tools.js**、**不 inject tools** |

| 裁决 | 问题 | 结论 | 理由 |
|---|---|---|---|
| **K1** | T1 归属：` ide_scm_status ` 是 A（HOST-TOOL）还是 B（IDE-CAP） | **A 成立** | 证据：` dshCapabilityHandlers.ts:21 ` 只注入 ` ISCMService `；` :540-561 ` 的 ` scmStatus() ` 只读 ` epositories ` / ` ootUri ` / ` groups[].resources.length ` / ` epositoryCount `，**无 editor / window / focus 依赖**。→ 纯 git 语义，可由 Host ` git ` 复现。**但我不接受「原样保留」**：见 K2/K3。 |
| **K2** | ` maxRepositories ` 参数声明了却不用 | **已修**（删该参数） | 参数谎报会让模型以为可限流。现 ` parameters ` 只剩 ` path `（` 	ools.js:76-78 `）。 |
| **K3** | ` epositoryCount ` 语义错：原实现 ` ntries.length > 0 ? 1 : 0 ` 把「干净仓库」报成 0 个 repo | **已修**（先 ` git rev-parse --is-inside-work-tree ` 判定，是仓库即 1） | 实测确认：干净仓现返回 ` epositoryCount:1, groups:[] `，与 IDE 侧 ` scmService.repositoryCount ` 语义一致。 |
| **K4** | 子智能体指出我给的 ` 	oolsCbs.length === 0 ` 改法是错的（` uto-context.mjs ` 的 ` inject(['tools']) ` 是**合法 hook 注册**） | **按它的实质改法采纳** | 它改为「静态禁止 ` egisterIdeTools `/` 	ools.register `/presence；运行时允许 1 个 auto-context inject，并断言 ` egistered.length === 0 `；pre/post 半段一字不动」。**守卫更强而非更弱**，且没有削弱 R2 的回归钉子。**记功。** |
| **K5** | ` @deepseek-ai/dsh-tools ` peer 无运行期 import，是否删 ` package.json:39 ` | **保留，不删**（登记为观察项） | ` 	ools.js ` 的 ` egisterIdeTools(tools, inbox, api) ` 仍以 ` pi.defineTool ` 为**参数契约**；一旦 HOST-EXTEND 的 session-scoped 挂载落地，第一个 ` import ` 就会出现在那里。此时删 peer 会在将来引入「补回去」的往返。→ **保留 + 在登记册记「当前零运行期消费者」**（WI-034）。 |
| **K6** | ` probe-inbox-backpressure ` 的 Shared fallback 段 | **整段删除，不搬迁** | ` skShared `/` SHARED_TOOLS ` 已不存在，那段覆盖的对象也没了。搬 legacy-compat 会复活一段对**已删实现**的断言。 |

**新增登记**

| ID | 问题 | 类型 | 最小复现 | 期望 vs 实际 | 根因 · 证据 | 簇 | 状态 | 优先级 |
|---|---|---|---|---|---|---|---|---|
| **WI-034** | ` @deepseek-ai/dsh-tools ` 在 ` peerDependencies ` 中声明，但**运行期零 import**（` 	ools.js ` 只经 ` pi.defineTool ` 参数接收） | 依赖问题 | ` git grep -n 'dsh-tools' -- dsh-ide-plugin ':!dsh-ide-plugin/scripts' ` → 仅注释/参数契约/` package.json:39 ` | 期望「声明的 peer 有运行期消费者」；实际仅参数契约 | ` RC-ENV ` · 证据 ` dsh-ide-plugin/package.json:39 `；` gent/tools.js:31 ` | ` C-BASELINE ` | **待解决**（观察项：HOST-EXTEND 挂载落地后自然消解；届时若仍无 import 则应删声明） | P3 |
| **WI-035** | ` egisterIdeTools ` 当前**零运行期调用方**：HOST-TOOL ` scm_status ` 已定义、` deferLoading ` 已设，但**没有挂载点** | 隐藏-死代码粘连 | ` git grep -n 'registerIdeTools(' -- dsh-ide-plugin ':!dsh-ide-plugin/scripts' ` → 仅定义 | 期望「R8 的 HOST-TOOL 真的可用」；实际**定义存在但从不注册** → 模型看不到 ` scm_status ` | ` RC-CONTRACT ` · 证据 ` gent/tools.js:31 ` 定义 vs 零调用；` gent/attach.mjs ` 已删 import（R8 正确）但**无人接手挂载** | ` C-INBOX-BLOCK ` | **待解决**（P1：这是 R8 落地的**未完成半边**——删对了，但没接上） | **P1** |
### W4-R7（能力可用性与开销收敛）· 裁决 **放行（4 件全落）**

主智能体**独立复跑**：

| 复跑 | 命令 | 结果 |
|---|---|---|
| 全量门禁 | ` 
ode scripts/dsh-probe-plugin.mjs ` | **exit 0 · ` 89 offline probes passed `** |
| attach 终态 | 读 ` gent/attach.mjs:39-66 ` | ` ctx.inject(['tools']) ` 内**同步**捕获 ` injected.tools ` → ` wait loadApi() ` → ` egisterIdeTools `；` disposed ` 标志 + **同步返回 disposer**（按我给的写法）；` options.toolsApi ` 测试接缝 |
| ` scm_status ` 行为 | 读 ` gent/tools.js ` | cwd 先 ` xistsSync + statSync.isDirectory() `；` groupCounts ` 按 XY 分类并导出 |

**WI-036 / 037 / 038 / 039 → 已根治**（4 件逐条验收通过）。

### W4-INSPECT-R7（R7 后巡检）· 裁决 **放行，登记 6 条**

回执 ` [eceipts/W4-INSPECT-R7.md](./receipts/W4-INSPECT-R7.md) `，7 条：4 通过 / 1 条件通过 / 2 部分削弱。**主智能体逐条复核了 3 条 P1，其中 2 条是误判**：

| 巡检判定 | 主智能体复核 | 结论 |
|---|---|---|
| **S6 P1**「lifecycle HMR 段丢了 ` 	oolRegistrations===0 `」 | ` git diff -- dsh-ide-plugin/scripts/probe-plugin-lifecycle.test.mjs ` 只有**一处**改动（`:288 ` 由 ` === 0 ` 改为 ` deepEqual(['scm_status']) `）；` :338 ` 的首次 unload 断言**仍在**；二次 unload 段（`:364-376 `）**历史上就没有** tools 断言 | **误判为「R7 削弱」**；但**确属既有覆盖缺口** → 登记 **WI-043**（P1） |
| **S7 P1**「越权改 ` LAYERS.md ` / ` README.md ` / ` package.json `」 | mtime 核对：` LAYERS.md ` **15:56:21**（R7 起于 16:02，**是并行写入者**）；` package.json ` **09:33:02**（远早于 R7）；` README.md ` **16:23:23**（**确在 R7 窗口内**） | **2/3 误判**；` README.md ` 确为越权——但改动**内容正确**（R7 让 ` scm_status ` 真注册了，README 的 tool 描述必须同步，否则文档失真）。**根因是我的白名单没预见到「改动会连带使 README 失真」**。→ 记录为流程缺陷，不回滚 |
| **S1 P1**「disposer 单点依赖 ` injected.effect ` 返回值」 | 巡检自造的 fake 是 ` ffect(f){const d=f();return 42} ` —— **返回 42 是畸形 fake**；Cordis 的 ` ffect(factory) ` 契约就是「factory 的返回值即 disposer」 | **误判**（假阳性）。但「disposer 只有单一入口」作为风险点保留在 WI-043 的说明里 |

**主智能体自查新增 1 条**：` README.md:137 ` 仍写 ` gent/ L4 auto-context + §2 seven ide_* model tools (inbox ask only) ` —— **R7 改了 README 却漏了这行**（7 项 → 1 项）。**已当场修正**。

**登记**：WI-043（lifecycle 二次 unload 缺 tool 断言，P1）· WI-044（XY 语料只 7 例，P2）· WI-045（列表截断先切后滤，P2）· WI-046（2000 兜底不可达，P3）· WI-047（` path:123 ` 抛错逃逸，P2）· WI-048（coexistence 探针未入 git，P2，R5 commit 后消解）。
