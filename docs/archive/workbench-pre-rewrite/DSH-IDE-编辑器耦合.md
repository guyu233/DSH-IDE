> **历史归档（只读）**
>
> 本文是 Workbench 模块全量重写前的旧真源快照，导出自提交 `629d32b6^`（原文件于 `629d32b6` 从工作树删除）。
> 本文仅用于追溯与逐条对账，**不是现行约束**。现行真源：
> - [`docs/方案/20-Workbench模块全量重写方案.md`](../../方案/20-Workbench模块全量重写方案.md)
> - [`docs/笔记/重写决策台账.md`](../../笔记/重写决策台账.md)
>
> 对账状态与检测登记见 20 号方案「检测与核对登记册」。文中相对链接按导出时点保留，可能指向已迁移文档。
# DSH-IDE 编辑器 ↔ DSH 耦合

> 索引：[`README.md`](./README.md)。边界以 [`控制面契约`](./DSH-IDE-控制面契约.md) §0/§1 为准；落点见 [`架构分层`](./DSH-IDE-架构分层.md)；壳/浮层根因见 [`缺陷根因清单`](./DSH-IDE-缺陷根因清单.md)。
> 目标：编辑器事实面与 **既有** Conversation 共用单一控制面通路（Chip / Quote / 回跳 / 编辑器 AI）；禁止第二套 Chat、禁止 Cursor Chat 视觉/IA 替换、禁止废弃既有 DSH 表面后平行流量切换（形态重构程序 §0.1a）。
> 程序波次：[`形态重构-Cursor对齐`](./DSH-IDE-形态重构-Cursor对齐.md)（**本文 §8 = G 编号唯一主表**；实施顺序服从程序；**M1 已关闭**，下一主线 **M2→M5**）。
> **文风：** 可验证技术术语与可判定条件；禁止隐喻与口语化表述。

---

## 1. 所有权

| 真相 | 所有者 |
|---|---|
| 会话 / 模型 / 工具 / 审批 / Composer | **DSH** |
| Explorer / Editor / Terminal / Diff / Problems | **IDE** |
| Conversation 入口 | `dsh.toggleChat` → `revealDshProductChat` → CanvasHost |
| 禁止 | 第二 ChatService、stock Inline 产品面、IDE Agent harness |

---

## 2. 桥：`window.__DSH_IDE__`

安装：`dsh-ide-plugin/catalog/client.js`。类型：`services/dshSurface/common/dshClientBridge.ts`。
Attach：`contrib/dsh/browser/commands/dshCompose.ts`（`reveal` → `ensureAttachReady` → 选区优先 `attachSelection`）。

| API | 用途 |
|---|---|
| `addReferences` / `addFileReference` | Reference Chip（`#L` + label） |
| `attachSelection` | 原子 Chip+Quote（phase≠plain 拒绝；Quote 失败 undo） |
| `insertQuote` | Quote |
| `ensureAttachReady` / `canAttachReferences` / `getAttachBlocker` | 冷启动与失败码 |
| `complete` | 编辑器 AI（`onDelta`=累计文本） |
| `setWorkspace` / `getWorkspace` | `folders[0]`；`''`/`null` 清空 |
| `runCommand` / `hasCommand` / `focus` | 人机 `dsh.ide.*`、聚焦 Composer |
| `compose` / `composeAndSubmit` | 纯文本回退路径（非主路径） |

---

## 3. 显式附加

| 手势 | 落点 |
|---|---|
| Add File/Folder | Chip；路径绝对化 |
| Composer **+ → 文件** / OS `Files` 落盘 / 文档级粘贴文件 | Desktop：`__DSH_HOST_PATHS__`→路径 Chip；**IDE 缺桥→误上传并可能塌陷表面**（**IDE-DEF-25** 同根三手势；放大器 **IDE-DEF-31**；与 G17 拖放正交） |
| Add Selection / 浮条 / 打开 Conversation 带选区 | `attachSelection` |
| Search「Add to DSH」 | match → 选区/文件路径 |
| **Explorer / 编辑器 → Composer 拖放** | Reference Chip（**G17**）；见 §3.0 |
| Diagnostics / Diff / Terminal | Chip（可选）+ Quote；**非原子 → G2**；回跳 → **G3** |

浮条：`dshSelectionAffordance` → `dsh.sendSelection`。

### 3.0 Explorer / 编辑器拖放 → Composer Chip（G17 · M3）

#### 要求

| 项 | 可判定条件 |
|---|---|
| 观感 | 从 stock Explorer（及可选编辑器资源）拖入 Conversation Composer 后，输入框出现 **Reference Chip**（可点 pill），**不是** `text/plain` 绝对路径展开 |
| 发送后 | Agent / 历史消息中同引用可渲染为可激活文件引用；点击 → `openIdeFile` → `dsh.ide.openFile`（可带 `#L`） |
| 选区显式附加 | 菜单 / 浮条 / Ctrl+L（有选区）/ Ctrl+Shift+L → `attachSelection`（Chip+Quote）；与拖放正交，**不**依赖 stock「Add to Chat」 |
| busy | Composer `busy`/`claimed` 时不静默丢弃；走 `queueAttach` |
| 禁止 | 接入 stock `ChatDragAndDrop` / `ChatAttachmentModel` / `FileAttachmentWidget`；第二 Chat 输入栈；用路径字符串冒充结构化引用 |

#### 根因

| 层 | 行为 |
|---|---|
| workbench 拖源 | Explorer `onDragStart` → `fillEditorsDragData` 写入 `CodeEditors` / `ResourceURLs` / `application/vnd.code.uri-list` / `CodeFiles`，并附带 `text/plain` 路径 |
| DSH `ui-attachment` | 仅认浏览器 `Files` / `FILE_DRAG_TOKEN`（Desktop OS 落盘）；**不认**上述 IDE MIME |
| 同文档挂载 | CanvasHost 与 Explorer 同窗同文档；无插件截获时，Lexical `contenteditable` 吃到 `text/plain` → 路径展开 |

#### 方案（Host 插件适配器 · 已定案）

不改造 DSH 去“学会” IDE MIME，也不接 stock Chat DnD。在 **同文档** 的 Host 插件 `dsh-ide-plugin/catalog/client.js` 安装 capture 阶段适配器 `installIdeMimeDropAdapter`：

1. `dragover` / `drop`（capture）检测 IDE MIME（上表四种；**不**抢纯 OS `Files`，留给 Desktop `ui-attachment`）。
2. 作用域：仅 Conversation Composer 表面（`[data-conversation-content|region]`、`[data-composer-card|seat|input|dock]`），避免干扰 Explorer 内部拖放。
3. `preventDefault` + `stopPropagation`，阻断 Lexical 路径粘贴。
4. 解析 URI / 路径 / 可选 `#L` 或 `options.selection` → `__DSH_IDE__.addFileReference`；失败且 blocker 为 busy/claimed → `queueAttach`（无正文时仅 Chip）。
5. Chip / 历史激活仍走既有 `ui-reference` → `openIdeFile`。

对照源（机制 only）：VS Code `fillEditorsDragData`、`extractEditorsDropData`、Chat DnD 的 MIME 约定；产品 UI 仍为 DSH Reference Chip。

| 状态 | 说明 |
|---|---|
| 代码 | `catalog/client.js`：`IDE_DND_MIME` / `extractIdeDropReferences` / `installIdeMimeDropAdapter`（随 `installBridge` 装拆） |
| 静态探针 | `probe-attach-p1-gaps` 钉住 MIME 常量、capture `drop`、Composer 作用域、禁 `ChatDragAndDrop` |
| 路径展开 | 适配器已拦 `text/plain`；**余 CU 回归** |
| **Chip 质量 · 待解决** | 见下表；跟踪 **IDE-DEF-22/23/24**（[`缺陷根因清单`](./DSH-IDE-缺陷根因清单.md)） |

#### G17 适配器已落 · Chip 质量缺口（**待解决 · 2026-12-11 源码对照钉死**）

对照 VS Code Chat（本仓 stock，**机制 only，禁接产品 UI**）：

| 轴 | VS Code（`extractEditorsDropData` + `ChatDragAndDrop.resolveAttachmentsFromDragEvent`） | DSH-IDE 桥（现状） |
|---|---|---|
| 多 MIME | CodeEditors **有则独占**，否则 ResourceURLs；再 `ResourceMap` **按 URI 去重**；editors 非空即 return，目录才读 `INTERNAL_URI_LIST` | `extractIdeDropReferences` **全量合并**各 MIME；去重键 `path\|lineStart\|lineEnd\|kind` |
| 目录 | `fileService.stat` → `kind: directory \| file` | `endsWith('/')` 猜目录；`normalizeFsPath` **剥尾 `/`**；Explorer URI 无尾 `/` → **必标成 file** |
| 选区 | 一个带 range 的 attachment pill | `attachSelection` = **文件 Chip + Quote**（契约写死） |
| 图标 | 主题 file/folder | DSH `ReferenceIcon` 仅 file/folder/session；错标后全变 file 标 |

| ID | 症状 | 根因（确定） | 状态 |
|---|---|---|---|
| **IDE-DEF-22** | 拖一个文件/文件夹 → **两个**相同 Chip | CodeEditors（可带行号）与 ResourceURLs（无行号）合并后去重键分裂 | **待解决 · 代码未关** |
| **IDE-DEF-23** | 文件夹与文件同一 logo；无目录外观 | 目录 kind 丢失（上表）；busy `queueAttach` 硬编码 `kind:'file'` 放大 | **待解决 · 代码未关** |
| **IDE-DEF-24** | 选区添加时前面多一个文件 Chip | `attachSelection` 故意 Chip+Quote；非双 MIME | **待解决 · 规格未决**（保留 / Quote-only / 可选） |

根治顺序（固定）：**DEF-22 去重对齐 VS Code** → **DEF-23 保留/探测 directory** → **DEF-24 产品定案** → CU 真机验收。禁止接 `ChatDragAndDrop` 冒充关闭。探针缺口见缺陷清单 **IDE-DEF-32**。

### 3.1 Mention 与回跳

写入 `#L12` / `#L12-L18`；解析 `lineRangeFromMention` 优先；打开 `openIdeFile`（可 `endLine`）。

### 3.2 Add to DSH：基线 vs 缺口

| | |
|---|---|
| **已修（plain）** | `ensureAttachReady` 要真 `canInsertReferences()`；blocker 专用 toast（`busy`/`claimed`/`blocked`/…）；busy 短重试；空 Lexical 补 paragraph。改 catalog 后需重载 IDE。 |
| **G12 排队已落地** | `queueAttach` 单槽（约 2 分钟，phase=plain 自动插入）+ busy/claimed 专用文案已在桥与 `dshCompose`。 |
| **G12 还欠** | 真机 busy / Ongoing Goal 验收；Goal/`composerBlock` 体验仍可能差。 |
| 相关 | G1 claimed 排队已落（余 CU）；G2/G3 非选区。 |

---

## 4. 编辑器 AI

`services/dshEditorAi` + `contrib/dsh/browser/ai/*` + `dshSessionAi`。只走 `complete`（`ctx.llm`，无 tools）。**不是**第二套 ChatService / Agent loop；密钥仍在 Host。

| 能力 | `kind` | 实现 |
|---|---|---|
| Tab 补全 | `tab` | FIM + 累计 `onDelta` + 早退 + `versionId` |
| Inline Edit | `inlineEdit` | PeekView + EmbeddedDiff |
| Fix with DSH | `inlineEdit` | 同 Inline Edit 生成面（不另开第三套 UI） |
| 终端 NL | `inlineEdit` | `complete` → `sendText(..., false)` |

### 4.1 模型路由（独立设置两槽）

| 项 | 约定 |
|---|---|
| 持久化 | `GET/POST /dsh-ide/editor-ai` → `$DSH_HOME/dsh-ide-editor-ai.json`；槽形状 `{ provider, model, reasoningEffort? }` |
| 设置 UI | DSH Settings → **DSH-IDE** 栏：Tab / Inline Edit 各一行模型 + 思考强度（目录来自 lazy `ctx.llm.listProviders` / `listModels`） |
| 缺省 | 目录**首个**可用模型 + 该模型 `reasoning.efforts` **最低档**（无枚举则不传 effort）；首次成功 resolve 可惰性写回 |
| 禁止 | 读会话 `modelSelection`；IDE 自管密钥；无 `provider`/`model` 的 silent 回退 |

### 4.2 状态（2026-12-11）

| 面 | 状态 |
|---|---|
| 代码（plugin peer + catalog resolve/UI + IDE `kind` 透传 + 离线探针） | **已落地**（`dsh:probe-plugin` 绿）；**未关运行时根因**：[`IDE-DEF-27`](./DSH-IDE-缺陷根因清单.md)（GET 失败→catalog-default **覆盖**已存槽）、[`IDE-DEF-30`](./DSH-IDE-缺陷根因清单.md)（`isAvailable` 只看 `complete` 函数在场，无视 nested `llm`） |
| Host 插件同步进 Desktop profile | **磁盘已就绪**（`link:D:/DSH-IDE/dsh-ide-plugin` + freshness 绿）；**Settings 两槽可见须 Host 重 apply / 重启** |
| CU：无会话 Tab / Inline Edit；两槽各自生效；Fix / 终端 NL 跟 Inline；无 activation 回归 | **未做完** |
| **G6** Tab 多行 | **代码已落（2026-12-11）**：`dsh.editor.tabCompletion.allowMultiline`（默认 false；开则允许多行 ghost） |

### 4.3 写后诊断 · 产品定案（2026-12-11 · 用户）

**选择：对齐 VS Code Copilot / Cursor Agent——按需读 Problems，禁止写工具同回合自动回贴。**

| 对照 | 做法 |
|---|---|
| **VS Code Copilot Agent** | 模型按需调 `get_errors`（读与 Problems 同一套诊断）；工具说明含「改完后校验」；**不是** `write`/`edit` 返回值里硬贴 |
| **Cursor Agent** | 读 Problems 同源 lint；改后检查/Iterate on Lints 为**另一步**；**不是**写工具结果自动附带 |
| **DSH-IDE（本定案）** | 同左：Problems 只经 **按需 IDE-CAP** `ide.diagnostics` 进入模型（**不**进 Host tool · 台账 §3.2） |

| 规则 | 成立 |
|---|---|
| **禁止** | 旧 G7：把 `[IDE] …` / Problems 片段**自动**追加进同回合 `write`/`edit`/`apply_patch` 的 tool result（会阻塞共享 Agent → Desktop，且偏离 VS Code/Cursor） |
| **允许** | `ide.format` Silent **fire-and-forget**（不 await、不堵 Desktop；契约 §0.0） |
| **允许** | `ide.diagnostics` 仍可后台请求（settling），但**结果不消费进同回合 tool result** |
| **目标（能力台账 §3.2）** | Problems = **IDE-CAP** `ide.diagnostics`（按需）；**不**进 Host tool |

登记册：**WI-028 已关闭**。**通道定案（2026-12-11）：** 取消 Host tool 过滤；需 IDE → IDE-CAP；双方可用 → HOST-TOOL；编排/确认/子 Agent 不收（台账 §2–§3）。

---

## 5. 自动上下文与工具

| 层 | 路径 |
|---|---|
| 自动上下文 | `agent/auto-context.mjs` → inbox `ide.context`（短事实）；写后 format **非阻塞**；诊断**不**同回合回贴（§4.3 定案） |
| Host 模型 tool | 台账 §3.1 HOST-TOOL（双方；无过滤）；共享注册表暂未挂（DEF-34） |
| IDE-CAP | 台账 §3.2：diagnostics / buffers / Diff / Testing / Search / 人终端 / Tasks / `runCommand`… |
| 人机 | `runCommand` → `dsh.ide.*`（与 inbox handlers 共用） |

短事实进 systemPrompt；全文/选区只走显式附加。通道余量见能力台账 §3 + 形态重构 M 波次。

---

## 6. 冷启动与工作区身份

| 步骤 | 现状 |
|---|---|
| `pushWorkspace` | 有 `folders[0]` → `setWorkspace(path)`；**无 folder → `setWorkspace('')`**；桥晚到短轮询补推（**G16 已关闭**） |
| `warmAttachReady` | **无 `folders[0]` 则跳过**；桥晚到有短轮询。**已知竞态（IDE-DEF-26）**：`setState(Ready)` 内 warm **先于** `pushWorkspace`；`ensureAttachReady` 一次性 open 可能在 path 仍 null 时烧尽 |
| `ensureEditableSession` / `pickWorkspaceForIde` | **禁止**无 path 时 `openWorkspace(items[0])`（已落地） |
| 侧栏投影（`WorkspaceBrowser` **src**） | 有 path 则 scope；IDE 空 path → `[]`；藏 Add；默认 flat |
| 主视图 restore（`navigation` **src**） | `ideBlocksHostRestore()`：空窗不清 Host last-used |

**运行时注意：** `dsh/client/*/lib` 才是 ModuleLoader 加载面。`ui-workspace` 的 empty-shell / `ideBlocksHostRestore` 已在 **src 与 lib**（2026-12-09 重建，`probe-attach-p1-gaps` 同时校验两侧）。

打开 Conversation：有选区 → 原子 attach；否则活动文件 Chip。

---

## 7. 已落地（勿当缺口重做）

### 7.1 附加与回跳

选区原子 Chip+Quote、`#L`、plain 空框+blocker toast、toggle/Search Add to DSH、选区路径打开带行。

### 7.2 IDE / 插件空 folder 闸（含 G13）

`setWorkspace` 可清空；warm 跳过空窗；catalog 不选 `items[0]`。侧栏投影与藏 Add；`ideBlocksHostRestore`。**G13 空窗 CDP 已关**（2026-12-10）。

### 7.3 编辑器 AI / 写后

累计 `onDelta`、Peek+Diff、Silent format、失败可见 notices；**两槽模型路由代码已落**（§4.1；**验收未关**见 §4.2）。

### 7.4 入口

唯一 `dsh.toggleChat`；人机 `dsh.ide.*`；禁第二 ChatService。

### 7.5 busy 排队（G12 代码面）

`queueAttach` / `getQueuedAttach`（catalog 桥）+ `dshCompose` busy/claimed 入队。**余真机验收**，见 §8 G12。

---

## 8. 未关闭缺口

### 8.1 P1

| ID | 缺口 | 现状 | 根治 |
|---|---|---|---|
| **G16** | **已开 folder 但工作区未绑定** · **程序 M1** | 根因：`pushWorkspace` 桥未装即 return；Conversation 曾一次性读 `getWorkspace()`；Cordis apply 可能永不装全桥；offline+native 双 `#root` | **已关闭（2026-12-10）。** Surface 短轮询补推 + chrome 单根；catalog eager workspace face（`focus`/`setWorkspace`/`getWorkspace`）；Conversation 订 `dsh-ide:workspace`；`dsh:quality` + CDP Computer Use 通过 |
| **G15** | **Accounts 头像手势** · **程序 M5** | **代码已落（2026-12-11）**：单击 `dsh://open`；右键仅 Settings+AccountsContext；悬浮姓名；喷水 | **余** CU 真机验收 |
| **G14** | **IDE 内全量 DSH 页面未按宿主盒适配** · **程序 M2** | Desktop 整页布局假设；**真机：Settings→Account 右侧裁切**；含仅跟整窗、不跟 Part/ViewPane/EditorPane 的伪适配。邻域运行时：**IDE-DEF-29**（Settings 切后台后 host 仍挂、ensure 不 reveal） | 契约 **§0.3** + 架构 §5：**每一页**随 Part/View/标签盒适配并验收；禁只测外框宽；通过后质量纲领 §3.1 推主分支；并关 DEF-29 |
| **G13** | **空窗仍加载 Host 工作区/会话** | IDE/catalog 闸 + `ui-workspace` src/lib 对齐 + **空窗 CDP/运行时验收通过（2026-12-10）** | 已关闭（回归由 `probe-attach-p1-gaps` 钉住） |
| **G12** | **Goal/busy Add to DSH** · **程序 M3** | `queueAttach` 单槽 + busy/claimed 文案已落地（探针 `probe-attach-p1-gaps`） | **余**：真机 busy / Goal 验收 |
| **G17** | **Explorer/选区拖放 → Composer Chip** · **程序 M3** | 路径展开根因已拆（适配器）。**Chip 质量待解决**：双 Chip（**IDE-DEF-22**）、目录 kind/图标（**IDE-DEF-23**）、选区 Chip+Quote 规格（**IDE-DEF-24**）。详表 §3.0。禁 stock `ChatDragAndDrop` | **适配器已落 · DEF-22/23 代码未关 · DEF-24 规格未决**；余 CU |
| G2 | Diagnostics/Diff/Terminal 非原子 · **M3** | **代码已落（2026-12-11）**：`tryAtomicAttachSelection`；有 path 走 `attachSelection`（phase/undo/queue） | **余** CU（诊断附加无孤儿 Chip） |
| G3 | 非选区 Quote 回跳 · **M3** | **代码已落（2026-12-11）**：Diagnostics `detail: L…` + chip 行号；`QuotePreview.isActivatableIdeFilePath`（须重建 ui-primitives lib） | **余** CU（诊断可回跳；Diff/Terminal 不可误点） |
| G4 | stock Chat 残留 · **M3** | **代码已落（2026-12-11）**：watermark + `tip.planMode` 改挂 `dsh.toggleChat`；禁 Action2 `chat.open` 桥 | **余** CU（空编辑器水印开门） |
| G5 | 探针不足 | busy/claimed 等有静态覆盖；**空窗运行时 / Goal / named-quote / DnD** 不足 | 补 lib/运行时门（含 G17）；随各 M 波次加钉 |
| G1 | claimed 自动恢复（可选） | **代码已落（2026-12-11）**：`claimed` 走 `queueAttach` + 专用 toast；删 / chip 后自动插入 | 余 CU 真机验收 |

### 8.2 P2

| ID | 缺口 | 根治 |
|---|---|---|
| G6 | Tab 仅单行 · **程序 M4** | **代码已落（2026-12-11）**：`dsh.editor.tabCompletion.allowMultiline` · **余 CU 真机验收** |
| G8 | workspace rename/delete 菜单 | **代码已落（2026-12-11）**：`isDshIdeShell()` 下 rename/delete 返回空（保留 session rename） |
| G9 | 慢启动泛化 warn | **代码已落（2026-12-11）**：`connection.state.phase !== 'live'` 优先于无会话文案 | 余 CU 真机验收 |
| G10 | inbox 延迟 | 边界可接受 |
| G11 | 全文不进自动上下文 | 设计保持 |

### 8.3 顺序（= 形态重构程序 M 波次）

程序权威：[`形态重构-Cursor对齐` §2–§3](./DSH-IDE-形态重构-Cursor对齐.md)。本表 G 展开：

1. **M1 · G16** — **已关闭**（与空窗 G13 对偶）
2. **M2 · G14**（宿主盒布局根适配；DEF-02/03；canvas CB 见 DEF-01）
3. **M3 · G17** → G2 → G3 → **G12** 真机验收 → G4（显式附加通路）
4. **M4 ·** §2 + **G6** **代码已关**；自动上下文代码已落；余 **CU** + 编辑器 AI 两槽 **CU**（§4.2）
5. **M5 · G15** 代码已落 · **余 CU 真机验收**
6. **G8** 代码已落；G5 随波次；**G1/G9 代码已落**；DEF-07/08/09 代码已落；余 CU见 [`缺陷根因清单`](./DSH-IDE-缺陷根因清单.md)
7. **M6** 远期（Browser/Checkpoint…）不阻塞上列验收关闭

标尺与程序：[形态重构程序](./DSH-IDE-形态重构-Cursor对齐.md)。**交织宣称最低条件：M1 ∧ M2 ∧ M3**（M1 已满足）。

---

## 9. 成熟度

| 维度 | 已落地 | 未关闭 |
|---|---|---|
| **目标形态（容器原生集成）** | M0–M1；CanvasHost 挂载路径正确；浮层主题宿主接线（IDE-DEF-20/21） | **M2–M5**；交织验收未达 Cursor IDE 机制标尺 |
| 结构化引用 | 选区原子 + `#L`；plain toast；`queueAttach`；**G17 MIME→Chip**；**G2 原子 named-quote** | **IDE-DEF-22/23 代码待改**；**DEF-24 规格**；G12/G17 余 CU（M3） |
| 空窗 / 工作区 | IDE/catalog 闸；侧栏；**G13 / G16 已关闭** | G8 |
| **宿主盒布局** | CanvasHost / embedded 片段 / pane sash / Settings 横滚 | **G14**（M2）容器根 + 视觉质量验收；DEF-02/03 |
| **Accounts 头像** | 头像投影 / 右键含 Settings | **G15**（M5） |
| 冷启动 attach | 真 canInsert + warm（有 folder）；eager workspace face | G9；全桥 settle（IDE-DEF-05） |
| 编辑器 AI / 写后 | Tab / Peek / 两槽 / **G6 allowMultiline** | **IDE-DEF-27**（GET 失败覆盖槽）· **IDE-DEF-30**（`isAvailable`≠llm）· 两槽 Settings 可见（Host 重 apply）+ 余 CU（§4.2） |
| 回跳 / 入口 | 选区路径；Diagnostics `L…`；`dsh.toggleChat` 水印/tip | **G3/G4 CU**（M3） |
| **Cursor 机制标尺** | 单 folder、Chip、人机 Diff、程序；M1 已关 | **M2 ∧ M3** 验收关闭前不得宣称交织对齐 |
| Runtime/壳缺陷 | 见 [`缺陷根因清单`](./DSH-IDE-缺陷根因清单.md) | **P0 DEF-22/23/25**；**P1 DEF-26/27/29/30**；**P2 DEF-31/32/33**；余 CU DEF-04/06–09 等 |

---

## 10. 代码地图

| 区域 | 路径 |
|---|---|
| Host 桥 / G17 MIME 适配器 / 编辑器 AI resolve+设置 UI | `dsh-ide-plugin/catalog/client.js`（`installIdeMimeDropAdapter`；`resolveEditorAiRoute`；`DshEditorAiSettingsRow`） |
| 编辑器 AI 槽持久化 | `dsh-ide-plugin/peer/editor-ai-store.mjs` + `editor-ai-routes.mjs`（`SESSION_PATHS.editorAi`） |
| Agent | `dsh-ide-plugin/agent/` |
| Surface / `pushWorkspace` 竞态 | `services/dshSurface/`（**G16**） |
| 账号投影 / 误用的 openDesktop | `services/dshAccount/`（**G15**） |
| Accounts 头像 chrome | `browser/parts/globalCompositeBar.ts` → `AccountsActivityActionViewItem`（**G15**） |
| Attach / 命令 | `contrib/dsh/browser/commands/` |
| AI 浮条 / Tab / Inline Edit | `contrib/dsh/browser/ai/`（`kind` → `IDshEditorAiService`） |
| 编辑器 AI 门面 | `services/dshEditorAi/` + `dshClientBridge.complete` |
| 能力 | `contrib/dsh/browser/capabilities/` |
| Client（**src 改完须建 lib**） | `dsh/client/ui-workspace`、`ui-reference`、`ui-primitives` |

| 探针 | 已覆盖 | 待补 |
|---|---|---|
| `probe-attach-depth` / `-p1-gaps` | `#L`、attach、busy/claimed、空窗闸、`queueAttach`、G13；**G17 MIME 适配器静态面** | Goal **真机**；**G17 余 CU**（drop→Chip、无路径展开） |
| `probe-g16-workspace-push` / lifecycle eager-face | G16 补推 / eager face 残留 | 全桥 settle 可观测（IDE-DEF-05） |
| `probe-auto-context-visibility` | 写后非阻塞 / skip 轨迹 | DEF-34 |
| `probe-desktop-ide-coexistence` | 共享注册表无 `ide_*`；工具钩不 await inbox | DEF-34 |
| `probe-client-runtime` / `probe-ide-tools-contract` | 桥面 / `ide_*` 零注册 | dirty 运行时扇出；§2 实现后改钉 |
| `probe-attach-p1-gaps`（扩） | G2 原子 named-quote；G3 path/`L…`；G4 `dsh.toggleChat`；G1/G9；DEF-07/08/09 | G17/G2/G3/G4/G12 **余 CU** |
