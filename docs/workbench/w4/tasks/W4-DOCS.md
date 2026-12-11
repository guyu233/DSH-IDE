# 任务书 W4-DOCS — R4：`C-DOC-DRIFT` 簇根治

## 簇成员（主智能体裁决，一次覆盖全簇）

| ID | 文档 | 症状 | 优先级 |
|---|---|---|---|
| **WI-004** | `docs/workbench/w3/M2-M6-PROGRESS.md:70` | 仍称 `ide.searchView` 读 `[data-dsh-search-view]`（已删选择器）；实现是 `searchViewModelService.searchModel` | P1 |
| **WI-005** | `docs/workbench/w3/W3-FINAL-JUDGMENT.md:82` | 账「peer 依赖 3 → 2」，实际 3；另 `:92`「删 autoLaunch 行」易误读为连 wire alias 一起删 | P2 |
| **WI-010** | `dsh-ide-plugin/README.md:3,5,13` | 称 `ide_*`「未注册 / None registered / impl pending」，同文件 `:296,318` 又说七项 `deferLoading` | **P1** |
| **WI-017** | `dsh-ide-plugin/README.md:296,318` | 仍写「IDE-only follow presence, Shared degrade to `{available:false}`」；现行实现是**不** presence-mount、session-scoped 属 HOST-EXTEND | **P1** |
| **WI-018** | `dsh-ide-plugin/README.md:261` | 4 个 live probe 写成根 `scripts/`，实际在 `dsh-ide-plugin/scripts/` | P2 |
| **WI-028** | `docs/DSH-IDE-编辑器耦合.md:154` | 声明「失败时工具结果 `[IDE] … skipped`」，但 R2 后 diagnostics 结果被丢弃、不回贴 | **P1**（产品二选一） |

## 任务（四件，按序）

### T1 — `README.md` 三处统一（WI-010 + WI-017 + WI-018）
以**当前实现**为准改写，不是以旧文案为准：
- `:3` / `:5`（中英）：把「not registered yet / 代码尚未注册」改成当前事实——**七项定义在 `agent/tools.js`，但共享注册表不 presence-mount（IDE-DEF-34 共存），挂载留给 HOST-EXTEND 的 session-scoped mount**。
- `:13` 表格「Model tools」行同步。
- `:296` / `:318`：把「IDE-only follow presence, Shared degrade」改成「**不在共享 tools 注册表挂载**；`ide_scm_status`/`ide_terminal_tail` 在无 live IDE 时由 `askShared` 即时返回 `{available:false, reason:'no IDE editor peer is polling'}`；IDE-only 五项待 session-scoped mount」。
- `:261`：把 4 个 probe 路径改成 `dsh-ide-plugin/scripts/...`。

**硬性**：改完后 `Select-String -Path dsh-ide-plugin/README.md -Pattern 'not registered yet|尚未注册|None registered|impl pending|Shared degrade|Shared 降级'` 必须 **0 命中**；且 `Select-String -Pattern 'session-scoped'` 必须 ≥2 命中（证明新语义已写入）。

### T2 — `M2-M6-PROGRESS.md` 加「已被取代」头（WI-004）
在该文件顶部（标题下）加一段：
```
> **⚠ 本文件是 2026-12-11 的历史进度账，部分内容已过期，不构成当前事实。**
> 已确认过期：`:70` 的 `ide.searchView` 读 `[data-dsh-search-view]` —— 该选择器已删除，实现改为 `searchViewModelService.searchModel`（`src/vs/workbench/contrib/dsh/browser/capabilities/dshCapabilityHandlers.ts:489`）。
> 当前事实以 `dsh-ide-plugin/README.md` / `LAYERS.md` / `docs/known-issues.md` 为准。
```
并且**就地**在 `:70` 行末追加 `（**已过期 → 见文件头**）`。

### T3 — `W3-FINAL-JUDGMENT.md` 两处更正（WI-005）
- `:82`「peer 依赖 3 → 2」→ 改为「peer 依赖 **3 项**（`dsh-subprocess` / `schemastery` / `dsh-tools`），Wave-3 未删除任何 peer」。
- `:92`「删 autoLaunch 行」→ 改为「删 **profile 配置字段** `autoLaunch`；协议 wire alias（`peer/session.mjs:185-190` 的 `autoLaunch`，从 `startup.launchIde` 派生）保留」。

### T4 — `编辑器耦合.md:154`（WI-028，**只改文档，不动代码**）
把行 154 改成**如实描述当前实现 + 标注产品未决**：
```
写后：Silent format（`ide.format`，fire-and-forget，不阻塞工具回合）；`ide.diagnostics` 的 `waitMarkersStable` 已请求但**结果当前不回贴到工具结果**（IDE-DEF-34 共存改造的副作用 → 登记册 `WI-028`，产品二选一：恢复同回合回贴（需 HOST-EXTEND session-scoped mount）或确认放弃）。
```

## 允许写入（白名单）
1. `dsh-ide-plugin/README.md`
2. `docs/workbench/w3/M2-M6-PROGRESS.md`
3. `docs/workbench/w3/W3-FINAL-JUDGMENT.md`
4. `docs/DSH-IDE-编辑器耦合.md`
5. `docs/workbench/w4/receipts/W4-DOCS.md`

## 严禁
- 改任何代码（`dsh-ide-plugin/**/*.mjs|*.js`、`dsh/**`、`src/**`）
- 改 `docs/known-issues.md`（主智能体独占）
- 改 `README.md` 以外的产品文档（`控制面契约` / `给DSH补充能力` / `缺陷根因清单` 等）
- 任何 git 写操作；启动 Desktop/IDE/CU

## 验收命令（必须全绿）
```
Select-String -Path dsh-ide-plugin/README.md -Pattern 'not registered yet|尚未注册|None registered|impl pending|Shared degrade|Shared 降级'   # 期望 0 命中
Select-String -Path dsh-ide-plugin/README.md -Pattern 'session-scoped' -AllMatches | Measure-Object   # 期望 ≥ 2
Select-String -Path dsh-ide-plugin/README.md -Pattern 'dsh-ide-plugin/scripts/probe-'                  # 期望 ≥ 4
Select-String -Path docs/workbench/w3/M2-M6-PROGRESS.md -Pattern '已过期'                                # 期望 ≥ 2
Select-String -Path docs/workbench/w3/W3-FINAL-JUDGMENT.md -Pattern '3 项|wire alias'                    # 期望 ≥ 2
node scripts/dsh-probe-plugin.mjs                                                                      # 期望 87/87 exit 0（文档改动不应影响门禁）
```
最后一条是**回归守卫**：证明改文档没把门禁弄红（有些探针会读 README 文本）。

## 回执格式
`docs/workbench/w4/receipts/W4-DOCS.md`：任务 ID / 每条验收命令原文+exit+关键输出 / 6 处改动的 before→after 摘要（≤3 行/处）/ 结论 / 建议关闭的 WI / 需裁决。

## 禁止项
- 不得只加「已过期」头而不改正文（WI-010/017 必须**正文改对**）
- 不得改 §「已否决 / 勿重开」段（那是裁决记录）
- 不得声称「文档已整洁」这类语义结论
