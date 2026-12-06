# DSH-IDE 与 Cursor 体感差异（说明清单）

> 本轮**刻意不做** Cursor 贴合。下列是产品形态上可感知的差异与原因，供后续取舍。  
> 权威行为边界仍以 [控制面契约](./DSH-IDE-控制面契约.md) / [质量纲领](./DSH-IDE-质量纲领.md) 为准。

## 总原则

| | Cursor | DSH-IDE |
|---|---|---|
| AI 运行时 | 深度 fork VS Code；Chat/Agent 进编辑器进程与大量私有服务 | **DSH 就是 harness/后端**（Host/Mux/工具/对话 UI）；IDE **无**自有 harness，只做 Door + CanvasHost 连上 DSH |
| Electron | Cursor 自带 runtime | **只借用**本机 DSH Desktop Electron |
| 工作区 | 强「单工作区身份」+ 丰富索引/规则生态 | 单工作区身份；**允许**区外文件/附件进入上下文（非沙箱牢笼） |

## 差异表

| # | 体感点 | Cursor 侧 | DSH-IDE 现状 | 为何不同 |
|---|---|---|---|---|
| 1 | Chat 面板 | 内建 ChatService / Agent 面板，与编辑器同进程紧耦合 | `IDshSurfaceService` + compose-shell 门户；UI 来自 `dsh/client` | 产品 AI 面唯一；禁止第二套 Chat |
| 2 | Tab / 行内补全 | Cursor Tab、多光标续写体感强 | 无 Cursor Tab；补全仍走编辑器/语言服务默认路径 | 补全策略属 DSH/模型面，未做 Cursor 式专用引擎 |
| 3 | `@` 引用 | `@Files/@Folders/@Code/@Docs/...` 统一菜单与索引 | 已有 `@` 文件/会话 + 命令层 `@Folder/@Diff/@Terminal` 等；菜单完整度与 Cursor 目录不同 | 能力走四层契约，不复制 Cursor 目录 IA |
| 4 | Diff 人机 | 行级/文件级 Accept/Reject 与 Agent 轨迹深度绑定 | 内存提案 + F1 `dsh.acceptProposedDiff` / `reject` / `list`；重启不落盘 | 符合「未审不写盘」；未做 Cursor 级 diff UI 皮肤 |
| 5 | `.cursorignore` / 规则 | `.cursorignore` + 项目规则 / Memories 生态 | `.dshignore`（IDE 能力层）+ Harness gitignore；无 Memories 产品面 | 命名与归属在 DSH；规则系统未做成 Cursor Rules |
| 6 | MCP | 一等公民设置与 on-demand 工具 | 跟 Harness/Host；IDE 不自建第二 MCP 控制台 | MCP 属 Host；IDE 不平行实现 |
| 7 | 多根工作区 | 产品上偏单根/强引导 | Code-OSS 多根能力仍在；产品叙事按单工作区身份 | 身份模型对齐「一个产品会话」，不是禁用所有多根 API |
| 8 | 云 Agent / Background | Cloud Agents、Bugbot 等 | 无 Cursor 云 Agent 产品入口 | 会话与审批在本地/私有 DSH 拓扑 |
| 9 | 设置 IA | Cursor Settings 独立信息架构 | DSH Settings 经 Host `invoke` + 标签收养；键位见快捷键文档 | 设置主人是 DSH，不是 VS Code 设置树再套一层 |
| 10 | 品牌与壳 | Cursor 整壳 fork | Code-OSS 壳 + DSH 品牌/AuxBar/主题根 `__DSH_IDE_THEME__` | 壳可演进；不以 Cursor 皮肤为目标 |
| 11 | 索引 / 语义搜索 | 代码库索引、语义检索常用于 Agent | **明确不做** shadow workspace / embedding 索引（重构基线） | 成本与所有权不在本阶段；避免假第二大脑 |
| 12 | Composer / Agent 模式切换 | Composer、Agent、Chat 模式切换体感清晰 | 会话/工具模式由 DSH Host UI 决定 | IDE 不复制模式切换器 |
| 13 | 终端/浏览器工具 | 深度集成与审批流 | 经 Host 工具 + IDE 能力层（终端事实、diff 等） | 工具执行在 Host；IDE 供事实与人机入口 |
| 14 | 快捷键 | Cursor 默认 chord / Chat 键 | VS Code 产品层为唯一键盘主人；Host `dispatch` 在 IDE 内 pass | 见 [快捷键清单](./DSH-快捷键恢复与重叠清单.md) |
| 15 | 扩展市场体感 | Cursor 市场与自有扩展策略 | 仍接近 OSS + DSH Host 插件图；部分 UI 包可 host-asar 过渡 | asar 是临时桥，毕业路径是 in-tree `dsh/client` |

## 已对齐或接近的部分（避免误报「完全不像」）

- Door / 本地 Origin、票在主进程：安全模型与「编辑器连本地控制面」同类思路不同实现。  
- Diff 提案 Accept/Reject、`.dshignore`、诊断 spill、写后 `ide.format`：契约 P0/P1 能力已落地（体感皮肤仍可不同于 Cursor）。  
- 单工作区作为**会话身份**（不是禁止打开区外文件）。

## 使用方式

需要贴合某条 Cursor 体感时：**单独开需求**，按控制面契约改 DSH 或 IDE 房间，禁止在 stock `contrib/chat` 上堆第二实现。
