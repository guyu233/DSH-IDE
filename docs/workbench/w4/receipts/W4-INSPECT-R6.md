# W4-INSPECT-R6 回执 — R6 改动后全项目巡检（R8 通道收敛）

- 任务 ID：W4-INSPECT-R6
- 执行时间：2026-12-11（Asia/Shanghai）
- 环境：Windows / pwsh 7.7.1 / Node v24.22.3 / ESM；未启动 Desktop / IDE / Computer Use。
- 写入范围：本回执 + `docs/workbench/w4/_probe/w4-r6-*.mjs`（6 个探针）。**未**改 `dsh-ide-plugin/**`、`dsh/**`、`src/**`、`docs/known-issues.md`；无 git 写操作。
- DSH_HOME：所有仓库内 Node 探针显式设 `DSH_HOME=%TEMP%\w4-r6-home-<guid>`；临时 harness 写 `%TEMP%`，经绝对 `file:///D:/DSH-IDE/dsh-ide-plugin/agent/tools.js` 导入。唯一例外：`node scripts/dsh-probe-plugin.mjs` 门禁沿用默认真实 profile（同 R2 理由，见「需裁决」）。
- 计时/内存：全部用 `performance.now()` / `process.memoryUsage()` 实测，单位 ms / bytes，无推算。
- **门禁复跑**：`node scripts/dsh-probe-plugin.mjs` → exit `0`，`87 offline probes passed`（失败 0，与 lead 独立复跑一致）。

## 8 条逐条判定

| # | 期望 | 实测（关键数字 / 命令 / exit） | 判定 |
|---|---|---|---|
| 1 | `scm_status` 真可达；`registerIdeTools` 零调用方；若有差一步给最小补丁 | `git grep -n 'registerIdeTools(' -- dsh-ide-plugin ':!dsh-ide-plugin/scripts'` → 仅 `agent/tools.js:31` 定义，0 调用。`node %TEMP%\w4-r6-mount.mjs`（DSH_HOME 隔离）→ 当前生产挂载 `registered=0`；补 4 行 `ctx.inject(['tools'], injected => ctx.effect(() => registerIdeTools(injected.tools,null,api)))` 后 `registered=1,name=scm_status`。execute 实测：干净仓 `102.054 ms` → `groups=[]`；脏仓 `120.674 ms` → `[{Untracked,1}]`；非仓 `49.791 ms` → `{available:false,reason:'fatal: not a git repository...'}`；`output.render()` = `[{type:'text',text:'Host source-control status read.'}]`；dispose 后 `registered=0` | **不通过（R8 只落半边）**：差且仅差一个宿主挂载点，见「最小补丁建议」 |
| 2 | `isLive`/`snapshot` 零消费者；`IDE_TOOL_NAMES` 仅探针用；无字符串/配置驱动依赖被删项 | `node docs/workbench/w4/_probe/w4-r6-deadcode.mjs` exit 0：`isLive` 仅 `agent/inbox.mjs`（69 定义、83 内部用、361 导出）；`snapshot` 仅 inbox 定义+导出（351/361，0 调用）；`IDE_TOOL_NAMES` 仅 `agent/tools.js`；9 个被删符号生产命中 0；`config_or_string_hits=[]`，`string_literal_refs=[]` | 通过（消费面确认为死代码/探针用；删除建议见问题 1/2） |
| 3 | §3.3「若」应去掉；`:85` 两句过期；`LAYERS.md` 旧描述核查 | `node .../w4-r6-contract-deps.mjs` exit 0：`docs/DSH-IDE-给DSH补充能力.md:119` 仍 `HOST-TOOL（若实现不依赖 IDE UI）`；`:85` 同时含「暂未挂插件 tool（DEF-34）」「旧 IDE-only 符号待删」（前半真、后半过期）；`:82` 旧名建议亦过期。`LAYERS.md:34` 已改为 R8 新边界，无 `registerIdeTools`/`tools.js` 旧描述 | **不通过（文档漂移 3 处）** |
| 4 | 最坏 context 字符 + scm model-facing 字符 + 删 6 tool 的 schema 字符差 | `node .../w4-r6-token.mjs` exit 0：极端输入（4000×长路径、20 openEditors→截 12、8 folders、超长 selection）→ `context_chars=88448`、`context_lines=6`、`heapUsed_delta=264032 B`、`rss_delta=217088 B`（`formatContextSnapshot` 在 `auto-context.mjs:229-260` 无逐行/总长上限）；`scm_model_facing_chars=324`、`render_chars=59`、`schema_chars=45`、`params_chars=117`、`description_chars=89`；HEAD 基线与当前 `JSON.stringify` 定义：`before=7 tools/4182 chars` → `now=1 tool/346 chars`，少 `3836 chars` | **不通过（context 无上限；工具 schema 项通过）** |
| 5 | `@deepseek-ai/dsh-tools` 零运行期 import；L4 是否禁 child_process | 实测：`agent/tools.js:15` `import { execFile } from 'node:child_process'`；`:61` `execFileAsync('git',…)`；零 `from '@deepseek-ai/dsh-tools'`（`package.json` peer 仍在）。**L4 边界原文**：HEAD `dsh-ide-plugin/agent/attach.mjs:5-6`「Does not spawn **windows**, hold credentials, or call Launch (L4 ↛ L2)」；HEAD `LAYERS.md:28-31` 只列 Agent→Peer/Launch 依赖，未禁子进程；当前 `agent/attach.mjs:5` 改为「Does not spawn Electron」；当前 `tools.js:11` 仅禁 `peer/`、`launch/`。`git` 是独立 OS 进程但非 Electron/窗口 | **通过（无「不 spawn 进程」硬边界被破）**：L4 现行边界允许 child_process（仅禁 peer/launch 与 spawn Electron/窗口），spawn git 未越界；child_process 使用本身仅作观察项。 |
| 6 | 不存在目录 / 文件非目录 / git 不在 PATH / 100+ 变更 / signal aborted | `node .../w4-r6-errors.mjs` exit 0（各次 `performance.now()` 实测）：不存在目录 `3.440 ms` `{available:false,reason:'spawn git ENOENT'}`；path 是文件 `1.311 ms` 同；git 不在 PATH `1.354 ms` 同；150 未跟踪文件仓 `110.953 ms` → `[{Untracked,150}]`；`exec.signal` aborted `2.811 ms` → `{available:false,reason:'The operation was aborted'}`。**注意**：前两类本应报 cwd 不存在/不是目录，实测把 `rev-parse` 的 ENOENT 原样透传，见问题 4 | 通过（无挂起、均即时结构化失败）；错误文案精度问题另登记 |
| 7 | `UU/AA/DD/R /子模块` 归类符合 git porcelain v1 语义 | 真实 git 合并：`UU both.txt`、`D  delete.txt`（clean delete，非 DD）→ groups `[{Other,1},{Deletion,1}]`；`R  old.txt -> new.txt` → `[{Addition,1}]`；` M sub` + `A  .gitmodules` → `[{Addition,1},{Modification,1}]`。确定性 porcelain 字面喂 `groupCounts`（`%TEMP%\w4-r6-porcelain-fixture.mjs` exit 0）：`UU→Other`、`AA→Addition`、`DD→Deletion`、`R / R →Addition`、` M→Modification`、`??→Untracked`、`D→Deletion` | **不通过（真 bug）**：`DD` 被归 Deletion、`R ` 被归 Addition、`UU` 被归 Other（both modified 冲突应单列）；见问题 5 |
| 8 | agent/scripts/root-files 指纹对比 R3 | `node .../w4-r6-fingerprint.mjs` exit 0（BASE 聚合算法）：`agent=4 files, 64a0c120…523`（R2 `ccd0800e…`→**变**）；`scripts=94 files, 7a0612fd…fdc`（R3 `eafa1baf…` / R2 `850c976f…`→**变**）；`root-files=7 files, 400a8448…18`（R2 `1d650008…`→**变**）。变化文件见下节 | 通过（指纹变化均可归因 R6 已记录改动） |

## 区域指纹变化清单（§8）

- `agent/`（4）：`agent/tools.js`（R6 +55/−169，删 6 IDE-CAP + SHARED，改 Host git）、`agent/attach.mjs`（R6 +17/−95，删 tools inject/registerIdeTools）。`inbox.mjs`/`auto-context.mjs` 文件仍在但本轮未归因新改动。
- `scripts/`（94）：`probe-ide-tools-registration.test.mjs`（+36/−51）、`probe-ide-tools-contract.test.mjs`（+17/−9）、`probe-inbox-backpressure.test.mjs`（删 Shared fallback 段）、`probe-desktop-ide-coexistence.test.mjs`（加强静态禁止）、`probe-l4-inject-crash.test.mjs`（+1/−3）、`probe-host-peers.test.mjs`（+1/−1）。
- `root-files/`（7）：`LAYERS.md`（+2/−2，L4 新 R8 描述）、`README.md`（+30/−15，改 6 处 tool 集合表述）。

## 第 1 条最小补丁建议（差一步的 4 行）

在 `dsh-ide-plugin/index.js` 的 `apply()` 内、`attachAgent(ctx, inbox)` 附近（`:90`）补同步 inject 挂载；必须在 inject fiber 内取 tools，不可 `await` 后再读 `ctx.tools`：

```js
// Host-TOOL: R8 无过滤直接注册（api 由 @deepseek-ai/dsh-tools peer 提供）
ctx.inject(['tools'], (injected) => {
  const dispose = registerIdeTools(injected.tools, inbox, api)
  ctx.effect(dispose, 'dsh-ide: host tools')
})
```

需 `import { registerIdeTools } from './agent/tools.js'` 与 `import * as api from '@deepseek-ai/dsh-tools'`（与探针 `probe-ide-tools-registration.test.mjs:61-87` 契约一致；具体 peer 导入方式按 `package.json` 现状裁决）。实测该形态注册 1、execute 三态正确、dispose 回收 0。

## 违规清单

1. 本轮无约束违规：仅写 `docs/workbench/w4/receipts/W4-INSPECT-R6.md` 与 `docs/workbench/w4/_probe/w4-r6-{deadcode,contract-deps,errors,token,fingerprint}.mjs` + `%TEMP%` harness；未改 `dsh-ide-plugin/**`/`dsh/**`/`src/**`/`known-issues.md`；未做 git 写操作；未启动 Desktop/IDE/CU。复现：`git status --porcelain` 中上述路径外无本轮新增修改（工作树原有大量既有改动非本轮产生）。
2. 唯一口径例外（需裁决复现）：`node scripts/dsh-probe-plugin.mjs` 用默认真实 DSH_HOME；R2 实测隔离空 DSH_HOME 下 `probe-import-timing.test.mjs` 因无法解析 `@deepseek-ai/schemastery` 1/87 失败。本轮按其口径取真实 profile 87/87。

## 拟登记问题（全字段）

### 问题 A：R8 HOST-TOOL 只删不挂，`scm_status` 运行时零可达

- **ID 建议**：`IDE-DEF-35`（新缺陷；若按台账仅为待办则用 `W4-R6-MOUNT-GAP`，请裁决）
- **类型**：功能缺口 / 契约落地半边
- **最小复现**：`git grep -n 'registerIdeTools(' -- dsh-ide-plugin ':!dsh-ide-plugin/scripts'` → 0 调用；`node %TEMP%\w4-r6-mount.mjs` → `A_current_production registered=0`，补 4 行 inject → `registered=1`，三态 execute 成功。
- **期望**：能力台账 §2–§3 / `LAYERS.md:34` / `README` 声明「HOST-TOOL 无过滤直接注册」，挂载后模型可见 `scm_status`。
- **实际**：生产 `attachAgent()`（`agent/attach.mjs:31-40`）只装 auto-context；`index.js:90` 调用但无 tools inject；工具永不注册。
- **根因 + 证据行号**：R6 删 `attach.mjs` 中 tools inject（原 HEAD `attach.mjs:29-96`）与 `import tools.js` 但未在 `index.js`/`attach.mjs` 补挂；当前 `agent/tools.js:31-108` 完整实现却零调用方。
- **簇**：R6 / W4-CAPSPLIT / IDE-DEF-34 共存簇
- **状态**：待裁决（建议开放）
- **影响面**：HOST-TOOL 能力不可见；Desktop 与 IDE 均无 `scm_status`；离线门禁 87/87 因探针静态构造注册而全绿，掩盖运行期缺口。
- **优先级**：高（本轮最重要；P1，代码 4 行可补，但需裁决归属）

### 问题 B：`groupCounts` porcelain 状态归类违反 git 语义

- **ID 建议**：`IDE-DEF-36`
- **类型**：行为缺陷 / 边界值错误
- **最小复现**：`node %TEMP%\w4-r6-porcelain-fixture.mjs`（直接喂构造 porcelain v1）→ `UU→Other`、`AA→Addition`、`DD→Deletion`、`R →Addition`、` M→Modification`；真实 git merge 场景 `node %TEMP%\w4-r6-edge.mjs` → porcelain `UU both.txt` / `D  delete.txt` → groups `[{Other,1},{Deletion,1}]`（DD/AA 未在该 merge 拓扑出现）。
- **期望**：`UU`/`AA`/`DD` 明确归为冲突（或独立 Conflict 组），`R ` 按“索引新增+工作树重命名”语义不应只算 Addition；` M`（含 submodule dirty）归 Modification 正确。
- **实际**：`tools.js:52` `status.includes('D')` 把 `DD` 归 Deletion；`:55` `includes('A')||includes('C')||includes('R')` 把 `R ` 归 Addition；`UU` 落 `:56 Other`；冲突无法区分。
- **根因 + 证据行号**：`dsh-ide-plugin/agent/tools.js:47-60`（`groupCounts`），按字符 includes 而非 porcelain 两列 XY 语义；`status.slice(0,2)` 于 `:51`。
- **簇**：R6 / R8 capability split / SCM grouping
- **状态**：开放（实测复现）
- **影响面**：merge 冲突场景模型收到的 group counts 语义错误（冲突被吞进 Deletion/Other/Other），影响 auto-context 与 agent 判断；不改底层 git 数据。
- **优先级**：中（P2；冲突态为低频但高风险误判）

### 问题 C：极端 context 注入无长度上限

- **ID 建议**：`IDE-DEF-37`
- **类型**：性能/token 预算缺陷（契约 §0.0「token/上下文占用小」）
- **最小复现**：`node docs/workbench/w4/_probe/w4-r6-token.mjs` → `context_chars=88448`、`heapUsed_delta=264032 B`、`rss_delta=217088 B`。
- **期望**：systemPrompt.context 有可预测上限（如总长/单字段截断），极端长路径与多 openEditors 不刷屏。
- **实际**：`agent/auto-context.mjs:229-260` 仅 `openEditors.slice(0,12)` 限 12 项，其他字段全量拼接；`Folders` 无上限、路径无截断，6 行可达 88k 字符。
- **根因 + 证据行号**：`agent/auto-context.mjs:253-257`（openEditors 截 12 但每项无限长）、`:232-242`/`:256-258` 无字段上限；注入点 `:121-137`。
- **簇**：M3 auto-context / 契约 §0.0
- **状态**：开放（实测）
- **影响面**：每次 model request 的 systemPrompt 可达 ~88k chars（约 >20k tokens），挤压模型上下文、抬高内存；正常场景不受影响。
- **优先级**：中高（P2；产品秉持硬约束）

### 问题 D：错误路径文案把 cwd 错误误报为 git 缺失

- **ID 建议**：`IDE-DEF-38`
- **类型**：错误处理精度 / 可观测性
- **最小复现**：`node docs/workbench/w4/_probe/w4-r6-errors.mjs` → missing_dir `3.440 ms reason='spawn git ENOENT'`；path_is_file `1.311 ms` 同；git_not_on_path `1.354 ms` 同（三者不可区分）。
- **期望**：目录不存在/是文件应报 `cwd` 相关可读原因；git 不在 PATH 报 git executable 缺失；均结构化即时失败。
- **实际**：`tools.js:61-69` `execFileAsync('git', …, {cwd})` 的 `ENOENT` 被 `:93-95 catch` 原样 `unavailable(error)`，`error.message` 仅 `spawn git ENOENT`。
- **根因 + 证据行号**：`dsh-ide-plugin/agent/tools.js:61-69,86-95`；Node `execFile` 对不存在 cwd 与缺失命令均返回 ENOENT。
- **簇**：R6 error paths
- **状态**：开放
- **影响面**：模型/用户无法区分 workspace path 错误与环境 git 缺失；不改功能可达性（均 fail fast）。
- **优先级**：低（P3）

### 问题 E：能力台账文档三处过期（§3.3 「若」、`:85` 双句、`:82` 旧名）

- **ID 建议**：`DOC-R6-DRIFT`（文档问题，是否入 IDE-DEF 请裁决）
- **类型**：文档漂移
- **最小复现**：`node docs/workbench/w4/_probe/w4-r6-contract-deps.mjs` → `CAP_L119`、`:85`、`:82` 原行输出。
- **期望**：`:119` 去「若」并写清已实现 Host git；`:85` 改为「共享注册表**仍未挂**插件 tool（DEF-34 / 见 IDE-DEF-35）；旧 IDE-only 符号**已删**」；`:82` 候选名改为 `scm_status`（已中性化）。
- **实际**：三处仍按 R6 前状态描述，与 `tools.js:72-97` 实现和本回执问题 A 冲突。
- **根因 + 证据行号**：`docs/DSH-IDE-给DSH补充能力.md:82,:85,:119`；`dsh-ide-plugin/agent/tools.js:72-97`；`agent/attach.mjs:31-40`。
- **簇**：R8 capability ledger / M4 doc
- **状态**：开放
- **影响面**：后续实现者按旧文档误判注册状态/命名；不影响运行期。
- **优先级**：低（P3；随问题 A 一并修）

### 问题 F：`isLive`/`snapshot` 死代码残留（观察项，非 bug）

- **ID 建议**：`W4-R6-DEADCODE`
- **类型**：清理观察项
- **最小复现**：`node docs/workbench/w4/_probe/w4-r6-deadcode.mjs` → `isLive=["agent/inbox.mjs"]`、`snapshot_inbox_occurrences=2`（定义+导出）。
- **期望**：零消费者符号不应保留或应有明确外部契约（探针/未来 host）。
- **实际**：`inbox.mjs:69,83,361` 中 `isLive` 仅内部 + 导出；`snapshot()` `:351,361` 无调用；`IDE_TOOL_NAMES` 只探针用（`tools.js:22`）。
- **根因 + 证据行号**：`dsh-ide-plugin/agent/inbox.mjs:69-71,83,351-361`；`agent/tools.js:21-22`。
- **簇**：R6 dead-code sweep
- **状态**：观察（建议保留 `isLive` 因 subscribePresence 可能复用；`snapshot` 可删。）
- **影响面**：轻微维护负担，0 运行期影响。
- **优先级**：低（P3）

## 需裁决

1. **问题 A 归属与修法**：采纳在 `index.js`/`attach.mjs` 补 4 行挂载（需 `api` 由谁提供：静态 import dsh-tools peer 还是沿用既有 host peer bootstrap）？若裁决「Host 平台自行挂」则本插件不改，但 R6 回执「可关代码项」需撤回并登记外部依赖。
2. **问题 C 上限数值**：context 总字符上限与单字段截断阈值（建议总 ≤4000 chars、路径 ≤240、openEditors ≤8、folders ≤4）是否符合产品口径？契约 §0.0 未给具体数字。
3. **问题 B 分组口径**：冲突是否新增 `Conflict` 组（UU/AA/DD 同类），`R ` 归 `Addition` 还是 `Renamed`？需与能力台账 §3.1 的 group label 词汇对齐。
4. **问题 D 文案**：是否在 `tools.js:86` 前加 `stat`/`access` 校验目录（多一次 fs syscall）还是仅包装 ENOENT 文案？
5. **文档 SSOT 权限**：问题 E 涉及 `docs/DSH-IDE-给DSH补充能力.md`（产品 SSOT），本巡检按约束未改；请裁决由谁同步。
6. **门禁 DSH_HOME 双轨**：继续接受「真实 profile 87/87」还是要修 `probe-import-timing` 在空 DSH_HOME 的 peer 解析（R2 已有同问题）？
