# 任务书 W4-DEF34 — 隐藏缺陷探测（P0 共存断点）

## 任务
对 **IDE-DEF-34**（装 `dsh-ide` 后 DSH Desktop 发消息卡住）构造**最小可判用例**并实测，量化阻塞时长与触发条件。**不改运行期代码。**

## 归属表与行号
- ⑥ 问题登记册 → `docs/known-issues.md`（本任务只提交「拟登记行」，主智能体合并）
- 缺陷根因清单 `docs/DSH-IDE-缺陷根因清单.md` 中 `IDE-DEF-34` 行（只读）

## 输入（只读）
- `agent/attach.mjs`（presence → `registerIdeTools` 全量 7 项）
- `agent/tools.js`（`SHARED_TOOLS`、IDE-only `ask` 无降级、Shared catch 降级）
- `agent/auto-context.mjs`（`tools/pre-execute` await `ide.context` 20 s；`tools/post-execute` `ide.format` 20 s + `ide.diagnostics` 15 s）
- `agent/inbox.mjs`（`DEFAULT_ASK_TIMEOUT_MS=30_000`、`PRESENCE_GRACE_MS=35_000`、`NO_TAKER_STALE_MS=5_000`、单 `pending` 队列、单次 take 只取 1 job）
- 契约 §0.0（additive、不得损害 Desktop 宿主）

## 必须构造并实测的用例（用 fake inbox 与 fake tools，不需要真 Desktop）
1. **C1 pre-execute 阻塞**：`ideLive=true`（有 poller），poller **不消费** job（模拟 IDE 卡住/慢），跑一次任意 tool → 测 `tools/pre-execute` 从进入到 `next()` 的耗时。期望（按契约 §0.0）：Desktop 面**不阻塞**或 ≤ 短阈值；实际预期 ≈ 20 000 ms。
2. **C2 串行叠加**：同一回合连续 3 次 tool 调用 → 总耗时；再叠加写工具走 post-execute（format 20 s + diagnostics 15 s + refresh 20 s）→ 单次写工具回合的最坏耗时。给出上界算式与实测。
3. **C3 `ide_*` 工具无快失败**：IDE-only 工具在 presence 真但 IDE 停止响应时 `execute` 的耗时（期望 ≤ 短阈值，实际预期 30 000 ms）。
4. **C4 Shared 降级失效**：presence 真但 poller 不响应时 `ide_scm_status` 是否返回 `{available:false}`（预期**不会**，只会等满 30 s 后抛错——与台账「Shared 无 IDE 立即降级」不符）。
5. **C5 无 IDE 时是否挂载**：presence=false 时 `attach.mjs` 是否注册**任何** tool（预期 0 个，与台账「Shared 无 IDE 仍挂」不符）。
6. **C6 队列无上限**：并发 200 个 ask（无 poller，grace 内）→ 观察 `pending`/`waiters` 计数与内存占用，判定是否有上限/背压。

## 可执行验收命令及期望输出
- 探针写在 `docs/workbench/w4/_probe/`（唯一允许的写入路径），命名 `w4-def34-<cN>.mjs`
- 每个用例一条命令 + 期望数值 + 实测数值 + 判定（符合契约 / 违反契约）
- 所有耗时必须实际测量（`performance.now()`），不得推算后冒充实测

## 回执格式
`docs/workbench/w4/receipts/W4-DEF34.md`：`任务 ID` / `产出物路径` / `验收命令原文+输出（每用例 ≤5 行）` / `结论` / `拟登记问题（登记册全字段：ID 建议/描述/类型/最小复现/期望vs实际/根因+证据位置/簇ID/关系/状态/影响面/优先级）` / `需裁决问题`。

## 禁止项
- 不改 `dsh-ide-plugin/**`、`dsh/**`、`src/**`
- 不接真 Desktop、不启 IDE、不跑 Computer Use（会污染用户会话）
- 不把「感觉卡」当证据；所有结论必须带毫秒数
- 不 commit
