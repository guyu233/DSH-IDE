# R2 收束 · Wave-4（主智能体自压）

**时点：** 2026-12-11 13:3x（Asia/Shanghai）
**轮次定义：** R2 = 「按簇根治 `C-INBOX-BLOCK`」这一原子改动。
**闭环：** 改动（T1 门禁修复 → T2 删死代码 → T3 补背压/即时降级/timeout 闸）→ 改动验收（主智能体独立复跑 4 条命令）→ 全项目巡检（`W4-INSPECT-R2`：8 条 + 10 探针）→ 巡检裁决（G1–G2、H1–H4）→ 登记册更新 → **本轮结束**。

---

## 1 改动清单（可验收的原子改动）

| 文件 | 动作 | 行数 | 关键实现 |
|---|---|---|---|
| `agent/inbox.mjs` | 改 | +13 / −2 | `:25 DEFAULT_MAX_PENDING=256`；`:40-42` `maxPending` 解析；`:130-132` 超限立即 reject `inbox queue is full (n/256)`；`:138` 有限正 timeout 闸 `Number.isFinite(raw) && raw>0 ? Math.min(raw, 2_147_483_647) : askTimeoutMs`；`:361` 导出 `isLive` |
| `agent/tools.js` | 改 | +13 / −15 | `:47 SHARED_TOOLS` 成为运行期闸；`:76 unavailable()`；`:78-85 askShared`（`isLive()===false` 直接 `{available:false, reason:'no IDE editor peer is polling'}`，**不调用 ask**）；删除仅探针使用的 `isSharedIdeTool` |
| `agent/auto-context.mjs` | 改 | −75（本轮） | 删除 `appendToolNotice` / `formatDiagnosticsBlock` / `maybeSpillDiagnostics` / `safeFilePart` / `DIAG_SPILL_CHARS` 五个零调用符号 |
| `scripts/probe-spill.test.mjs` | **删** | −157 | 旧正向断言（断言已被移除的阻塞行为） |
| `scripts/probe-spill-removed.test.mjs` | **增** | +78 | 反向断言：钉死「spill 路径不存在 + accepted write 原样透传 next decision」 |
| `scripts/probe-inbox-backpressure.test.mjs` | **增** | +101 | 300 ask → peak 256 / ≥44 queue-full；dispose 归零；Shared `isLive()===false` <50 ms 且 `askCalls=0`；timeout 闸 5 类输入 |
| `scripts/probe-ide-tools-registration.test.mjs` | 改 | +15 / −3 | 同步删除 `isSharedIdeTool` 断言，保留 `SHARED_TOOLS` 断言 |
| `docs/workbench/w4/_probe/w4-def34-c6.mjs` | 改 | ±0 | 旧的 `pending<=1` 判定校正为 256 上限契约；保留 `error.message` |

## 2 改动验收（主智能体独立复跑，不看自述）

| 命令 | exit | 关键输出 |
|---|---|---|
| `node scripts/dsh-probe-plugin.mjs` | **0** | **`87 offline probes passed`** |
| `node dsh-ide-plugin/scripts/probe-inbox-backpressure.test.mjs` | 0 | `300 asks -> 256 pending / >=44 queue-full; live-aware shared downgrade <50ms; timeout gate` |
| `node dsh-ide-plugin/scripts/probe-spill-removed.test.mjs` | 0 | `no diagnostics spill/notice path; accepted write returns next-layer decision unchanged` |
| `node dsh-ide-plugin/scripts/probe-ide-tools-registration.test.mjs` | 0 | `7 tools, deferLoading, presence-safe shared fallback, reversible` |
| `git grep -n 'isSharedIdeTool' -- .` | 1 | 0 命中（全仓） |
| `git grep -n 'appendToolNotice\|formatDiagnosticsBlock\|maybeSpillDiagnostics\|safeFilePart\|DIAG_SPILL_CHARS' -- .` | 0（1 命中） | 唯一命中 = `docs/workbench/w3/receipts/_raw/W3-REV-static.md:54`（历史存档，非代码） |

## 3 全项目巡检裁决（W4-INSPECT-R2 · 8 条全过 / 违规 0）

| 条 | 判定 | 关键数字 |
|---|---|---|
| 1 背压 × presence | 通过 | 满队列 `isLive()=false`、第 3 个 ask 立即 `queue is full (2/2)`；`take()`×2 后 `live=true`、2 ask resolved |
| 2 背压 × dispose | 通过 | 20 asks / `maxPending=4` → peak 4；dispose 后 4 rejected(disposed) + 16 rejected(queue-full)；`unhandledRejection=0` |
| 3 timeout 闸 | 通过 | 10/10：`NaN/±Inf/-1/0/'10'/null/undefined` → 121.9–126.3 ms（注入 120）；`2**31` 与 `2**31-1` 不 clamp 到 1 ms |
| 4 noTakerTimer | 通过 | 5/5：无 poller + `NaN` → 121.871 ms 快失败（**不是** 30 s）；`timeout=1` → 16.089 ms；grace 与 timeout 取小者 |
| 5 Shared 即时降级 | 通过 | `ide_scm_status=0.036 ms`、`ide_terminal_tail=0.008 ms`、`askCalls=0`；无 `isLive` 回退 `ask+catch` |
| 6 死代码 | 通过 | 生产代码 0 命中；动态/字符串引用 0 |
| 7 DEF-34 不回归 | 通过 | C1=0.12 ms、C2 pre(3)=0.19 ms / write=0.33 ms（**全部 <5 ms**，T1 基线 0.16/0.17/0.44） |
| 8 区域指纹 | 通过 | `agent 4c0ae23a→ccd0800e`、`scripts 7e620ca6(92)→850c976f(94)`、`root-files 1d650008` **未变**（R2 未触碰顶层） |

**裁决要点**：H1 门禁只认单一读数（真实 `DSH_HOME` = 87/87；空 home 的 1/87 已由 WI-025 承载）；H2 死代码口径收紧为「非 `scripts/` 代码 0 命中 + 反向断言字面量豁免」；H3 文案平局 `不修`；H4 任务书邻区描述过时 → 文档缺陷（`不修` 代码）。

## 4 登记册状态（R2 后）

| 状态 | 数量 | 变化 |
|---|---:|---|
| 待解决 | **17** | −5（011/019/020/022/026 转已根治）+2（028、+006 计入） |
| 已根治 | **5** | +5 |
| 未决 | 2 | 不变（WI-008 人手、WI-016 真机 ctx.inject） |
| 不修 | **7** | +3（029/030/031）|
| **合计** | **31** | WI-001..WI-031 |

**根因簇**：`C-INBOX-BLOCK` 5/9 已关 → **部分根治**；`C-BASELINE` 仍待（阻塞于 commit 授权 + WI-021 并行写入者）；`C-DOC-DRIFT` 仍待（5 条，R4 处理）。

**关系图**：24 条边。

## 5 未决问题

| ID | 阻塞原因 | 下一步 |
|---|---|---|
| **WI-002** | 真机证据缺（IDE 开着时 Desktop 回合不阻塞） | 用户按 W4-DEF34 回执 §需裁决 4 的三步验收 |
| **WI-003** | session-scoped mount 属 HOST-EXTEND，需产品立项 | 立项后按 `tools.js` 现有 `SHARED_TOOLS` 闸扩展 |
| **WI-008** | 人手真机验收（质量纲领 §3.2） | 用户签字 |
| **WI-016** | 真机 `ctx.inject` 生命周期需重启 Host | 用户授权重启 |
| **WI-028** | 产品二选一：改 `耦合 §154` 文档，或立项 A 案（同回合诊断回贴） | 用户决策 |

## 6 下一动作

**R3 = 基线卫生 `C-BASELINE`**（成员 WI-001、006、007、012、013、014、015、021、025）。
其中 **只有 WI-025（`probe-import-timing` 自足化）与 WI-006（产物新鲜度）可在无授权下完成**；WI-001/007/012 需要用户 commit 授权才能根治，WI-021（并行写入者）只能靠「取证前记录 mtime + 取证后复核」缓解。

**仍禁止**：commit / push；重启 Desktop。

## 7 成本控制

- `dsh:probe-plugin`：R2 内主智能体跑 1 次 + 子智能体跑 1 次（数字一致 87/87），后续不重复。
- 巡检仅重扫变化区（`agent`/`scripts`/`root-files`）+ 邻区接口契约（1 个探针），未全量重扫 `catalog`/`launch`/`peer`/`shared`。
- 一次修复覆盖 5 个成员，未逐条孤立修。
