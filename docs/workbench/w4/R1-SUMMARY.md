# R1 收束 · Wave-4（主智能体自压）

**时点：** 2026-12-11 12:4x（Asia/Shanghai）
**轮次定义：** R1 = 「基线建立 + 登记册初始化 + 全项目首扫」这一原子改动（**不改运行期代码**）。
**闭环状态：** 改动（=建表/建册/建簇/建边）→ 改动验收（=四份回执 + 两段巡检回执，主智能体逐条读输出）→ 全项目巡检（A 段 61 例 + B 段三类）→ 巡检裁决（见 [`05-tasks-receipts.md`](./05-tasks-receipts.md) §4）→ 登记册更新（`docs/known-issues.md`）→ **本轮结束**。

---

## 1 已确认结论（只写有实测支撑的）

| # | 结论 | 证据 |
|---|---|---|
| 1 | 门禁在 R1 起点是 **85/86 绿**；R1 期间因并行写入者改 `auto-context.mjs`，门禁变为 **1/86 红**（`probe-spill`） | W4-BASE 回执（85 passed）vs 主智能体 12:28 复跑（`1/86 offline probes failed`） |
| 2 | 插件产物：**106 701 B / 60 files / unpacked 327 839 B**；`manifest OK … 59 shipped files` 与 `files: 60` 差 1 = `package.json`（`build-plugin.mjs:95` 显式排除、`:182` 由 `npm pack --json` 计入） | W4-BASE + 主智能体 `tar -tzf` 实测 60 entries / 0 dirs |
| 3 | **DEF-34 的缺陷真实存在且量级在 20–30 s**：T0 实测 pre-execute **20 015.06 ms**、写回合 **22 031.35 ms**、IDE-only **30 009.53 ms**、Shared 降级 **30 009.55 ms** | W4-DEF34 回执（T0/T1 双录） |
| 4 | **修复已落地但未验收**：T1 实测 pre-execute **0.16 ms**、写回合 **0.44 ms**；共享注册表 `registeredCount=0`（presence 真/假均 0） | W4-DEF34 回执 + `probe-desktop-ide-coexistence` exit 0 |
| 5 | **可逆性单实例/双实例全部合规**：dispose 后 `pending/waiters/pollers` 归零、`disposed=true`、子进程 **53 ms** 自然退出；双实例不串扰；2 轮 apply/dispose 后 routes/policies/contexts/signals/tools/timers **全 0**、endpoint/credential **已清除** | W4-REV 回执 6 条实测 |
| 6 | **无全局副作用**：`process.env` 差集 `added=[] removed=[]`；process 事件监听 0→1→0；`uncaughtException`/`unhandledRejection` 恒 0；`scrub-env` 不改 `process.env`；真实 `~/.dsh` mtime 前后不变 | W4-INSPECT-B |
| 7 | **性能基线**：冷导入中位 **25.987 ms**；`apply` **9.94 ms** / heap **+673 968 B**；热路径 `take` **1.82 µs/op**、`ask+take+complete` **8.91 µs/op**；1000 次 ask **无**单调增长 | W4-INSPECT-B |
| 8 | **schemastery 双副本不是缺陷**：`Schema.from` 用 `Symbol.for('schemastery')` duck-typing，跨副本识别成功（主智能体独立复跑 `Schema.from recognizes cross-copy: yes`） | 主智能体复核命令 |
| 9 | **配置多层覆盖实际生效链**：插件 `cordis.patch.yml` `config:{}` → profile `cordis.patch.yml:696-701` 覆盖 `appDir=D:\DSH-IDE` → trace 实证 `apply start appDir=D:\DSH-IDE` | W4-CONTRACT A6 |
| 10 | **插件从工作树加载**：`profiles/desktop/node_modules/dsh-ide` = `SymbolicLink → D:\DSH-IDE\dsh-ide-plugin` | W4-CONTRACT A6 |

## 2 未决问题（附无法根治的阻塞原因）

| ID | 问题 | 阻塞原因 | 下一步手段 |
|---|---|---|---|
| **WI-008** | 全部人手真机验收（M2/G14、M3、M4/G6、M5/G15、G8、编辑器 AI 两槽，以及 DEF-34 的真机步骤） | 质量纲领 §3.2：真机验收由人手执行，不再以 Computer Use 关单 | 用户在真实 Desktop 上按质量纲领清单签字；DEF-34 三步见 W4-DEF34 回执 §需裁决 4 |
| **WI-016** | 真机 Cordis `ctx.inject` 生命周期（C6 用合成 Host 模拟） | 需重启 Desktop Host，会打断用户当前会话 | 用户授权重启后，用真实 `apply→dispose→apply→dispose` 复跑 |

## 3 待解决数（登记册 §4 快照）

| 状态 | 数量 |
|---|---:|
| 待解决 | **21** |
| 根治中 | 0 |
| 已根治 | 0（本册；Wave-3 的 12 项见 `w3/W3-FINAL-JUDGMENT.md`） |
| 未决 | 2（WI-008、WI-016） |
| 不修 | 4（WI-009、WI-023、WI-024、WI-027） |
| **合计** | **27** |

**待解决按优先级**：P0 = WI-001、WI-002（余人手）、WI-012、WI-019、WI-021；P1 = WI-003、WI-004、WI-010、WI-017、WI-022、WI-026；P2 = WI-005、WI-006、WI-007、WI-011、WI-013、WI-018、WI-025；P3 = WI-014、WI-015、WI-020。

## 4 根因簇状态

| 簇 | 成员 | 状态 | 说明 |
|---|---|---|---|
| **C-INBOX-BLOCK** | WI-002、003、011、019、020、022、026（7） | **待解决** | 7 个成员，**一个簇**。DEF-34 只把「阻塞」这一面绕过去了，**没有**按簇根治：背压（022）、类型闸（026）、Shared 即时降级（003 残留）、死代码与门禁红（019/020/011）全在原处。→ **R2 的唯一目标** |
| **C-BASELINE** | WI-001、006、007、012、013、014、015、016、021、025（10） | **待解决**（WI-016 未决） | 核心是 **WI-021 并行写入者**：不解决「取证窗口内源码会变」，任何「全绿」都会复现本轮 T0/T1 分裂 |
| **C-DOC-DRIFT** | WI-004、005、010、017、018（5） | **待解决** | 全部是「代码改了文档没回写」，且同源集中在 `README.md` 与 `M2-M6-PROGRESS.md` |

**关系图统计：22 条边**（因果触发 8 / 共享根因 6 / 同源 7 / 相互依赖 1）。

## 5 下一动作（R2 任务书已就绪）

**R2 = 撕 `C-INBOX-BLOCK` 簇**，任务书 [`tasks/W4-FIX-INBOX.md`](./tasks/W4-FIX-INBOX.md) 已落盘，三件串行：

| 序 | 动作 | 验收 |
|---|---|---|
| T1 | 门禁先回全绿：把 `probe-spill` 改成**反向断言**（钉「spill 机制已移除」） | `dsh:probe-plugin` → `N/N passed`（N ≥ 86，失败 0） |
| T2 | 删 `appendToolNotice` / `formatDiagnosticsBlock` / `maybeSpillDiagnostics` / `safeFilePart` / `DIAG_SPILL_CHARS`（先做删除演练） | `git grep` 命中 0（除反向断言字面量） |
| T3 | 补两条实质缺口：`inbox` 背压上限 256（超限立即 reject）+ Shared 无 live poller 时不 `ask`、直接 `{available:false}`；**并新增** `probe-inbox-backpressure.test.mjs` | 300 并发 → `pending ≤ 256` 且 ≥ 44 被拒；`isLive()===false` 时 `ide_scm_status` **< 50 ms** 返回 |

**R2 硬前置**：R1 已满足「先测后改」（DEF-34 的 characterization 覆盖已存在且绿：`probe-desktop-ide-coexistence`、`probe-auto-context-visibility`）。→ **可以开 R2**。

**仍禁止**：commit / push（用户未授权）；重启 Desktop（会打断会话，且 WI-016 未决）。

## 6 R1 成本控制记录

| 探测 | 执行次数 | 说明 |
|---|---|---|
| `dsh:probe-plugin` | 2（W4-BASE 1 次 + 主智能体 1 次 + 巡检 A/B 各自 1 次 = 实际 4 次，但**结论一致**，不重复作为裁决依据） | 唯一变化就是 `probe-spill` 由绿转红（并行写入者造成） |
| `dsh:build-plugin` / `dsh:size` | 1（W4-BASE） | 数字已入账，R2 结束时重测 |
| 区域指纹 | 1 套（W4-BASE）+ 1 套（巡检 B 复核：`agent` 指纹变为 `c4f5ab2c…`） | **指纹变化本身是 WI-021 的证据**，不是重复劳动 |
| `DEF-34` C1–C6 | 1 轮（含 T0/T1 双快照） | 不重跑；T0 作为根因证据封存 |
| 边界/错误路径 | 61 例（W4-INSPECT-A） | 逐例入回执，不重跑 |
