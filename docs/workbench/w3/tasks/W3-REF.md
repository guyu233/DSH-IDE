# 任务书 W3-REF · 外部参考调研（唯一派发项）

**触发条件**（满足其一才派）：文档缺失 / 文档自相矛盾 / 文档规定在当前 dsh 版本不可行 / 根因涉及生态既有模式选择。
本轮触发：**Cordis 官方对「插件内模块级单例状态 vs ctx.effect 实例隔离」的规范写法**在仓库文档中无明确规定（`docs/` 与 `dsh/client/README.md` 均未涉及），且 RC-W3-04 需要生态既有模式作为裁决依据。

**归属表与行号**：③ RC-W3-04；④ W3-P2/W3-P3；① V3-10/V3-11

**检索对象硬标准**（至少满足两条）：
1. 社区反复引用（GitHub stars / 官方文档 / 被其他插件依赖）
2. 有完整实现或重构记录（可读源码 / PR / release note）
3. 同生态有可对照落地案例（Cordis / DSH 插件 / Koishi 插件）

**建议检索方向**（不限于）：
- Cordis 官方仓库 `deepseek-ai/cordis` 的 `Context.effect` / `Service` / `fiber` 文档与示例
- Koishi 插件生态（同 Cordis 运行时）中「模块级状态 vs 实例状态」的实际写法
- VS Code 扩展 `activate/deactivate` 的 disposer 模式（非同生态，仅作对照，不满足「同生态」项）

**命令级步骤**：
1. `gh api repos/deepseek-ai/cordis/contents/docs --jq '.[].name'`（或 `platform_search` GitHub）
2. 找到 `effect` / `fiber` / `Service` 相关文档页，读原文并记录 URL + 代码位置（文件:行）。
3. 找 2–3 个 Koishi/Cordis 插件实例，看它们如何持有可变状态（模块级 vs `ctx` 挂载 vs 工厂）。
4. 写回执三栏（**只许三栏**）：
   - **可迁移做法**：具体代码模式/生命周期写法 + 出处链接 + 代码位置
   - **不适用理由**：本项目与该案例的关键差异
   - **对本项目的适配论证**：基于 `02-deviation-log.md` DEV-W3-03 与 `03-root-cause.md` RC-W3-04 的模拟影响（体积、启动耗时、dispose 行为、工具 execute 语义）

**可执行验收命令及期望输出**：

| 项 | 命令 | 期望 |
|---|---|---|
| 参考源可核 | `gh api <repo>/contents/<path> --jq '.sha'` | 每个引用返回 sha |
| 三栏完整 | 回执结构检查 | 三栏均有内容，且「适配论证」引用 DEV-W3-03/RC-W3-04 |

**回执格式**：见 `05-tasks-receipts.md`，但正文严格三栏。

**禁止项**：
- 禁止引用观点帖 / 博客（无源码或 PR 支撑）
- 禁止用外部参考覆盖 `docs/DSH-IDE-控制面契约.md` 的明确契约
- 禁止给「应该重构」这类无代码位置的结论
