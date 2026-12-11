# Wave-4 Intake（主智能体 · 一页判断）

**日期：** 2026-12-11 12:00（Asia/Shanghai）
**范围：** 全项目，锚点 `dsh-ide-plugin/`（Cordis `apply(ctx, config)` 插件）+ `cordis.patch.yml` + `package.json` `dsh` 契约 + IDE↔Host 边界。
**上游基线：** `HEAD = 92b3a991`；Wave-3 判决 [`w3/W3-FINAL-JUDGMENT.md`](../w3/W3-FINAL-JUDGMENT.md)；M2–M6 账 [`w3/M2-M6-PROGRESS.md`](../w3/M2-M6-PROGRESS.md)；独立复核 [`w3/CHECK-REPORT-2026-12-11.md`](../w3/CHECK-REPORT-2026-12-11.md)。

## 1. 判断（四项）

| # | 判断 | 依据 |
|---|---|---|
| J1 | **工作树不是「诚实基线」** | `git status --porcelain` = **863 项**（20 D / 306 M / 537 `??`）。插件包内 16 M + 5 `??`。任何「全绿」都必须标注「针对工作树 W4-T0 指纹」，不能声称 HEAD 可复现。 |
| J2 | **Wave-3 的收口结论仍成立，但已被产品侧新增 P0 越过** | Wave-3 只覆盖插件工程债（补丁/死代码/可逆性/体积）。`5cb1a54a` 之后 M4 落了 `attachAgent` presence→全量 `ide_*` + auto-context pre/post-execute，**P0 `IDE-DEF-34`（Desktop 发消息卡住）是这次 M4 的直接副作用**，Wave-3 表里没有它。 |
| J3 | **观测到的最高价值缺口是「Host Agent ↔ IDE inbox 耦合」，不是 Chip 质量** | `inbox.ask` 默认 30 s、`ide.context` 20 s、`ide.format` 20 s、`ide.diagnostics` 15 s，且 `tools/pre-execute` 对**任何**会话的**每次** tool 调用都可能 await。Chip/路径桥是体验债，本条是**共存断点（契约 §0.0）**。 |
| J4 | **外部参考本轮不派发** | 文档对「additive 插件不得阻塞宿主回合」有明确规定（契约 §0.0），缺的是**实现**不是**模式选择**。按纪律：能靠文档解决的必须靠文档。 |

## 2. 本轮（Wave-4 R1）裁决：只做「基线 + 登记册 + 根因簇归并」，不改一行运行期代码

理由：`J1` 未解 ⇒ 无 characterization 覆盖 ⇒ 不许撕补丁/删死代码/改注册方式（纪律「先测后改」）。
本轮产出 = ①五表 + 登记册 + 簇/关系图初始化；②基线指纹与门禁真值；③P0 簇的**探测用例**（不改代码）。

## 3. 派发（4 路并行，写作用域互不相交）

| 任务 | 类型 | 写作用域 | 要点 |
|---|---|---|---|
| `W4-BASE` | 验证执行 + 基线指纹 | `docs/workbench/w4/receipts/`、`docs/workbench/w4/receipts/_raw/` | probe/quality/build/size/tsc + 区域指纹 |
| `W4-CONTRACT` | 文档契约核对 | 同上（只写回执） | README/LAYERS/config/patch 声明 vs 代码逐条 |
| `W4-REV` | 可逆性审计 | 同上（只写回执） | effect/timer/连接/模块级态/dispose 残留/双实例 |
| `W4-DEF34` | 隐藏缺陷探测（P0） | 同上 + `docs/workbench/w4/_probe/` | 构造 Desktop 被 inbox 阻塞的最小用例并实测 |

**串行约束：** 四路只读源码 + 只写各自回执/探针文件；不得改 `dsh-ide-plugin/**`、`dsh/**`、`src/**`。主智能体合并后放行下一轮。

## 4. 本轮不做（明确边界）

- 不 commit、不 push（用户未授权）。
- 不重启 DSH Desktop、不跑 Computer Use（人手验收轨）。
- 不动产品 `src/**` 三文件已 staged 内容。
- 不派外部参考（见 `J4`）。

## 5. 完成判据

四条回执齐 + 主智能体逐条读验收输出 + 登记册/簇/关系图落盘 + 自压「已确认/未决/待解决/簇状态/下一动作」。
