# W4-INSPECT-A 回执 — 全项目巡检 A 段（错误路径 + 边界值）

- 任务 ID：W4-INSPECT-A
- 执行时间：2026-12-11（Asia/Shanghai）
- 环境：Windows / pwsh 7.7.1 / Node v24.22.3 / ESM；未启动 Desktop / IDE / Computer Use。
- 并行写入者背景：按任务提示，`agent/auto-context.mjs`、`agent/attach.mjs` 已被并行改过；本回执只读当前工作树并按当前状态实测。
- DSH_HOME 隔离：每个命令均显式 `$env:DSH_HOME = Join-Path $env:TEMP 'w4-ia-home-6c4f1e29-9b7d-4b8b-b8a4-8d76a4c93f10'`；所有探针只写 `$DSH_HOME` 与文档/探针允许路径。
- 产出物：`docs/workbench/w4/_probe/w4-ia-{inbox,http,editor-ai,write-fail,editor-routes,auto-context,config,downstream,timeout-overflow,error-paths}.mjs`，以及本回执。
- 修改范围：仅上述允许路径；未改 `dsh-ide-plugin/**`、`dsh/**`、`src/**`；无 git 写操作。

## 基线门禁

命令：`node scripts/dsh-probe-plugin.mjs`

实测（本次执行两次，结论一致）：

- 第一次：`2/86 offline probes failed`；失败为 `probe-import-timing.test.mjs`（cold profile 的 schemastery 解析失败）与 `probe-spill.test.mjs`。
- 第二次（最终复跑）：`1/86 offline probes failed`，`GATE_EXIT=1`；唯一失败：
  - `AssertionError [ERR_ASSERTION]: (a) large diagnostics must call spillStore.saveText exactly once`（`probe-spill.test.mjs`）
  - `probe-spill.test.mjs failed with exit 1`
- 与巡检项关系：`probe-spill` 断言一个已移除的阻塞/溢出行为，本轮未触碰 spill/诊断路径，且以下 61 例均不覆盖 spillStore；**仍红但与本回执 61 例无关**。`probe-import-timing` 的冷 profile 解析问题在第二次复跑中消失，本回执不把它列为稳定失败。

## 实测汇总

共 **61** 例；其中 **59 例符合契约**，**2 例违反契约**（均为 `inbox.ask` 非有限 timeout：`NaN` / `Infinity`）。下表每行均来自探针 JSON 输出；`ms` 为 `performance.now()` 实测值，四舍五入到小数 3 位。

| # | 用例 | 命令 | 期望 | 实测（含 ms / 断言文本） | 判定 |
|---|---|---|---|---|---|
| 1 | IA-01 `ask timeoutMs=0` + poller | `node docs/workbench/w4/_probe/w4-ia-inbox.mjs` | `setTimeout` 立即超时，拒绝含 `within 0ms` | `rejected:IDE did not answer ide.case within 0ms...`; 14.46 ms | 符合契约 |
| 2 | IA-02 `ask timeoutMs=-1` | 同上 | 记录负数 timer 行为 | `rejected:...within -1ms...`; Node 警告 `TimeoutNegativeWarning`; 14.671 ms | 符合契约（记录事实） |
| 3 | IA-03 `ask timeoutMs=NaN` | 同上 | 非有限 timeout 不应可预测地 1ms 拒绝 | `Error: IDE did not answer ide.case within NaNms...`; `TimeoutNaNWarning: NaN is not a number. Timeout duration was set to 1.`; 0.405 ms | **违反契约** |
| 4 | IA-04 `ask timeoutMs=Infinity` | 同上 | 非有限 timeout 不应可预测地 1ms 拒绝 | `Error: IDE did not answer ide.case within Infinityms...`; `TimeoutOverflowWarning: Infinity does not fit into a 32-bit signed integer. Timeout duration was set to 1.`; 15.038 ms | **违反契约** |
| 5 | IA-05 `ask timeoutMs="10"` | 同上 | 非 number 回退默认 `askTimeoutMs` | `rejected:...within 1ms...`（默认注入 1）; 15.413 ms | 符合契约 |
| 6 | IA-06 `ask signal` 已 aborted | 同上 | 立即 cancelled 且无 pending | `rejected:IDE capability ide.case was cancelled; snapshot.pending=0`; 0.774 ms | 符合契约 |
| 7-9 | IA-07 `ask capability` = `''` / `123` / `null` | 同上 | `capability name is required` | 三例均 `rejected:capability name is required`; 0.075 / 0.028 / 0.039 ms | 符合契约 |
| 10 | IA-10 `complete({id:'不存在'})` | 同上 | `{ok:false,error:'unknown or expired job id'}` | `{"ok":false,"error":"unknown or expired job id"}`; 0.886 ms | 符合契约 |
| 11 | IA-11 `complete({ok:false})` 无 `error` | 同上 | waiter 默认错误含 job id | `complete={"ok":true}; ask=rejected:IDE capability failed for <uuid>`; 0.336 ms | 符合契约 |
| 12-14 | IA-12 `notify` = `{kind:''}` / `null` / 数组 | 同上 | `kind is required` 且不触发 listener | 三例均 `{"ok":false,"error":"kind is required"}; listenerCalls=0`; 0.122 / 0.013 / 0.011 ms | 符合契约 |
| 15 | IA-15 `take(0)` | 同上 | 立即 null，无 poller | `value=null; pollers=0; observedMs=13.072`; 13.115 ms | 符合契约 |
| 16 | IA-16 `take(-1)` | 同上 | 不残留 poller | `value=null; pollers=0`; Node `TimeoutNegativeWarning`; 15.028 ms | 符合契约（记录事实） |
| 17 | IA-17 `take(Number.MAX_SAFE_INTEGER)` | 同上 | dispose 后 poller 清零 | `before.pollers=1; afterDispose.value=null; after.pollers=0`; `TimeoutOverflowWarning`; 0.186 ms | 符合契约 |
| 18 | IA-18 json-body 4 MiB 边界内 | `node docs/workbench/w4/_probe/w4-ia-http.mjs` | 4194304 bytes 原样返回 | `chars=4194304; bytes=4194304; maxBytes=4194304`; 8.907 ms | 符合契约 |
| 19 | IA-19 json-body 4 MiB+1 | 同上 | `undefined` + 413 | `status=413; body={"code":"payload-too-large","message":"request body is too large"}`; 2.815 ms | 符合契约 |
| 20 | IA-20 content-type 变体 | 同上 | 大小写/参数接受；text/plain 415 | `mixed="{}"; wrong.status=415; wrong.body={"code":"unsupported-media-type",...}`; 0.526 ms | 符合契约 |
| 21 | IA-21 `readBoundedBody` 默认 64 KiB | 同上 | 65536 原样；65537 null | `okChars=65536; over=null`; 0.304 ms | 符合契约 |
| 22 | IA-22 session `/hello` POST | 同上 | 405 | `status=405; body={"ok":false,"error":"GET or HEAD only"}`; 1.525 ms | 符合契约 |
| 23 | IA-23 session `/hello` 未授权 | 同上 | 401 | `status=401; body={"ok":false,"error":"unauthorized"}`; 0.466 ms | 符合契约 |
| 24 | IA-24 session `/ide/result` 非法 JSON | 同上 | 400 invalid JSON | `status=400; body={"ok":false,"error":"invalid JSON"}`; 0.646 ms | 符合契约 |
| 25 | IA-25 session `/ide/result` 超限 | 同上 | 413 | `status=413; body={"code":"payload-too-large",...}`; 3.389 ms | 符合契约 |
| 26 | IA-26 editor-ai provider `''` | `node docs/workbench/w4/_probe/w4-ia-editor-ai.mjs` | null | `null`; 0.110 ms | 符合契约 |
| 27 | IA-27 editor-ai model `''` | 同上 | null | `null`; 0.013 ms | 符合契约 |
| 28 | IA-28 provider/model 200 字符 | 同上 | 长度 200 保留 | `provider=200; model=200`; 0.049 ms | 符合契约 |
| 29 | IA-29 provider/model 201 字符 | 同上 | null | `provider201=null; model201=null`; 0.018 ms | 符合契约 |
| 30 | IA-30 Unicode/emoji/组合字符 | 同上 | trim 后保留 | `{"provider":"供应商😀","model":"modèle\u0301"}`; 0.434 ms | 符合契约 |
| 31 | IA-31 `reasoningEffort` 201 字符 | 同上 | 丢弃该字段 | `{"provider":"p","model":"m"}`; 0.027 ms | 符合契约 |
| 32 | IA-32 normalize 数组 | 同上 | null | `null`; 0.010 ms | 符合契约 |
| 33 | IA-33 `__proto__` 原型污染 | 同上 | 不污染且槽位合法 | `Object.prototype.x=undefined; slot={"provider":"p","model":"m"}`; 0.031 ms | 符合契约 |
| 34 | IA-34 `writeEditorAiState({tab:123})` | 同上 | bad-request 且不写盘 | `{"ok":false,"code":"bad-request",...}; fileBefore=false; fileAfter=false`; 1.064 ms | 符合契约 |
| 35 | IA-35 monkeypatch 方法学 | `node docs/workbench/w4/_probe/w4-ia-editor-ai.mjs` | patch 生效 | `patched=true`; 0.073 ms | 符合契约 |
| 36 | IA-35 写盘失败（真实等价 mock） | `node docs/workbench/w4/_probe/w4-ia-write-fail.mjs` | `{ok:false,code:'write-failed',...}` | `{"ok":false,"code":"write-failed","error":"EEXIST: file already exists, mkdir '...\\readonly'"}`; 3.976 ms | 符合契约 |
| 37 | IA-36 非法 JSON state | `node docs/workbench/w4/_probe/w4-ia-editor-ai.mjs` | null/null | `{"tab":null,"inlineEdit":null}`; 3.081 ms | 符合契约 |
| 38 | IA-37 `pathFromToolArgs('{')` | `node docs/workbench/w4/_probe/w4-ia-auto-context.mjs` | 吞异常，decision accept，format 0 | `decision=accept; formatCalls=0`; 2.335 ms | 符合契约 |
| 39 | IA-38 `pathFromToolArgs('123')` | 同上 | 跳过 format | `formatCalls=0`; 0.472 ms | 符合契约 |
| 40 | IA-39 `{path:''}` | 同上 | 跳过 format | `formatCalls=0`; 0.402 ms | 符合契约 |
| 41 | IA-40 `{path:'   '}` | 同上 | 跳过 format | `formatCalls=0`; 0.388 ms | 符合契约 |
| 42 | IA-41 `{path:123}` | 同上 | 跳过 format | `formatCalls=0`; 0.400 ms | 符合契约 |
| 43 | IA-42 `{file_path:'a'}` | 同上 | 别名识别（ideLive 时 ask 带 `path=a`） | `format={"path":"a"}; diagnostics={"path":"a","waitStable":true}`; 1.114 ms | 符合契约 |
| 44 | IA-43 `{filePath:'b'}` | 同上 | 别名识别 | `format={"path":"b"}; diagnostics={"path":"b","waitStable":true}`; 0.431 ms | 符合契约 |
| 45 | IA-44 `appDir=''` | `node docs/workbench/w4/_probe/w4-ia-config.mjs` | z.string 接受 | `{"outcome":"accepted","appDir":"","same":true}`; 0.675 ms | 符合契约 |
| 46 | IA-45 `appDir` 10k | 同上 | 无长度上限 | `accepted; length=10000`; 0.049 ms | 符合契约 |
| 47 | IA-46 `appDir=123` | 同上 | 拒绝 | `{"outcome":"rejected","message":"$.appDir expected string but got 123"}`; 0.115 ms | 符合契约 |
| 48 | IA-47 Unicode/emoji | 同上 | 原样接受 | `{"outcome":"accepted","appDir":"D:/应用😀/café\u0301","same":true}`; 0.046 ms | 符合契约 |
| 49 | IA-48 含 NUL | 同上 | z.string 接受 NUL（记录事实） | `accepted; hasNul=true; length=11`; 0.042 ms | 符合契约（边界事实） |
| 50 | IA-49 路径穿越 | 同上 | 不解释路径语义 | `{"outcome":"accepted","appDir":"D:/safe/../../outside","same":true}`; 0.025 ms | 符合契约（边界事实） |
| 51 | IA-50 空 appDir 下游 | `node docs/workbench/w4/_probe/w4-ia-downstream.mjs` | resolveAppDir 回退 checkout | `configuredEmpty=>D:\DSH-IDE`; 0.041 ms | 符合契约 |
| 52 | IA-51 10k appDir 下游 | 同上 | 安全回退 | `resolved=D:\DSH-IDE`; 1.421 ms | 符合契约 |
| 53 | IA-52 NUL appDir 下游 | 同上 | 不抛 ERR_INVALID_ARG_VALUE | `outcome=D:\DSH-IDE`; 0.239 ms | 符合契约 |
| 54 | IA-53 ask disposed | 同上 | reject disposed | `rejected:dsh-ide inbox is disposed`; 0.424 ms | 符合契约 |
| 55 | IA-54 editor-ai 403 | `node docs/workbench/w4/_probe/w4-ia-editor-routes.mjs` | 403 forbidden | `status=403; body={"code":"forbidden",...}`; 2.160 ms | 符合契约 |
| 56 | IA-55 editor-ai 405 | 同上 | 405 GET/POST only | `status=405; body={"ok":false,"error":"GET or POST only"}`; 0.080 ms | 符合契约 |
| 57 | IA-56 editor-ai 400 | 同上 | 非法 JSON 400 | `status=400; body={"code":"bad-request",...}`; 1.183 ms | 符合契约 |
| 58 | IA-57 editor-ai `tab:''` | 同上 | 400 bad-request | `status=400; body={"code":"bad-request",...}`; 0.955 ms | 符合契约 |
| 59 | IA-58 ask int32 溢出 timeout | `node docs/workbench/w4/_probe/w4-ia-timeout-overflow.mjs` | 不应 silent clamp 到 1ms | 错误文本仍为 `2147483648ms`，但 stderr `TimeoutOverflowWarning: 2147483648 does not fit into a 32-bit signed integer. Timeout duration was set to 1.`; 11.759 ms | 符合契约（但见需裁决 2） |
| 60 | IA-59 abort 后 complete | `node docs/workbench/w4/_probe/w4-ia-error-paths.mjs` | cancelled + unknown/expired | `ask=rejected:...cancelled; complete={"ok":false,"error":"unknown or expired job id"}; snapshot.pending=0`; 1.477 ms | 符合契约 |
| 61 | IA-60 notify listener 抛错隔离 | 同上 | ok:true，其他 listener 仍调用 | `notify={"ok":true}; secondListenerCalled=true`; 0.104 ms | 符合契约 |

> 注：IA-35 有两行：一行是 monkeypatch 方法学自检，一行是等价真实写盘失败；计为 2 例。IA-07/IA-12 各有 3 个子例，已分别计入上表行号。

## 发现与复现

### 违反 1 / 2：`inbox.ask` 接受非有限 `timeoutMs`（`NaN` / `Infinity`）

最小复现（均需先设独立 DSH_HOME）：

```powershell
$env:DSH_HOME = Join-Path $env:TEMP 'w4-ia-home-6c4f1e29-9b7d-4b8b-b8a4-8d76a4c93f10'
node docs/workbench/w4/_probe/w4-ia-inbox.mjs
```

- 代码点：`dsh-ide-plugin/agent/inbox.mjs:127,131,139` 仅做 `typeof exec.timeoutMs === 'number'`，随后直接 `setTimeout(..., timeoutMs)`。
- 实测：`NaN` → Node `TimeoutNaNWarning` + 1ms timer；`Infinity` → `TimeoutOverflowWarning` + 1ms timer；错误文案却声称 `within NaNms` / `within Infinityms`。
- 影响：调用方以为传了“无限等待”或“未知值”，实际 1ms 快失败且错误文本误导；可作为未来 session-scoped `ide_*` 的隐藏契约漏洞。
- 关联：`WI-022` 同属 inbox 边界簇（`C-INBOX-BLOCK`），但不是同一机制（无背压 vs 非有限 timeout）。

## 拟登记问题（全字段，待主智能体合并）

| 字段 | 值 |
|---|---|
| id | WI-023（建议） |
| 标题 | `inbox.ask` 未拒绝非有限 `timeoutMs`，Node 静默 clamp 到 1ms 且错误文案失真 |
| 类型 | 隐藏缺陷 / 边界值 / 错误路径 |
| 最小复现 | `node docs/workbench/w4/_probe/w4-ia-inbox.mjs`（IA-03/IA-04） |
| 期望 | `ask({timeoutMs})` 对 `NaN` / `Infinity` / 超 int32 显式拒绝，或按文档使用安全上限并如实告知上限；不应 silent clamp 到 1ms，也不应生成 `within NaNms` 的错误 |
| 实测 | `NaN` → `TimeoutNaNWarning: NaN is not a number. Timeout duration was set to 1.` + `within NaNms`（0.405 ms）；`Infinity` → `TimeoutOverflowWarning: Infinity does not fit into a 32-bit signed integer. Timeout duration was set to 1.` + `within Infinityms`（15.038 ms） |
| 证据 | `docs/workbench/w4/_probe/w4-ia-inbox.mjs`；`dsh-ide-plugin/agent/inbox.mjs:127,131,139` |
| 标准/契约 | `W4-INSPECT-A.md` §1「错误路径 + 边界值：构造 NaN/Infinity 并实测」；`docs/DSH-IDE-控制面契约.md` §0.0 的「控制面失败收敛至可预期错误态」 |
| 根因簇 | `C-INBOX-BLOCK`（inbox 边界缺失；与 WI-002/003/022 同簇，不同面） |
| 关联 | WI-022（无背压） |
| 影响面 | L4 inbox / 未来 session-scoped `ide_*`；当前 shared-agent 已不 await inbox（DEF-34 代码已落），故不是当前 Desktop 阻塞复现 |
| 优先级建议 | P2（边界错误；当前路径未直接暴露给用户，但错误文本误导且难查） |
| 状态建议 | 待解决 |

## 需裁决问题

1. **是否把 `timeoutMs=NaN/Infinity/2**31` 统一视为契约违反？** 任务书明确要求测这些值，但当前源码/文档没有显式写“必须拒绝非有限 timeout”；本回执按“可预期错误态”判违反。若主智能体认为只需记录事实，可降为边界事实，不登记 WI。
2. **`probe-spill` 门禁红**：按要求保留原样，未修；请裁决是否单列已知问题（背景称该探针断言已移除行为，本轮不修）。
3. **`config.appDir` 只校验 string**：空串/10k/NUL/路径穿越均通过 schema，但下游 `resolveAppDir` 实测安全回退到 checkout（未产生空路径启动）。是否仍需在 schema 层加长度/路径合法性？本回执按当前契约判符合，仅列为边界事实。
4. **`writeEditorAiState` 的 ESM monkeypatch 方法学**：直接覆盖 `node:fs` 默认导出的 `writeFileSync` 不影响已绑定命名导入，因此改用“DSH_HOME 指向文件”制造真实 `mkdirSync`/写盘失败；实测仍得到 `{ok:false,code:'write-failed'}`，契约满足。若后续要钉“writeFileSync 抛错”分支本身，需要可注入的 fs 参数或 loader hook（本轮禁止改源码，未做）。
