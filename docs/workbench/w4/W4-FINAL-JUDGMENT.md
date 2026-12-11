# Wave-4 判决书（主智能体 · 两页）

**范围：** 全项目；锚点 `dsh-ide-plugin/`（Cordis `apply(ctx, config)` 插件）+ `cordis.patch.yml` + `package.json` `dsh` 契约 + IDE↔Host 边界。
**基线：** `HEAD=92b3a991` + 工作树未提交（`git status` 863→870 项）；插件版本 `1.0.0-dev.2`。
**轮次：** R1（基线+首扫）→ R2（`C-INBOX-BLOCK`）→ R3（`C-BASELINE` 可离线部分）→ R4（`C-DOC-DRIFT`）。每轮均已走完「改动→验收→全项目巡检→裁决→登记册更新」。

---

## 1 验证清单结论

| 结果 | 项 |
|---|---|
| **通过** | V4-01（`87/87` exit 0）· V4-02（quality 绿）· V4-03（106 258 B / 60 files）· V4-04（三处字节一致）· V4-05（tsc exit 0）· V4-06（10/10 指纹）· V4-07…13（契约 8 条：通过 3 / 偏差 5，全部登记）· V4-14…19（可逆性 6 项实测）· V4-20…25（DEF-34 6 用例，T0 全违反 → T1/R2 全符合） |
| **有条件通过** | V4-06 的 `files[]` 区域指纹（差异归因为 W4-T0 以来历史工作树漂移，非本轮引入）；R3 巡检第 1 条（fixture 无新增残留，但 `%TEMP%` 有 2 枚历史遗留 → WI-033） |
| **失败（已登记）** | R1 时点门禁 `1/86`（并行写入者改源码 + `probe-spill` 断言旧行为）→ 已由 R2 根治为 `87/87` |

## 2 问题登记册摘要（`docs/known-issues.md`）

| 状态 | 数量 | 说明 |
|---|---:|---|
| 待解决 | **10** | WI-001/002/003/007/012/013/014/015/021/028 |
| 已根治 | **13** | WI-004/005/006/010/011/017/018/019/020/022/025/026/033 |
| 未决 | 2 | WI-008（人手真机）· WI-016（需重启 Host） |
| 不修 | 8 | WI-009/023/024/027/029/030/031/032（各附实测反证或影响评估） |
| **合计** | **33** | WI-001..WI-033 |

**按类型分布**（前 5）：隐藏-死代码粘连 5 · 文档偏差 5 · 隐藏-契约漂移 3 · 隐藏-时序并发 3 · 隐藏-边界 2（另 配置缺陷 1 / 状态残留 1 / 探针可移植性 1）。

**待解决清单（按优先级）**
- **P0**：WI-001（工作树≠基线）· WI-002（DEF-34 余人手）· WI-012（从工作树 symlink 加载 + profile 手写 `appDir`）· WI-021（并行写入者污染取证）
- **P1**：WI-003（session-scoped mount 待 HOST-EXTEND；按需 `ide_diagnostics`）· ~~WI-028~~（**已定案**：对齐 VS Code/Cursor，禁同回合回贴 · 耦合 §4.3）
- **P2**：WI-007（20 项删除未提交）· WI-013（PowerShell exit 不可信）· WI-025 已关
- **P3**：WI-006 已关 · WI-014（timer 观测方法学）· WI-015（探针临时目录）· WI-033 **已关（R5 清理）**

**根因簇（3 个）**

| 簇 | 根因 | 成员/状态 |
|---|---|---|
| **C-INBOX-BLOCK** | Host Agent ↔ IDE inbox 缺「会话面身份」与「背压/时限」边界 | 5/9 关（011/019/020/022/026）；仍开 002/003/028/030 |
| **C-BASELINE** | 缺可重建基线与构建卫生 | 2/9 关（006/025）；仍开 001/007/012/013/014/015/021/033 |
| **C-DOC-DRIFT** | 文档手工记账、代码改动后未回写 | 5/8 关（004/005/010/017/018）；仍开 028/029/031 |

**关系图统计**：**27 条边**（因果触发 9 / 共享根因 5 / 同源 10 / 相互依赖 3）。登记表 33 行、**表格列完整性校验 0 处错位**。

## 3 偏差 – 根因 – 根治

| 偏差 | 根因 | 根治 | 来源 | 验收证据 | 关闭 | 簇 |
|---|---|---|---|---|---|---|
| DEV-W4-11 门禁红 `1/86` | `RC-DEAD`（DEF-34 修复遗留死代码）| 删 4 函数 + 1 常量（−75 行）；`probe-spill` → `probe-spill-removed` | 工作台 | `87/87` exit 0 | **是** | C-INBOX |
| DEV-W4-12 四函数零调用 | `RC-DEAD` | 同上 | 主智能体 | `git grep` 生产 0 命中 | **是** | C-INBOX |
| DEV-W4-13 `SHARED_TOOLS` 死常量 | `RC-DEAD` | 变 `askShared` 运行期闸；删 `isSharedIdeTool` | 契约核对 | 全仓 0 命中 | **是** | C-INBOX |
| DEV-W4-14 非有限 timeout clamp 1 ms | `RC-CONTRACT` | `Number.isFinite(raw) && raw>0 ? min(raw,2^31) : default` | 巡检 A | 10/10 落 120 ms | **是** | C-INBOX |
| DEV-W4-15 队列无背压 | `RC-CONTRACT` | `DEFAULT_MAX_PENDING=256` + 超限立即 reject | DEF-34 探测 | 300 ask → peak 256 / ≥44 拒 | **是** | C-INBOX |
| DEV-W4-17 探针依赖真实 profile | `RC-ENV` | 探针自建 fixture + `DSH_PROFILE_DIR` | 巡检 B | 空 home `87/87` | **是** | C-BASELINE |
| DEV-W4-06 产物过期（原误判「入树」）| `RC-ENV` | 重建 106 258 B / 60 files | 主智能体 | 三处字节一致 | **是** | C-BASELINE |
| DEV-W4-09/10/17 README 三口径 + probe 路径 | `RC-DOC` | 三处统一 + 4 路径更正 | 契约核对 | banned 0 命中 / `session-scoped` 4 / probe 路径 4 | **是** | C-DOC |
| DEV-W4-04/05 历史账过期 | `RC-DOC` | 加过期头 + 就地标注；peer=3；wire alias 保留 | 契约核对 | `已过期` 2 / `3 项\|wire alias` 2 | **是** | C-DOC |
| DEV-W4-02 DEF-34 阻塞 | `RC-CONTRACT` | fire-and-forget + 不共享挂载（**并行写入者已落**）| DEF-34 探测 | T0 20 015 ms → T1 0.16 ms | **代码是 · 余人手** | C-INBOX |

## 4 外部参考采纳/否决

**本轮未派发外部调研**。理由（Intake J4）：契约 §0.0 已明确规定「additive 插件不得阻塞宿主回合」与「共享一个 Host Agent 时三方同时可用」，缺的是**实现**而非**模式选择**。按纪律「能靠文档解决的必须靠文档」，未消耗外部调研配额。

## 5 补丁处置表

| 层 | 条目 | 处置 | 证据 |
|---|---|---|---|
| 配置 | CFG-1 插件内 `insert dsh-ide` | **保留** | `probe-config-schema` |
| 配置 | **CFG-2 / C12 profile 手写 `appDir`** | **待撕**（需先在 `launch/app-dir.mjs` 补发现能力） | 无探针 → **禁撕**（WI-012） |
| 配置 | **C13 profile symlink → 工作树** | **保留（开发期）** | `probe-installed-plugin-freshness`（WI-012） |
| 代码 | C1/C1b/C2/C4 | 已撕（Wave-3） | 见 W3 判决 §4 |
| 代码 | C3 `--disable-extension` ×5 · C5 单文件 client · C6 跨卷 · C7 2s 轮询 · C8 host-package 回退 · NP-1..4 | 保留 | 各自探针 |
| 代码 | **C9 阻塞式 pre/post-execute** | **已撕（R2，fire-and-forget）** | `probe-desktop-ide-coexistence` |
| 代码 | **C10 单一 presence 布尔控制 7 项挂载** | **已撕（R2，deferred + HOST-EXTEND）** | 同上 |
| 代码 | **C11 `SHARED_TOOLS` 死常量 / `isSharedIdeTool`** | **已撕（R2）** | 全仓 grep 0 |
| 代码 | **C14 四个 spill 函数 + 常量** | **已撕（R2，−75 行）** | `probe-spill-removed` |
| **合计** | **19 项 → 22 项（+C12/C13/C14）** | 保留 12 / 已撕 8 / 待撕 1（C12） | — |

## 6 可逆性账本

| 项 | R1 实测 | R4 终态 |
|---|---|---|
| 无主 timer | dispose 后 `pending/waiters/pollers` 全 0，子进程 **53 ms** 自然退出 | 不变；新增 `maxPending` 不引入 timer |
| load→dispose ×2 | routes/policies/contexts/signals/tools/timers **全 0**；endpoint/credential 已清除 | 不变 |
| presence/notify 订阅 | disposer 各调用 1 次；dispose 后旧 listener 不触发 | 不变 |
| 双实例串扰 | A 的 job 不被 B 取走 | 不变 |
| 快速连续 dispose | 无 unhandledRejection | 不变 + 满队列 dispose 亦归零 |
| 模块级可变状态 | 仅 2 项不可变常量（`MUTATING_TOOLS`、`OWNER_PRINCIPAL`） | 不变 |
| 全局副作用 | `process.env` 差集空；process 监听 0→1→0；`scrub-env` 不改 `process.env` | 不变 |

## 7 死代码与体积账本

| 项 | R1 起点 | R4 终态 | 变化 |
|---|---:|---:|---|
| 死符号 | 5（4 函数 + 1 常量）+ `isSharedIdeTool` | **0** | −6 |
| `auto-context.mjs` | 12 300 B | 9 534 B | **−2 766 B** |
| packed | 106 701 B | **106 258 B** | **−443 B（−0.41%）** |
| files | 60 | 60 | 0 |
| 探针 | 86 | **87**（删 1 增 2） | +1 |
| 冷导入 | 不可测 | **23.1–30.7 ms**（中位 ~26 ms） | 首次可测 |
| `apply` | 未测 | **9.94 ms** / heap +673 968 B | 基线建立 |
| 热路径 | 未测 | `take` **1.82 µs/op**；`ask+take+complete` **8.91 µs/op** | 基线建立 |

## 8 文档更新记录

| 文件 | 修正 |
|---|---|
| `docs/known-issues.md`（**新建**） | 33 条登记 + 3 根因簇 + 27 关系边 + 状态分布 + 变更日志 |
| `docs/README.md` | 权威表加第 11 行（登记册）；加「问题状态唯一权威」段 |
| `docs/workbench/README.md` | 重写为 Wave-4 六表 + 轮次摘要表 |
| `dsh-ide-plugin/README.md` | `:3`/`:5`/`:13` 七项定义 vs 不挂载；`:296`/`:318` Shared 语义；`:268` probe 路径 |
| `docs/workbench/w3/M2-M6-PROGRESS.md` | 文件头「⚠ 已过期」+ `:74` 就地标注 |
| `docs/workbench/w3/W3-FINAL-JUDGMENT.md` | `:82` peer **3 项**；`:92` 删 profile 字段 / wire alias 保留 |
| `docs/DSH-IDE-编辑器耦合.md` | `:154` fire-and-forget 如实描述 + 标注 `WI-028` 未决 |
| `docs/workbench/w4/**` | 新建：INTAKE、六表、6 份轮次摘要、6 份任务书、11 份回执、17 个探针 |

## 9 架构决策记录

| 决策 | 理由 | 引用 |
|---|---|---|
| **不 presence-mount `ide_*` 到共享注册表；延期给 HOST-EXTEND session-scoped** | Desktop 与 IDE 共用一个 Host Agent；共享挂载会把 IDE-only schema 塞进 Desktop 请求面 → 上游 0 字节 | W4-DEF34 T0 实测 + 契约 §0.0 |
| **auto-context pre/post-execute 改 fire-and-forget** | 任何会话的任一 tool 调用都不得 await IDE inbox（最坏 115 s） | T0 20 015 ms / 22 031 ms 实测 |
| **删同回合 diagnostics 回贴（B 案），不立项 A 案** | A 案是产品功能新增（下一回合注入），需独立决策；B 案把「零调用 + 门禁红」一次清零 | W4-DOCS 裁决 G1 + WI-028 |
| **inbox 背压 256 + 非有限 timeout 闸** | 200 并发实测 heap +0.84 MiB 无上限；`typeof NaN === 'number'` 放行导致 1 ms 静默失败 | W4-DEF34 C6 + W4-INSPECT-A IA-03/04 |
| **`SHARED_TOOLS` 转为运行期闸而非删除** | 它就是「Shared 无 IDE 即时降级」的判定依据，语义与台账一致 | 契约 §2 |
| **探针自建 fixture 而非依赖真实 profile** | 门禁读数必须单一；双轨会让「全绿」永远可被解释 | R2 裁决 H1 + R3 裁决 I2 |
| **不采纳 `instanceof` 判据担忧 / 不改 `appDir` schema** | 实测 `Schema.from` 走 `Symbol.for` duck-typing；`resolveAppDir` 对坏输入安全回退 | WI-023 / WI-027 实测反证 |

## 10 未决项与风险

| ID | 内容 | 阻塞 | 下一步 |
|---|---|---|---|
| WI-001/007/012 | 工作树≠基线；20 删除未提交；symlink + 手写 `appDir` | **需用户 commit 授权** | 授权后 `git add -A -- dsh-ide-plugin docs` + commit + `git archive HEAD` 复验两探针 |
| WI-002 | DEF-34 真机（IDE 开着时 Desktop 不阻塞） | 需真人 | 用户按 W4-DEF34 §需裁决 4 三步验收 |
| WI-003 | IDE-only session-scoped mount | HOST-EXTEND 未立项 | 立项后按 `SHARED_TOOLS` 闸扩展 |
| WI-008 / WI-016 | 全部 M2–M5 人手验收；真机 `ctx.inject` | 质量纲领 §3.2 / 需重启 Host | 用户执行 |
| WI-021 | 并行写入者污染取证 | 不可代码根治 | 每轮取证前后 mtime 锚定（已实践 4 轮） |
| WI-028 | 写后诊断通道 | **已定案（用户）** | 对齐 VS Code `get_errors` / Cursor lint：禁同回合回贴；按需 `ide_diagnostics`（耦合 §4.3） |
| ~~WI-033~~ | ~~`%TEMP%` 两枚历史 fixture 目录~~ | **已于 R5 清理**（逐个绝对路径校验 + 确认为空目录 + 复查 count=0） | — |

**风险**：①`git status` 已从 863 → 870+ 项，未提交面继续扩大；②`WI-021` 意味任何「全绿」都只对某个 mtime 快照成立，本判决书的门禁数字以 `2026-12-11 14:1x` 为准。

**结论：Wave-4 四轮闭环完成 —— 门禁从 `1/86 红` 到 `87/87` 且空 `DSH_HOME` 同读数；登记册 33 条（已根治 13 / 待解决 10 / 未决 2 / 不修 8）；根因簇 3 个（2 个部分根治、1 个可判定部分已根治）；6 个死符号清零；packed −443 B。剩余 10 条待解决其中 3 条阻塞于用户 commit 授权、4 条需人手/重启、1 条需产品决策、2 条只能缓解。**
---

## 附：全部验收命令与当次输出（截至 2026-12-11 14:1x）

| 命令 | exit | 关键输出 |
|---|---|---|
| `node scripts/dsh-probe-plugin.mjs` | **0** | `87 offline probes passed` |
| `$env:DSH_HOME=<全新空临时目录>; node scripts/dsh-probe-plugin.mjs` | **0** | `87 offline probes passed` |
| `pnpm run dsh:quality` | **0** | `87 offline probes passed` + `DSH quality gate passed` |
| `node dsh-ide-plugin/scripts/build-plugin.mjs` | **0** | `artifact: … (106258 bytes)` / `sha256: fc9754d6…` / `files: 60` |
| `node scripts/dsh-size-audit.mjs` | **0** | `packed 0.1 MB (106258 B) / unpacked 0.3 MB (325451 B) / 60 files` |
| `npx tsc --noEmit -p src/tsconfig.json` | **0** | 空输出（无 error） |
| `git grep -n 'isSharedIdeTool' -- .` | 1 | 0 命中 |
| `git grep -n 'appendToolNotice\|formatDiagnosticsBlock\|maybeSpillDiagnostics\|safeFilePart\|DIAG_SPILL_CHARS' -- .` | 0 | 仅 1 命中 = `w3/receipts/_raw/W3-REV-static.md:54`（历史存档） |
| `node dsh-ide-plugin/scripts/probe-inbox-backpressure.test.mjs` | **0** | `300 asks -> 256 pending / >=44 queue-full; live-aware shared downgrade <50ms; timeout gate` |
| `node dsh-ide-plugin/scripts/probe-spill-removed.test.mjs` | **0** | `no diagnostics spill/notice path; accepted write returns next-layer decision unchanged` |
| `node dsh-ide-plugin/scripts/probe-ide-tools-registration.test.mjs` | **0** | `7 tools, deferLoading, presence-safe shared fallback, reversible` |
| `node dsh-ide-plugin/scripts/probe-desktop-ide-coexistence.test.mjs` | **0** | `no shared ide_* mount; tool hooks non-blocking` |
| `node docs/workbench/w4/_probe/w4-r2-timeout-gate.mjs` | **0** | 10/10 落 120 ms；`2**31` 不 clamp |
| `node docs/workbench/w4/_probe/w4-r2-shared-fallback.mjs` | **0** | `scm=0.036 ms` / `tail=0.008 ms` / `askCalls=0` |
| `node docs/workbench/w4/_probe/w4-def34-c1.mjs` | **0** | `preExecuteMs=0.12`（T0 = 20 015.06） |
| `node docs/workbench/w4/_probe/w4-def34-c2.mjs` | **0** | `pre(3)=0.19 ms` / `write=0.33 ms`（T0 = 24 032.28 / 22 031.35） |
| `node docs/workbench/w4/_probe/w4-r3-fixture-hygiene.mjs D:\DSH-IDE` | **0** | `ADDED=0`；`S3 NEGATIVES_RED=true` |
| `node docs/workbench/w4/_probe/w4-r3-artifact.mjs D:\DSH-IDE` | **0** | `TGZ=60 REQUIRED=60 ONLY_TGZ=0 ONLY_REQUIRED=0`；forbidden 全 0 |
| `Select-String README -Pattern '<banned 6 词>'` | — | **0 命中** |
| `Select-String README -Pattern 'session-scoped' -AllMatches` | — | **4 命中** |
| `Select-String README -Pattern 'dsh-ide-plugin/scripts/probe-'` | — | **4 命中** |
| `Select-String M2-M6-PROGRESS -Pattern '已过期'` | — | **2 命中** |
| `Select-String W3-FINAL-JUDGMENT -Pattern '3 项\|wire alias'` | — | **2 命中** |
| 登记册表格列完整性（脚本 `check-ki.cjs`） | — | **malformed rows: 0**（35 行 × 11 列） |

**未做（诚实边界）**：未 commit / push（用户未授权）；未重启 DSH Desktop；未做 Computer Use 真机验收；未派外部参考调研（契约已覆盖，见 §4）。
