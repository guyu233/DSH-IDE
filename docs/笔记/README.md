# 笔记目录索引

本目录只保留当前有效或仍作为参考的笔记；已被取代的历史讨论与评估已迁入 [`../archive/notes-history/`](../archive/notes-history/)（索引见 [`../archive/README.md`](../archive/README.md)）。

| 文档 | 性质 / 状态 | 说明 |
|---|---|---|
| [`重写决策台账.md`](./重写决策台账.md) | **决策真源（持续维护）** | 旧 Q1–Q58（Host/地基）+ H1–H27 + WB-Q1–WB-Q31（§10）+ 整体优化 OO-1–OO-26（§11，2026-12-20 / 收尾 2026-12-21）+ **布局重构 LY-1–LY-11（§12，2026-12-21 已拍板待施工）** |
| [`2026-12-16-设计-dsh-debug模式.md`](./2026-12-16-设计-dsh-debug模式.md) | **待实现设计草案（未拍板、未施工）** | `/debug` 模式设计草案；不插入当前 Workbench 主线，施工前按最新源码与台账复核 |
| [`2026-12-16-调研-baocode机制.md`](./2026-12-16-调研-baocode机制.md) | 外部调研参考（只学机制） | BaoCode 机制摘录；`docs/architecture/03-骨架与触点.md` 引用其 B1 深改不可变契约；GPL-3.0 只学机制不抄代码 |
| [`2026-12-16-调研-dsh-gufa-code机制.md`](./2026-12-16-调研-dsh-gufa-code机制.md) | 外部调研参考（只学机制） | dsh-gufa-code（DSH Web 插件）机制摘录与不适用项；不改锁定决策 |

## 已归档（只读追溯）

- [`../archive/notes-history/`](../archive/notes-history/)：旧插件形态讨论、Electron B 模型会话收口、Tauri + Deno 地基转向讨论、W2 后深改方向讨论记录、Host 模块优化空间评估（均已被现行台账/方案取代）。

## 维护约定

- 新决策优先回填 `重写决策台账.md` 或对应真相源文档；只有过程推理、调研摘录留在本目录。
- 笔记被取代时在头部标注替代关系并迁入 `docs/archive/notes-history/`，同时更新本索引与 `docs/README.md`、`docs/archive/README.md`。
- 不把未确认建议写成已拍板；与最新台账/架构冲突时以台账与现行架构/方案为准。