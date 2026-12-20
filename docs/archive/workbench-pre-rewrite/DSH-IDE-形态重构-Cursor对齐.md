> **历史归档（只读）**
>
> 本文是 Workbench 模块全量重写前的旧真源快照，导出自提交 `629d32b6^`（原文件于 `629d32b6` 从工作树删除）。
> 本文仅用于追溯与逐条对账，**不是现行约束**。现行真源：
> - [`docs/方案/20-Workbench模块全量重写方案.md`](../../方案/20-Workbench模块全量重写方案.md)
> - [`docs/笔记/重写决策台账.md`](../../笔记/重写决策台账.md)
>
> 对账状态与检测登记见 20 号方案「检测与核对登记册」。文中相对链接按导出时点保留，可能指向已迁移文档。
# DSH-IDE 形态重构程序（Cursor IDE 交织对齐）

> 索引：[`README.md`](./README.md)。  
> **地位：** 根因级重构的**程序规范**（目标形态 + 里程碑 M0–M6）。冲突裁决：[`控制面契约`](./DSH-IDE-控制面契约.md) > 本文 > [`给DSH补充能力`](./DSH-IDE-给DSH补充能力.md) / [`编辑器耦合` §8](./DSH-IDE-编辑器耦合.md) / [`架构分层`](./DSH-IDE-架构分层.md)。  
> 状态：**M0–M1 完成**（G16：2026-12-10）· **M2–M5 部分代码已落、验收未齐**（见 [`README` §2](./README.md)）· **M6 远期**。编辑器 AI 两槽：代码已落 · CU 未关（[`编辑器耦合` §4](./DSH-IDE-编辑器耦合.md)）。壳层浮层/fixed-CB 已关项见 [`缺陷根因清单`](./DSH-IDE-缺陷根因清单.md) IDE-DEF-20/21（不替代 M2）。  
> **文风：** 仅使用可验证的技术术语与可判定条件；禁止隐喻、口语化口号。

---

## 0. 目标形态 · 约束 · 非目标

### 0.1 目标形态（定义）

**Part 容器原生集成（container-native integration）**：在保持 DSH Host 为唯一 Agent 运行时的前提下，使工作台与 DSH 产品表面在**工作区身份、宿主几何、显式附加/拖放通路**上满足 Cursor IDE 级**交织（interweave）**标准。

| 判定项 | 必须成立 | 明确排除 |
|---|---|---|
| Agent 运行时 | 仅 DSH Host（loop / 模型 / 工具审批 / MCP 产品面） | IDE 侧第二 harness / ChatService |
| 产品表面 | 既有 ModuleLoader / Cordis / slots / CanvasHost 树：Sessions、Conversation、Settings、工具类 rightbar 等 | 以 Cursor Chat 或 stock `ChatViewPane` **替换**上述表面的视觉与信息架构 |
| 交织标尺 | 工作区身份同步、宿主盒布局根、Explorer↔Composer 拖放与原子附加等与 Cursor IDE **行为等价**（机制级） | 要求 DSH UI 像素或信息架构与 Cursor Chat 一致 |
| 改造方式 | 在既有插件化挂载路径上做根因级重构；允许重划分层 | 平行实现第二套会话/设置 UI 后流量切换 |

### 0.1a Cursor 对齐边界

| 应对齐（行为 / 机制） | 允许且应当（适配改造） | 禁止 |
|---|---|---|
| `folders[0]` 与 Conversation/Sessions 工作区身份一致；无竞态工作区未绑定占位态 | 对 Conversation / Sessions / Settings / 工具 rightbar 做布局、密度、折列、嵌套滚动、`embedded` 变体、IDE 专用分支等**深度适配**，以满足一体化验收关闭 | 将上述表面整体替换为 Cursor Chat 视觉/IA；或以「像素级复制 Cursor」为验收关闭条件 |
| 布局根 = Part / ViewPane / EditorPane 宿主维度（契约 §0.3） | 重写 slot 布局实现、compose-shell 几何发布；产品路径不断 | 废弃既有挂载，改用 stock `ChatViewPane` 或平行第二套 Chat |
| `__DSH_IDE__` / inbox 对用户手势侧透明（无多余失败模式） | 根因消除 Desktop 整页 `min-width`、错误布局根、伪适配 | 拆除插件化前端并平行新建产品 UI 栈 |
| 根因修复，非 workbench 缺陷掩盖层 | M2 布局改动深度以真机验收（**DSH Computer Use**）关闭为准 | 以 overflow 遏制 CSS、一次性加宽 AuxBar、个案 CSS 伪称 M2；或以「表面连续性」拒绝宿主盒适配 |

**表面连续性（surface continuity）≠ 视觉冻结（visual freeze）。**  
连续性范围：DSH 产品身份、插件槽位挂载路径、可演进的同一表面集合。  
宿主盒一体化所需的布局与交互改造：幅度不设「仅 CSS」上限，以验收关闭条件为准。

**根因级重构范围：** 消除错误形态假设（Desktop 整页布局根嵌入窄宿主、工作区身份双时钟、附加通路断裂、伪适配）、以及错误分层边界。承接方仍为 DSH 产品表面与插件化能力；允许重划 [`架构分层`](./DSH-IDE-架构分层.md)。禁止平行第二套会话/设置 UI 后流量切换。

### 0.1b 重构纪律：复杂度收敛 · 分层可重划 · 缺陷根治

| 纪律 | 规范 |
|---|---|
| 全局复杂度收敛 | 目标路径短于现状：减少分叉、双写、双轨协议；单通路优先于 observer 旁路 |
| 局部复杂度收敛 | 每里程碑：删除死路径、合并重复抽象、收薄 HOOK；新增代码以更少概念表达同能力 |
| 架构 / 分层可重划 | services / contrib / plugin / Runtime 房间可随重构调整；完成后必须回写架构文档与探针路径 |
| 里程碑内工程优化 | 死代码、重复 borrow、过时探针债、无用配置、启动/体积/可测性纳入同一验收关闭 |
| 里程碑内缺陷根治 | 相关 P1、竞态、泄漏、错误所有权一并根治；禁止形态先行、缺陷延期；禁止绕过根因的 fallback |
| 服从 §0.1a | 复杂度收敛 ≠ Cursor Chat 视觉替换；≠ 无文档平行实现 |

**不合格判定：** 概念数或路径长度增加；文档与磁盘房间不一致；验收关闭声称通过但双轨/已知缺陷仍在。

### 0.1c 外部实现对照（强制）

每一里程碑在编码前与编码中，必须阅读 GitHub 上**成熟且被广泛采用**的相关实现源码（必要时含设计讨论），形成可复核摘记后再定案。禁止仅依据本仓现状或未验证假设实施。

**宿主侧对照优先于视觉对齐：** 凡改动 Host 插件面、Cordis 生命周期、peer/凭证、profile patch、或其他插件可能可见的注册面，**必须先**对照 DSH / deepseek-harness **官方源码与开发文档**，并遵守契约 **§0.0**（宿主兼容 · 隔离 · 防冲突）。不得以「对齐 Cursor」为借口破坏 Desktop 宿主或其他插件。

| 波次 | 最低对照范围 | 提取项 |
|---|---|---|
| **全程（Host 插件）** | DSH / deepseek-harness 官方源码与插件/Service/peer 文档；契约 §0.0；本仓 `dsh-ide-plugin` 共存探针 | 加性安装、实例隔离、可逆 unload、不污染 Desktop / sibling |
| 通用 | 本仓 workbench：`ViewPane` / `SplitView` / Part layout | 宿主维度传递、`min-width:0`、sash |
| M1 | VS Code workspace / `folders` 生命周期 | folder 就绪时序、变更订阅 |
| M2 | VS Code View/Chat 嵌入约束；容器查询与面板嵌入成熟实现；Cursor IDE 侧栏真机行为（公开材料可辅） | 布局根、窄宽折列、输入区约束 |
| M3 | VS Code `fillEditorsDragData`、Chat DnD、attachment（仅机制；**禁止**接入 stock `ChatDragAndDrop`） | 拖放数据约定、busy 态附加 |
| M4 | Agent/IDE 能力边界（HOST-TOOL / IDE-CAP）与写后按需诊断 | R8 取消过滤；按需 Problems；非同回合回贴 |
| M5 | VS Code AccountsActivity 等账号菜单模式 | 指针手势与菜单语义 |
| 全程 | 本仓 `dsh/client`；契约对照表 | IDE/Desktop 分支隔离 |
| **全程（语言 / native）** | VS Code `@vscode/ripgrep` + Remote native-modules 文档；`vscode-tree-sitter-wasm`；Cursor 稳定性文 + NAPI 检索边车公开材料；[napi-rs Electron](https://napi.rs/docs/more/integrations)；Zed 全 Rust 作**不可迁移反例** | TS/Electron 主体 + 可选边车；禁弃 Electron / 整仓多语言；摘记见 [`架构分层` §7.3](./DSH-IDE-架构分层.md) |

**强制规则：**

1. 里程碑开工清单必须含「外部源码对照摘记」；涉及 Host 插件时摘记须含 **DSH 官方源码/文档** 条目；无摘记不得定案。  
2. 对照目标为所有权与交互机制；禁止将 DSH 表面替换为 Cursor Chat 视觉/IA（§0.1a）。  
3. 关键结论写入该波次说明或本文修订。  
4. 无外部对照摘记而提交形态验收关闭 → 不合格。  
5. 破坏契约 §0.0（宿主不可用 / 他插件被改写或拖垮）→ 该波次验收关闭不合格，须先根治。

### 0.2 现状与目标对照

| 维度 | 现状 | 目标 |
|---|---|---|
| 集成关系 | DSH 产品表面以 Desktop 整页布局假设嵌入 AuxBar/标签 | 同一表面集合；布局根 = 宿主 Part/ViewPane/EditorPane 维度 |
| UI 栈 | ModuleLoader / slots / CanvasHost（既有） | 保持该栈；禁止平行替换 |
| 控制面可见失败 | 桥未就绪、工作区空、附加失败模式暴露 | `__DSH_IDE__` / inbox 失败模式收敛至可预期错误态 |
| 工作区身份 | `pushWorkspace` 与桥就绪竞态（G16） | `getWorkspace()` ≡ `folders[0]`（有 folder）；空窗保持清空（G13） |
| Agent | Host 能力可独立完备 | 能力不替代 M1–M3 交织验收关闭 |

```text
现状: Workbench事实 --(__DSH_IDE__/inbox)--> DSH表面(Desktop布局根)
目标: Workbench壳+事实 --(同一控制面)--> DSH表面(宿主盒布局根) --> DSH Host
禁止: Cursor Chat / stock ChatViewPane / 平行第二套会话UI 后流量切换
```

VS Code 源码用作 Cursor 交织机制的机制参照来源；对齐项为身份同步、宿主几何、附加通路，**不是** Cursor Chat 视觉与信息架构。

### 0.3 硬约束

| 约束 | 规范 |
|---|---|
| 唯一 Agent 运行时 | 仅 DSH Host；禁止 IDE 侧 harness / ChatService |
| 表面连续性 | 既有页面与插件槽不断路；禁止替换为 Cursor/stock Chat；一体化适配必须执行（非视觉冻结） |
| 对话挂载 | 仅 CanvasHost：`dsh.toggleChat` → `DshChatViewPane`；stock Chat PEEL |
| 工作区 | 一窗一 `folders[0]`；对齐 Cursor IDE；不对齐 Cursor Agents / Desktop 多工作区台 |
| 壳所有权 | Explorer / Editor / Terminal / Diff / Browser = IDE；禁止 Rightbar Files/Terminal/预览/changes-review |
| 改造范围 | 既有 DSH 表面与插件化能力上的根因重构；分层可重划并回写文档；禁止平行流量切换 |
| 根因非缺陷掩盖 | 禁止 workbench overflow 遏制 CSS、一次性 Part 加宽、单点伪适配 |
| 外部对照 | 遵守 §0.1c（含 DSH 官方源码/文档） |
| 宿主兼容 / 隔离 / 防冲突 | 契约 **§0.0**：加性插件；不破坏 Desktop；不破坏其他插件；实例隔离与可逆 unload |
| 产品秉持 | 契约 **§0.0**：无伤 · 高性能 · 低占用 · 体积小 · 操作舒适 · token/上下文占用小（与底线同级） |
| 安装可移植 | 契约 **§0.0** P1–P4 · **WI-042 包内携带**（tgz 内含 IDE app；**Harness 借用优先**含 Electron 不限；持续压体积）· WI-012 跟进切 tgz |
| 优化与缺陷 | 每波次含工程优化与相关缺陷根治 |
| Desktop 隔离 | 非 IDE 壳保持多 workspace / Files / Terminal；IDE 分支不得污染 Desktop |
| 验收关闭流程 | 可演示 + 复杂度收敛 → `dsh:quality`（含共存/隔离探针）→ **DSH Computer Use** 真机验收 →（用户要求时）推 main → 下一波 |

### 0.4 非目标

- 上游 microsoft/vscode 合入  
- stock Inline Chat / Quick Chat / Chat 编辑器作为产品主路径  
- 将 DSH 会话/设置/工具 rightbar **替换**为 Cursor Chat 视觉/IA（深度适配 ≠ 替换）  
- 废弃既有挂载路径并平行新建会话/设置 UI 后流量切换  
- IDE 内第二套文件树；人终端与 agent shell 共执行  
- 未完成 M3 即开展 Checkpoint / 云 Agent 产品面（属 M6）  
- 禁用 DSH 包/工具以消冲突  
- 改写/禁用其他插件 patch 或磁盘树以「解决」共存  
- 以 overflow / 伪适配伪称形态验收关闭  
- 重构后概念或路径增多；架构文档与代码不一致  
- 形态验收关闭通过而已知缺陷未根治  
- 无 §0.1c 外部源码对照摘记（含 DSH 官方对照）而定案或验收关闭  
- 违反契约 §0.0 仍宣称里程碑关闭  

---

## 1. 机制对照（Cursor IDE × DSH-IDE）

| 维度 | Cursor IDE | DSH-IDE 现状 | 收口 |
|---|---|---|---|
| 集成模型 | 工作台内 first-class AI 表面 | DSH 表面经 CanvasHost 投影 | 保留 DSH 表面；M2 宿主盒布局 |
| UI 栈 | 第一方 Chat chrome | ModuleLoader/slots → ViewPane | 保持插件化树；禁止视觉/IA 替换 |
| 产品表面 | Cursor Chat IA/像素 | Sessions / Conversation / Settings / 工具标签 | 表面连续；改布局与附加通路 |
| 工作区身份 | Open Folder ≡ 会话项目 | `pushWorkspace` 竞态工作区未绑定占位态 | **M1 / G16** |
| 显式附加 | DnD / `@` / attachment 同源 | Chip API + 选区 `attachSelection`；**G17**：插件认 IDE MIME→Chip（缺 CU 验收）；非选区弱 | **M3** |
| Agent | 产品内运行时 | Host + inbox / `__DSH_IDE__` | 保持；**M4** 加深 |
| 布局 | 侧栏宿主盒约束 | Desktop 整页假设 + embedded 片段 | **M2 / G14** |
| 改码交付 | Apply/Diff 同产品流 | `runCommand` → Diff/Editor | M3–M4 |

**交织验收关闭主条件 = M1 ∧ M2 ∧ M3。** M4/M6 为能力补强，不替代交织验收关闭。

---

## 2. 里程碑 M0–M6

验收关闭条件：**代码与文档同轨 + `pnpm run dsh:quality` + 真机验收（DSH Computer Use；质量纲领 §3.2）+ §0.1c 对照摘记**。未满足不得宣称完成；禁止多波次未验收堆积。

### M0 — 程序与文档基线 · **已完成 2026-12-10**

| | |
|---|---|
| 交付 | 本文；docs 收敛（能力台账、架构合并）；交叉引用 |
| 验收关闭 | 权威冲突可裁决；程序顺序以本节为准；G 表仅在耦合 §8；§0.1a 边界已固化 |

### M1 — 工作区身份同步 · **G16** · **已验收关闭（2026-12-10）**

| | |
|---|---|
| 目标 | 存在 `folders[0]` 时，`getWorkspace()` 与 Conversation/Sessions 作用域立即一致；禁止 Explorer 有根而 Conversation 处于工作区未绑定占位态 |
| 改动点 | `services/dshSurface`：`pushWorkspace` 桥缺失时短轮询补推（对称 `warmAttachReady`）；offline chrome 在 native mount 前 dispose（单 `#root`）；`catalog/client.js` **eager workspace face**（`focus`/`setWorkspace`/`getWorkspace`，不依赖 Cordis apply）；`ConversationContent` 订阅 `dsh-ide:workspace`；§0.1c 摘记 [`.build/refactor/m1-g16-source-review.md`](../.build/refactor/m1-g16-source-review.md) |
| 验收 | 探针：`probe-attach-p1-gaps` / `probe-g16-workspace-push` / lifecycle eager-face；**G13 不回退**；`dsh:quality` 82 probes；Computer Use CDP：`getWorkspace()≡folders[0]`、Hero 芯片、无「Open a folder…」 |

### M2 — 宿主盒布局根 · **G14** · 代码根因已拆 · 验收待关 · 表面连续

| | |
|---|---|
| 目标 | CanvasHost / Settings portal / 工具 rightbar 上全部 DSH 表面：布局根 = 宿主维度；一体化与视觉质量验收达标；产品身份仍为 DSH |
| 改动点 | compose-shell 几何（**去掉伪造 `viewportWidth≥1200`**，**IDE-DEF-03** 已拆）；Settings `.embedded` **min-width:720→0**（**IDE-DEF-02** 已拆）；画布 `contain:strict→layout`（**IDE-DEF-01** 已拆）；余：密度/折列、`dshChatViewPane.layout`、契约 §0.3 全表面 CU |
| 表面连续 | 产品路径不断；禁止平行视觉/IA 替换；Sessions/Conversation/Settings/工具标签均可改至 CU 通过 |
| 禁止 | 平行 UI 流量切换；workbench overflow 遏制；仅加宽 AuxBar；整窗 `@media` 伪称 Part 响应；以表面连续性拒绝适配；布局概念数增加 |
| 验收 | `dsh:audit-adaptive` **6/6** + `dsh:audit-settings` **12/12**（2026-12-11）；Settings 窄宽内滚；**整项 G14 仍待 DSH Computer Use 视觉关闭** |
| 静态门 | `dsh:quality` 82 probes（含 G17 drop 适配器沙箱 `document.addEventListener`） |

### M3 — 显式附加通路 · **G17 → G2/G3 → G12 → G4** · 代码大部已落 · 验收待关

| 顺序 | 项 | 规范 |
|---|---|---|
| 1 | **G17** | Explorer drop → Composer **Reference Chip**（非路径展开）；禁 stock `ChatDragAndDrop`。适配器已落。**待解决（2026-12-11）**：**IDE-DEF-22** 双 Chip（MIME 全量合并+行号去重键 vs VS Code 互斥+URI 去重）；**IDE-DEF-23** 目录 kind/图标丢失；**IDE-DEF-24** 选区 Chip+Quote 规格待决。详表：[耦合 §3.0](./DSH-IDE-编辑器耦合.md) · [缺陷清单](./DSH-IDE-缺陷根因清单.md) |
| 2 | **G2/G3** | **代码已落（2026-12-11）**：诊断/Diff/终端 → `tryAtomicAttachSelection`；Diagnostics `L…` + `isActivatableIdeFilePath`。摘记 [`.build/refactor/m3-g2-g3-g4-source-review.md`](../.build/refactor/m3-g2-g3-g4-source-review.md)。**余 DSH Computer Use** |
| 3 | **G12** | busy/Goal 运行时验收（`queueAttach` 已实现）· **余 DSH Computer Use** |
| 4 | **G4** | **代码已落（2026-12-11）**：watermark / tipCatalog 改挂 `dsh.toggleChat`。**余 DSH Computer Use** |
| CU | | 拖放生成 Chip、无 `text/plain` 路径粘贴；`@`/Chip 可激活回跳；busy 态附加不丢弃；水印开门 |

**G17 外部对照摘记（§0.1c）：** VS Code Explorer → `fillEditorsDragData` → Chat 侧 `extractEditorsDropData`（CodeEditors **else** ResourceURLs + `ResourceMap` URI 去重）→ `ChatDragAndDrop`（editors 优先；目录 `INTERNAL_URI_LIST` + `stat.isDirectory`）→ attachment pill。本仓产品落点为 DSH Chip API + 插件 MIME 适配器，**不**复活 `chatDragAndDrop.ts`。适配器已拦路径展开后，须按同一互斥/URI 去重与 directory 探测收敛 **DEF-22/23**。选区附加与 MIME 拖放正交（**DEF-24** 规格）。  
**G2/G3/G4 摘记：** [`.build/refactor/m3-g2-g3-g4-source-review.md`](../.build/refactor/m3-g2-g3-g4-source-review.md)。

### M4 — 自动上下文与能力通道 · **G6** + 台账 §2–§3 · **部分完成**

| | |
|---|---|
| 目标 | 短事实自动上下文；IDE 事实按需；双方 HOST-TOOL + IDE-CAP（**R8 取消过滤**） |
| **能力通道（2026-12-11）** | 台账 §2–§3：HOST-TOOL / IDE-CAP / DROP；原 Host `ide_*` IDE-only → IDE-CAP；编排/确认/子 Agent 不收 |
| **DEF-34 共存** | 代码已落（不挂 IDE-CAP 进共享注册表；钩不 await inbox）· **余 DSH Computer Use** |
| **写后诊断** | 耦合 §4.3：按需 IDE-CAP；**禁**同回合 tool 回贴（WI-028） |
| **G6 Tab 多行** | **代码已落**：`allowMultiline`；探针 `probe-g6-tab-multiline` |
| 自动上下文 | **代码已落**（非阻塞 format；诊断不回贴） |
| 旁路 | 编辑器 AI 两槽 · [`编辑器耦合` §4](./DSH-IDE-编辑器耦合.md) |
| 验收关闭条件 | 台账通道与实现对齐；G6 可多行；DEF-34 / 窄宿主 DSH Computer Use 验收 |

### M5 — Accounts 手势 · **G15** · 待做

| | |
|---|---|
| 目标 | Activity Bar 账号头像手势符合契约 **§0.4** |
| 说明 | 不阻塞 M1–M4；可与 M4 尾并行；独立验收落盘 |

### M6 — 扩展产品面（远期）· 待做

| | |
|---|---|
| 范围 | Browser 人机 vs Host `browser-use`；Checkpoint / Plan / Computer Use 交织 |
| 纪律 | 优先 **HOST-EXTEND**；禁止插件伪第二 harness；不阻塞 M1–M5 交织验收关闭宣称 |

---

## 3. M ↔ G 映射

| 里程碑 | G / 其它 | 优先级 |
|---|---|---|
| M0 | 文档 | — |
| M1 | **G16** | P0 |
| M2 | **G14** | P0 |
| M3 | **G17**, G2, G3, G12, G4 | P0 |
| M4 | 台账 §2–§3 通道定案 + G6 + 自动上下文；DEF-34 余 CU；编辑器 AI 旁路 | P1 |
| M5 | **G15** | P2 |
| M6 | Browser / Checkpoint… | P3 |

实施顺序：`M0 → M1 → M2 → M3 → M4 → M5`；M6 不阻塞前序验收关闭。  
耦合 §8.3 与本表一致；能力清单见 [`给DSH补充能力`](./DSH-IDE-给DSH补充能力.md)。

---

## 4. 文档与代码地图

### 4.1 文档

| 文档 | 职责 |
|---|---|
| 本文 | 目标形态、M0–M6、§0.1a–c |
| [`缺陷根因清单`](./DSH-IDE-缺陷根因清单.md) | Runtime/壳/浮层 `IDE-DEF-*`（对照 Desktop；挂靠 M/G，不另立程序） |
| [控制面契约](./DSH-IDE-控制面契约.md) | 产品硬约束 |
| [给DSH补充能力](./DSH-IDE-给DSH补充能力.md) | 能力台账 §2–§3（HOST-TOOL / IDE-CAP / DROP） |
| [编辑器耦合 §8](./DSH-IDE-编辑器耦合.md) | 唯一 G 表 |
| [架构分层](./DSH-IDE-架构分层.md) | 磁盘房间 + CanvasHost（可重划） |
| [质量纲领](./DSH-IDE-质量纲领.md) | 绿线与真机验收 |
| [重构台账](./DSH-IDE-重构台账.md) | 插件工程债 |

### 4.2 代码落点

| 层 | 路径 | 波次 |
|---|---|---|
| 工作区身份 | `services/dshSurface`、`catalog/client.js`、`ui-workspace` | M1 |
| 布局（既有表面内） | `compose-shell`、conversation/settings/workspace slots、画布 CSS、hosts | M2 |
| 显式附加 | `contrib/dsh/browser/commands`、DnD、`dshCompose`、stubs | M3 |
| 上下文与 tool | `dsh-ide-plugin/agent/*`、capabilities、tool 模块（§2 落地前不存在）、`browser/ai` | M4 |
| Accounts | `dshAccount`、Accounts Activity | M5 |
| Host 扩展 | harness / 边界文档 | M6 |

**Runtime 加载 `dsh/client/*/lib`。** 修改 `src` 后必须重建对应 `lib` 再验收。

---

## 5. 禁止项

- stock Chat / Quick Chat / Chat 编辑器作为产品主路径；drop 接入 `ChatDragAndDrop`  
- 将 DSH 视图容器 / Conversation / Settings / 工具 rightbar **替换**为 Cursor Chat 视觉/IA，或平行 UI 流量切换（既有树内深度适配允许）  
- 以「不对齐 Cursor / 表面连续性」拒绝宿主盒布局适配 
- IDE 内恢复多 workspace 台或 Rightbar Files/Terminal  
- Desktop 大 `min-width` 与 IDE 画布几何并行争用  
- workbench overflow 遏制 CSS、一次性 Part 加宽、仅修 Conversation 即宣称 G14 关闭  
- 未过能力台账进表闸门注册模型 tool；平行 `read`/`edit`/`bash`/`lsp`  
- 人终端与 agent shell 共执行  
- 长期分支堆积未真机验收里程碑  
- 以「tool 数量增加」或「视觉近似 Cursor」替代 M1∧M2∧M3 验收关闭  
- 无 §0.1c 外部源码对照摘记而定案或验收关闭  

---

## 6. 成功判定

相对 Cursor IDE **交织机制**（非 Cursor Chat 视觉），下列全部成立：

1. **M1** 工作区身份同步  
2. **M2** 既有 DSH 表面在宿主盒内布局正确且视觉质量验收达标（表面可识别为 DSH）  
3. **M3** 拖放/附加/回跳通路完整  
4. **M4** 能力通道落地（HOST-TOOL / IDE-CAP）+ 按需 IDE 事实  
5. §0.3 硬约束未破坏（含表面连续性）  
6. 结构复杂度低于开干前（§0.1b）；相关缺陷已根治  

M5 补齐 chrome 手势；M6 为扩展能力。  
**「Cursor 交织对齐」最低宣称条件：M1 ∧ M2 ∧ M3 已验收关闭且真机验收通过**，且 M2 表面未被替换为 Cursor Chat，且该波次满足复杂度收敛与缺陷根治。

---

## 7. 修订

| 日期 | 说明 |
|---|---|
| 2026-12-10 | M0：程序 M0–M6；§0.1a–c；docs 收敛；术语表见 [`README.md`](./README.md) |
| 2026-12-10 | **M1/G16 验收关闭：** Surface 补推 + eager workspace face + chrome 单根；摘记 `.build/refactor/m1-g16-source-review.md`；`dsh:quality` 绿；CDP Computer Use `getWorkspace`≡`folders[0]` |
| 2026-12-10 | 壳层 IDE-DEF-20/21 关闭（浮层主题宿主 / Shell fixed-CB）；缺陷 SSOT [`缺陷根因清单`](./DSH-IDE-缺陷根因清单.md)；docs 枢纽收口 workbench 非产品权威 |
