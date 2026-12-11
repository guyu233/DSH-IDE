# 任务书 W4-REV — 可逆性审计（Cordis effect / 资源 / 状态）

## 任务
实测插件生命周期语义：注册可逆、卸载干净、双实例隔离。**不改代码。**

## 归属表与行号
- 可逆性账本 → `docs/workbench/w4/06-reversibility.md`（新建，本任务只写自己行）

## 输入（只读）
- `index.js`（`ctx.effect` 包裹点）、`agent/attach.mjs`、`agent/inbox.mjs`（timer/poller/waiter）、`agent/auto-context.mjs`（notify 订阅、hook）、`peer/attach.mjs`、`peer/session.mjs`、`peer/endpoint.mjs`、`launch/lifecycle.mjs`、`launch/controller.mjs`、`catalog/client.js`（模块级状态）
- 已知基线：`docs/workbench/w3/W3-FINAL-JUDGMENT.md` §5（8 处实例化 + 1 处 G16 例外）

## 必须实测的项（每条给出用例）
1. **无主 timer**：`agent/inbox.mjs` 的 `presenceIdleTimer` / `poller.timer` / `waiter.timer` / `noTakerTimer`，`auto-context.mjs` 无 interval（断言并实测）。用例：create inbox → ask（无 poller）→ dispose → 断言无未清 timer（用 `process._getActiveHandles()` 或 `setTimeout` 计数法），进程能自然退出。
2. **load→dispose→load→dispose 循环**：连续 2 轮 create/dispose inbox，断言 `snapshot()` 三计数归零、`disposed=true`、监听器集合为空。
3. **presence 订阅泄漏**：`subscribePresence` 的 disposer 是否被 `attach.mjs`/`auto-context.mjs` 的 disposer 调用；构造「订阅 → dispose」并断言 `presenceListeners.size === 0`（若无接口暴露，用行为法：dispose 后 take() 不再触发旧 listener）。
4. **双实例串扰**：两个独立 inbox 实例并发 ask/take，断言 A 的 job 绝不被 B 取走。
5. **快速连续 dispose**：dispose 两次、dispose 与 in-flight ask 交错，断言不抛未捕获异常、无 unhandledRejection。
6. **模块级可变状态清单**：对 `catalog/client.js` 与 `peer/*.mjs` 用 grep 列出每个模块级 `let/const 对象`，标注「工厂化 / 闭包 / 未复位」，并对照 `LAYERS.md` Unload contract 判定合规/违规。

## 可执行验收命令及期望输出
- 每条用例一个可跑命令（`node <probe>.mjs`）或明确「需进程级观测」并给出命令
- **允许在 `docs/workbench/w4/_probe/` 新建探针文件**（这是本任务唯一允许的写入）
- 期望输出必须可判定（exit code / 计数 / 断言文本）

## 回执格式
`docs/workbench/w4/receipts/W4-REV.md`：`任务 ID` / `产出物路径（含探针路径）` / `验收命令原文+输出` / `结论` / `建议变更（含拟登记问题全字段）` / `需裁决问题`。

## 禁止项
- 不改 `dsh-ide-plugin/**` 任何现有文件
- 不用「应该没问题」下结论；无实测即写「未测（原因）」
- 不 commit
