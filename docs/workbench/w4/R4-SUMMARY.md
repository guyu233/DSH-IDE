# R4 收束 · Wave-4（主智能体自压）

**时点：** 2026-12-11 14:4x
**轮次定义：** R4 = 「`C-DOC-DRIFT` 簇根治」这一原子改动。
**闭环：** 改动（T1 README 三处统一 → T2 历史账过期头 → T3 账目更正 → T4 耦合契约如实化）→ 改动验收（主智能体独立复跑 6 条）→ 巡检（本轮回执含回归守卫）→ 裁决 → 登记册更新 → **本轮结束**。

## 1 改动（6 处，全部只动文档）

| 位置 | before | after |
|---|---|---|
| `README.md:3`（英） | `ide_*` tools: catalog §2 approved · **not registered yet** | 七项定义在 `agent/tools.js`，**不挂共享注册表**（IDE-DEF-34），挂载留给 HOST-EXTEND session-scope |
| `README.md:5`（中） | §2 已批准七项 · **代码尚未注册** | 七项定义在 `agent/tools.js`，**不挂进共享 tools 注册表**，留给 HOST-EXTEND session-scoped mount |
| `README.md:13` | **None registered** · impl pending | Seven definitions · `deferLoading` · not mounted · session-scoped deferred |
| `README.md:296/318` | IDE-only follow presence · **Shared degrade** | 不入共享注册表；`askShared` 无 live IDE 即时 `{available:false, reason:'no IDE editor peer is polling'}`；五项待 session-scoped |
| `README.md:268` | `node scripts/probe-{bridge,apps,launch-focus,ide-cdp-blank}` | `node dsh-ide-plugin/scripts/probe-…`（4 处） |
| `M2-M6-PROGRESS.md:3-5 + :74` | `:70` 称读 `[data-dsh-search-view]` | 文件头「⚠ 已过期」+ 就地 `（**已过期 → 见文件头**）` |
| `W3-FINAL-JUDGMENT.md:82/92` | peer `3 → 2`；删 `autoLaunch` 行 | **3 项**、Wave-3 未删任何 peer；删 **profile 字段**，**wire alias 保留**（`peer/session.mjs:185-190`） |
| `编辑器耦合.md:154` | 「失败时工具结果 `[IDE] … skipped`（已落地）」 | fire-and-forget 如实描述 + 标注 `WI-028` 产品二选一 |

## 2 改动验收（主智能体独立复跑 6 条）

| # | 命令 | 结果 |
|---|---|---|
| 1 | `Select-String README -Pattern 'not registered yet\|尚未注册\|None registered\|impl pending\|Shared degrade\|Shared 降级'` | **0 命中** |
| 2 | `Select-String README -Pattern 'session-scoped' -AllMatches` | **4 命中**（≥2） |
| 3 | `Select-String README -Pattern 'dsh-ide-plugin/scripts/probe-' -AllMatches` | **4 命中** |
| 4 | `Select-String M2-M6-PROGRESS -Pattern '已过期'` | **2 命中** |
| 5 | `Select-String W3-FINAL-JUDGMENT -Pattern '3 项\|wire alias'` | **2 命中** |
| 6 | `node scripts/dsh-probe-plugin.mjs` | **exit 0 · `87 offline probes passed`** ← 改文档未弄红门禁 |

## 3 登记册状态（R4 后）

| 状态 | 数量 |
|---|---:|
| 待解决 | **11** |
| 已根治 | **12** |
| 未决 | 2 |
| 不修 | 8 |
| **合计** | **33** |

**根因簇**：
- `C-INBOX-BLOCK` — 5/9 关（余 WI-002 余人手、WI-003 HOST-EXTEND、WI-028 产品决策、WI-030 不修）
- `C-BASELINE` — 2/9 关（余 WI-001/007/012 阻塞 commit 授权、WI-021 只能缓解、WI-013/014/015 环境、WI-033 待清理）
- `C-DOC-DRIFT` — **5/8 关**（余 WI-028 产品决策 + WI-029/031 不修）→ **可判定部分已根治**

## 4 未决与阻塞（不变）

| ID | 阻塞 | 下一步 |
|---|---|---|
| WI-001 / WI-007 / WI-012 | 需用户 commit 授权 | 用户授权后 `git add -A -- dsh-ide-plugin docs` + commit + `git archive HEAD` 复验 |
| WI-002 | 真机证据缺 | 用户按 W4-DEF34 §需裁决 4 三步验收 |
| WI-003 | HOST-EXTEND 未立项 | 立项后按 `SHARED_TOOLS` 闸扩展 |
| WI-008 / WI-016 | 人手 / 需重启 Host | 用户执行 |
| WI-021 | 并行写入者 | 每轮取证前后 mtime 锚定（已实践） |
| WI-028 | 产品二选一 | 用户决策 |
| WI-033 | 清理 `%TEMP%` 两枚历史目录 | 收尾轮或用户 |

## 5 四轮累计战果

| 指标 | R1 起点 | R4 结束 | 变化 |
|---|---:|---:|---|
| 门禁 | `1/86 forced`（红） | **`87/87` exit 0** | 绿 |
| 空 `DSH_HOME` 门禁 | 1/87 失败 | **87/87** | 双轨消除 |
| 已根治 WI | 0 | **12** | +12 |
| 待解决 WI | 22（R1 末） | **11** | −11 |
| 不修（附实测论证） | 0 | **8** | 全部有反证或影响评估 |
| 死代码 | 5 符号（75 行）+ `isSharedIdeTool` | **0** | −6 |
| 探针数 | 86 | **87**（删 1 增 2） | +1 |
| packed | 106 701 B | **106 258 B**（−443 B） | −0.41% |
| 文件数 | 60 | 60 | 0 |
| 冷导入 | 不可测 | **23.1–30.7 ms** | 首次可测（自足） |
| 登记册条目 | 0 | **33** | +33 |
| 关系边 | 0 | **27** | +27 |
| 根因簇 | 0 | **3**（部分根治 2 / 全根治候选 1） | +3 |

## 6 下一步

R5 候选（按收益排序）：
1. **WI-001/007/012 提交基线**（**唯一解锁** `git archive` 可重建的路径，需用户一句话授权）
2. **WI-033 清理**（`%TEMP%` 两枚目录，破坏性写，需用户同意或收尾轮执行）
3. **WI-028 产品决策**（用户二选一）
4. 插件侧继续：`C5` 单文件 client 75 KB 的体积剖析（体积账，尚无任务书）

**仍禁止**：commit / push（未授权）；重启 Desktop。
