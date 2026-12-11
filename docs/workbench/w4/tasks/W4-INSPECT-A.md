# 任务书 W4-INSPECT-A — 全项目巡检：错误路径 + 边界值

## 任务
按巡检探测清单，对**全插件**构造用例并**实测**「错误路径」与「边界值」两类。不许只读代码推断。

## 归属表
- ⑥ 问题登记册 → `docs/known-issues.md`（只提交拟登记行，主智能体合并）
- ① 验证 checklist → 追加 V4-30 起的行（只写回执，不写 ①）

## 输入（只读）
`dsh-ide-plugin/**`（除 `scripts/` 里的现有探针可读不可改）。重点：
- `agent/inbox.mjs`（`ask` 参数校验、`complete` 未知 id、`notify` 非法 body、`take` 负数/0/超大超时）
- `peer/http.mjs`、`peer/json-body.mjs`、`peer/session.mjs`、`peer/startup-routes.mjs`、`peer/open-routes.mjs`、`peer/editor-ai-routes.mjs`
- `peer/editor-ai-store.mjs`（`normalizeEditorAiSlot` 的 MAX_FIELD、空串、超长、Unicode、null、数组、原型污染键 `__proto__`）
- `config.mjs`（`appDir` 空串/超长/非字符串/Unicode/路径穿越）
- `agent/tools.js`（`ask` reject 时的降级、`limit`/`lines`/`maxRepositories` 为负数/0/超大/字符串）
- `agent/auto-context.mjs`（`pathFromToolArgs` 的畸形 JSON、非对象、`{path: ''}`、`{path: 123}`）

## 必须构造并实测（每类至少 3 例，共 ≥18 例）
1. **错误路径**：每个 `catch` / 超时 / 失败回调 / 降级分支，构造触发用例，验证「是否按契约处理」。
   例如：`ask` 在 disposed 后、capability 非字符串、`complete` 未知 id、`notify` 缺 kind、
   `writeEditorAiState` 写盘失败（mock `writeFileSync` 抛错）、`readEditorAiState` 读到非法 JSON、
   HTTP 路由 403/405/400、json-body 超限、editor-ai POST 非法。
2. **边界值**：空、超大、Unicode（含 emoji/组合字符）、负数、零、极值、格式错误。
   覆盖：工具入参、配置项、事件载荷（`notify` body）、`editor-ai` 槽位字段。

## 可执行验收命令及期望输出
- 探针写在 `docs/workbench/w4/_probe/`，命名 `w4-ia-<case>.mjs`
- 每例一条命令 + 期望 + 实测 + 判定（符合/违反契约 + 引用条款）
- 允许 mock（`writeFileSync` 抛错等）但必须说明 mock 点与真实等价性

## 回执格式
`docs/workbench/w4/receipts/W4-INSPECT-A.md`：任务 ID / 产出物 / 命令原文+输出 / 结论 / 拟登记问题（全字段）/ 需裁决。

## 禁止项
- 不改 `dsh-ide-plugin/**`、`dsh/**`、`src/**`
- 不 commit / 不启动 Desktop / 不跑 Computer Use
- 无实测不得写「应该没问题」；无复现步骤不得登记隐藏问题
