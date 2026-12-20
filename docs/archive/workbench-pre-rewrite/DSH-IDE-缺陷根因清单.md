> **历史归档（只读）**
>
> 本文是 Workbench 模块全量重写前的旧真源快照，导出自提交 `629d32b6^`（原文件于 `629d32b6` 从工作树删除）。
> 本文仅用于追溯与逐条对账，**不是现行约束**。现行真源：
> - [`docs/方案/20-Workbench模块全量重写方案.md`](../../方案/20-Workbench模块全量重写方案.md)
> - [`docs/笔记/重写决策台账.md`](../../笔记/重写决策台账.md)
>
> 对账状态与检测登记见 20 号方案「检测与核对登记册」。文中相对链接按导出时点保留，可能指向已迁移文档。
# DSH-IDE 缺陷根因清单（对照 DSH Desktop 源码）

> 索引：[`README.md`](./README.md)。**开关状态**以 [`known-issues`](./known-issues.md) 为准。  
> **地位：** IDE 壳 / Runtime / 官方 client 嵌入路径上的**缺陷根因 SSOT**（`IDE-DEF-*`）。  
> **不是** G 主表（→ [`编辑器耦合` §8](./DSH-IDE-编辑器耦合.md)）；**不是** M 主表（→ [`形态重构`](./DSH-IDE-形态重构-Cursor对齐.md)）；**不是**插件工程债（→ [`重构台账`](./DSH-IDE-重构台账.md)）。
> 对照基准：仓库内 `dsh/client/**`（Desktop 官方表面）+ 本仓 IDE 壳（`services/dshShell` / `dshSurface` / `contrib/dsh`）+ 已装第三方（profile `@michengai/*`）。
> **文风：** 可验证技术术语与可判定条件；禁止隐喻与口语化表述。
> **基线日期：** 2026-12-10（含浮层/Shell CB 热修后的复盘）。
> **复盘增补：** 2026-12-11 — 路径桥手势扩展、warmAttach 竞态、编辑器 AI 两槽、Settings 宿主、放大器与否决项入库（DEF-26–33）；**DEF-34** Desktop 发消息卡住（Host Agent ↔ IDE inbox 耦合）。

## 0. 用法

| 规则 | 说明 |
|---|---|
| 编号 | `IDE-DEF-NN`；关闭后保留行，状态改「已关闭」并写证据 |
| 与 G/M | 若缺陷**就是**某 G，本表只交叉引用，不另开平行叙事 |
| 与插件台账 | Host 插件补丁/死代码 → 重构台账；本表只记产品运行时根因 |
| 验收 | 关闭须：根治代码 +（能静态钉则）probe + 真机验收（当前：**DSH Computer Use**；质量纲领 §3.2；通道阻塞见 **WI-049**）按项适用 |
| 同根多手势 | 同一技术根因的多入口写在**一行**或「同根」交叉引用，禁止平行编号拆症状 |

### Desktop vs IDE（对照轴）

| 轴 | DSH Desktop | DSH-IDE |
|---|---|---|
| 主题宿主 | `document.body` + `html[data-platform]` | 仅 `__DSH_IDE_THEME__.getRoots()`；body **无** token |
| 浮层挂载 | 多落到 body（body 即主题根） | 必须落到 `getFloatingPortalRoot()`（`data-dsh-floating-portal`） |
| 布局根 | 整窗 AppFrame | Part / ViewPane / EditorPane 宿主盒（契约 §0.3 · G14） |
| 工作区身份 | Host 多 workspace | 一窗一 `folders[0]`（G13/G16） |
| `position:fixed` | 相对视口 | 不得落在带 `transform` / `contain:paint|strict` 的祖先下并用视口坐标 |
| 本地文件路径桥 | preload 装 `__DSH_HOST_PATHS__` | **未装**（**IDE-DEF-25**）；preload 已有 `webUtils.getPathForFile` 未适配 |
| 上传传输钩 | 可选 `__DSH_FILE_UPLOAD__` | **未装**（DEF-25 放大器 · **IDE-DEF-31**） |

### 共享根因轴（勾连速查）

| 轴 | 开放项 | 已关 / 代码已落 |
|---|---|---|
| **路径桥 / Desktop 全局** | **DEF-25** · **DEF-31** | — |
| **Host Agent ↔ IDE inbox（Desktop 共存）** | **DEF-34** | — |
| **IDE MIME → Chip 质量** | **DEF-22/23/24** · DEF-10 余 CU | — |
| **宿主盒 / contain / fixed** | G14 余 CU · **DEF-29** · DEF-18 | DEF-01/02/03/21 代码根因 |
| **浮层主题 / portal** | DEF-04/06/07/08/09 余 CU | DEF-20/21 |
| **Cordis / 桥 settle / warm** | **DEF-26** · DEF-05 余 CU | DEF-05 代码 |
| **编辑器 AI 两槽** | **DEF-27** · **DEF-30** | 路由代码已落（耦合 §4） |
| **产品门 / stock** | DEF-14/17 余 CU | DEF-15/16 |

---

## 1. 已关闭（2026-12-10）

| ID | 症状 | 根因 | 根治 | 证据 |
|---|---|---|---|---|
| **IDE-DEF-20** | Toast/Menu 背景全透或发灰；Move submenu 字近不可见 | `createDshThemeBridge` **未传**第三参 → `getFloatingPortalRoot()`≡`undefined` → 官方浮层落到无 token 的 `body`；archive Move submenu 兜底色 `#ededed` | 接线 `() => this.floatingPortal ?? this.ensureFloatingPortal()`；floating 纳入 `collectThemeRoots()` | `dshSurfaceService.ts`；CDP：`floatingOk`、portal 上 `--dsw-menu-surface-fill` 非空、body 仍空 |
| **IDE-DEF-21** | 第三方 Delete session「点了没反应」 | Shell host `transform:translateZ(0)` + `contain:layout paint` 成为 fixed 包含块；archive `.dsham_sidebarCard` 用视口 `top/left` → 坐标落到视口外（CDP `y≈-200`） | 去掉 host/surface 的 transform；host `contain: layout` only | `dshShellChrome.ts`；CDP：热修后卡入视口；对话框文案已存在证明非 RPC 死 |
| **IDE-DEF-19** | 文档状态不一致（G16 CU） | 控制面曾写「CU 待关」而形态/耦合已关闭 | 控制面/形态修订表/README 枢纽对齐；workbench 标明非产品 SSOT | docs 收口 2026-12-10 |
| **IDE-DEF-01** | 画布槽内 `position:fixed` 错位 | `createCanvas` + `dshCanvasHost.css` 曾 `contain:strict`（paint CB） | 改为 `contain: layout`（src+out）；overflow:hidden 仍裁切 | 静态：无 `contain:strict`；`dsh:quality` 绿；**余** CU 第三方卡（G14） |
| **IDE-DEF-02** | Settings→Account 右侧裁切 | 宿主无横向滚动时 720 阅读宽被裁切 | **定案（2026-12-11 复验）**：保留 `.panel.embedded { min-width:720px }` + `.dsh-settings-editor-host { overflow:auto }`（窄 EditorPane 内滚，不撑文档）。曾误改为 `min-width:0` 导致 audit `host.scrollWidth<720` | `dsh-settings-audit` 12/12 ok（600/900/1400）；G14 余全表面 CU |
| **IDE-DEF-03** | 窄 AuxBar 仍按宽桌面决策 | `viewportWidth: Math.max(..., 1200)` | 发布实测 `viewportWidth`（src+lib） | 静态：无 `1200` 地板；`dsh:quality` 绿；**余** CU 窄栏（G14） |
| **IDE-DEF-04** | archive 宽 Modal 等无主题（`portalToBody`→body） | 第三方不读 `getFloatingPortalRoot`；React portal 容器=body，不可硬挪 | IDE `MutationObserver` 将匹配的 body 子节点标为 `data-dsh-body-theme-orphan` 并纳入 `getRoots()`（不写 bare body） | 单元：orphan ∈ roots ∧ body ∉ roots；**余** CU archive Modal | 第三方兼容 |
| **IDE-DEF-06** | Approval / DropOverlay 等落到无主题 body | `createDocumentPortal` 固定 `doc.body.append` | 挂 `getFloatingPortalRoot()`（src + `lib/types` + `lib/client.js`） | 静态：`portalMountParent`；Desktop 仍 body | 官方浮层 |
| **G16 / M1** | 开 folder 后工作区未绑定占位 | 见耦合 §8 | 已关闭 | 形态重构 · 耦合 §8 |

半透明菜单填充（`--dsw-menu-surface-fill` ≈ 0.7 + blur）是 **Desktop 设计 token**，不是缺陷；缺陷是 token 未到达浮层宿主。
G14 整项验收关闭仍须 `audit-settings` + CU 真机验收（契约 §0.3）；上表 01–03 为已拆代码根因。

---

## 2. 未关闭 · P0（优先）

| ID | 症状 | 根因（对照 Desktop） | Desktop 期望 | 落点 | 关联 |
|---|---|---|---|---|---|
| **IDE-DEF-10** | Explorer 拖入 Composer 变成路径字符串，不出 Chip | workbench 写 IDE MIME + `text/plain`；DSH `ui-attachment` 只认 `Files`；无截获时 Lexical 粘贴路径。禁接 stock `ChatDragAndDrop` | Desktop：OS 文件经 `__DSH_HOST_PATHS__` → Chip | **适配器已落**（`installIdeMimeDropAdapter`）。路径展开主因已拆；**Chip 质量另开 DEF-22/23**。余 CU 回归路径展开 | **G17 / M3** |
| **IDE-DEF-22** | **待解决**：拖入**一个**文件/文件夹出现**两个**相同 Chip | IDE 桥 `extractIdeDropReferences` **全量合并** `CodeEditors`+`ResourceURLs`+uri-list+`CodeFiles`；去重键为 `path\|lineStart\|lineEnd\|kind`。同路径在 CodeEditors（可带 selection 行号）与 ResourceURLs（无行号）上键不同 → 两次 `addFileReference`。对照 VS Code：`extractEditorsDropData` 对 CodeEditors/**else** ResourceURLs **互斥**，再 `ResourceMap` 按 URI 去重；`ChatDragAndDrop` editors 非空即 return，目录才走 `INTERNAL_URI_LIST` | 单资源 → 单 attachment / 单 Chip | **待改**：`catalog/client.js` 对齐 VS Code 互斥+URI 去重（行号不得拆成第二条）。禁接 `ChatDragAndDrop`。**探针缺口**：`probe-attach-p1-gaps` 只钉 MIME/capture/作用域，**不断言**互斥与 folder kind（→ **IDE-DEF-32**） | **G17 / M3** · **代码未关** |
| **IDE-DEF-23** | **待解决**：文件夹 Chip 与文件同一图标；目录 kind 丢失 | (1) `fillEditorsDragData` 目录**不进** CodeEditors；(2) 桥 `decodeIdeResourceRef` 用 `path.endsWith('/')` 猜目录，Explorer `file:` URI **无尾 `/`**；(3) `normalizeFsPath` **剥尾 `/`**。无 `fileService.stat` / 未保留 `isDirectory`。DSH `ReferenceChip` 仅 `file\|folder\|session`（`ReferenceIconRegular`），**无** `FileTypeIcon` 扩展名分类——folder 错标成 file 后图标与文件相同。**放大器**：`installIdeMimeDropAdapter` 成功路径可保留 `folder`，但 busy/`queueAttach` 分支**硬编码** `kind: 'file'`（`catalog/client.js` ~1590–1595） | Desktop `@`：Host 列表 `fileKind` → `appearance: folder\|file`；VS Code Chat：`stat.isDirectory` → `kind: directory\|file` | **待改**：拖放保留/探测 directory；`appearance:'folder'`；queue 路径传真实 kind。扩展名级图标属产品加项，非本 DEF 关闭条件 | **G17 / M3** · **代码未关** |
| **IDE-DEF-25** | **待解决**：Composer 本地文件摄入后，输入框不能打字、已选工作区组件消失、右侧 git/工具面消失（整窗 DSH 面一起坏） | **产品路径根因**：Desktop preload 在应用文档安装 `globalThis.__DSH_HOST_PATHS__`（`pathFor(File)→绝对路径`）；**DSH-IDE 从未安装该桥**（`contrib/dsh` / `dshSurface` 零引用）。`ui-conversation` `addFiles`（`apply.ts`）：`bridge?.pathFor(file) ?? ''`；`path===''` 时非图片一律走 **Host 上传**（`createDrafts`→`beginFileUpload`→`file-upload` **blob `Worker`**）。**同根手势（勿另立平行根因）**：(a) Composer **+ → 文件**（`<input type=file>` → `pickFiles` → `intakeFiles`）；(b) **OS `Files` 拖入** Composer（IDE MIME 适配器**不**截获纯 OS 落盘，留给 `ui-attachment`/`addFiles`）；(c) **文档级粘贴文件**（`file-intake.ts` `clipboardFiles` → 同一 `addFiles`）。对照 Desktop：同手势得 **路径 Reference Chip**，不上传。IDE 预加载已有 `webUtils.getPathForFile`，未适配为 `__DSH_HOST_PATHS__`。**塌陷观感**：不能打字 + 工作区组件没 + 右栏 git 没 = **同一 DSH 表面死亡**（Compose `main` + `rightbar` portal / session scope 一起空或 inert），非三个独立缺陷。**放大器** → **IDE-DEF-31**（`__DSH_FILE_UPLOAD__` 未装 → 默认 Worker + workbench CSP） | Desktop：`__DSH_HOST_PATHS__` → 本地文件 Chip；上传仅图片或无路径场景 | **待改（未实施）**：Surface/boot 安装 `__DSH_HOST_PATHS__`＝`webUtils.getPathForFile`；CU 真机验收三手势 → Chip、composer/工作区/rightbar 仍活。禁接 stock Chat 附件栈 | **Composer 文件摄入** · **代码未关** · 与 G17（拖放 MIME）正交 |
| **IDE-DEF-34** | 装 `dsh-ide` 后 **DSH Desktop** 发消息卡住；**真机指纹（2026-12-11）**：四条「上下文注入」后停住；**上游 0 字节**；**卸载插件即恢复**。标尺：Cursor/VS Code **IDE 窗 ⊥ Agents 窗**——IDE 开着 Desktop 仍须可用 | **契约 §0.0 共存 · 两相位**。<br><br>**相位 A（主因）**：共享 Host Agent 上，`attach.mjs` 曾在 inbox **presence=live** 时把七项 `ide_*` **全挂进全局 tools 注册表** → Desktop 下一步 model 请求面带 IDE-only schema → append 上下文后、`llm.stream` 前/中挂死。<br><br>**相位 B**：`auto-context` 曾在 `tools/pre-execute` / `post-execute` **await** `inbox.ask`（20s/15s），阻塞含 Desktop 在内的一切工具回合。<br><br>**代码已改（2026-12-11）**：(A) `attach.mjs` **不再** presence-mount `registerIdeTools` 到共享注册表（台账 **R8**：取消过滤；IDE-CAP 不进 Host tool）；(B) pre/post-execute **fire-and-forget**。**WI-028 / 耦合 §4.3**：禁写工具同回合回贴；按需 `ide.diagnostics`（IDE-CAP）。探针：`probe-desktop-ide-coexistence.test.mjs`。 | IDE 开着时 Desktop 发消息须有上游请求；共享注册表无 `ide_*`；工具回合不 await inbox | **代码已落** · **余 CU 真机验收**（装插件 + 开 IDE 窗 + Desktop 发消息；对照卸插件） | `attach.mjs`；`auto-context.mjs`；`probe-desktop-ide-coexistence`；契约 §0.0；耦合 §4.3 | **Host 共存** · **M4 副作用** · **余 CU** |

---

## 3. 未关闭 · P1

| ID | 症状 | 根因 | 落点 | 关联 |
|---|---|---|---|---|
| **IDE-DEF-05** | Chip/Quote/`ensureAttachReady`/`compose` 在 Cordis `apply` 前不可用；warmAttach 可能空转；插件页报 `waiting for activation`；Add to DSH / Inline Edit 全废 | **根因**：顶层 Cordis `inject` 含 `llm`；`llm` 在页面 boot 时常未提供 → fiber 永不 ACTIVE → `installBridge` 不跑，只剩 eager workspace face | `catalog/client.js`：`llm` 改为 apply 内 nested inject；`dshCompose.ts` 识别 face-only 文案 | **代码已修（2026-12-11）**；余：客户端模块重载 / CU 真机验收 |
| **IDE-DEF-26** | **待解决**：有 folder 冷启 Ready 后，首条 Chip/Conversation 仍空或 warm attach 失败；需二次打开/导航才恢复 | `settleBootOutcome`：`setState(Ready)` **先**触发 `warmAttachReady()`，**后**才 `pushWorkspace()`。`ensureAttachReady` 内 `attemptedOpen` **一次性**：首轮 `workspacePath` 仍 null → `ensureEditableSession` 因 `!want` 立即 `return false`，此后只轮询 `resolveSessionInput`，**不再**用真实 path 重试 open。依赖导航侧 `dsh-ide:workspace` 旁路偶然补救 | **待改**：warm 须在 `pushWorkspace` 之后，或 `ensureAttachReady` 在 path 从 null→有值时允许再次 `ensureEditableSession` | `dshSurfaceService.ts` `settleBootOutcome` / `setState` / `warmAttachReady`；`catalog/client.js` `ensureAttachReady` ~1012–1029 | **G16 放大器** · DEF-05/13 · **代码未关** |
| **IDE-DEF-27** | **待解决**：Tab / Inline Edit 突然改用目录首模型；用户 Settings 两槽配置「消失」 | `resolveEditorAiRoute`：`fetchEditorAiSlots` **抛错** → `slots=null` → 视为未设置 → `resolveCatalogDefaultRoute` → `lazyPersistEditorAiSlot` **POST 覆盖**写回默认。瞬时 Host/`/dsh-ide/editor-ai` 失败即可毁掉已存槽 | **待改**：GET 失败不得当作 unset、不得 lazyPersist；保留 `lastEditorAiRoutes` 或显式错误 | `catalog/client.js` ~1071–1084、~1167–1224；`peer/editor-ai-routes.mjs` | **编辑器 AI 两槽** · 耦合 §4 · **代码未关** |
| **IDE-DEF-29** | **待解决**：切离 DSH Settings 标签后，再开/Host 推送可能不亮编辑器面或 portal 停在隐藏宿主 | `setEditorVisible(false)` 只清 `openLoop`/`portalWatch`，**不** `hostInstall.clear()` → `__DSH_IDE_SETTINGS_HOST__` 仍指向隐藏盒。SettingsRoot 在 `readSettingsEditorHost()` 真值时可能跳过重开；`ensureEditorOpen` 若已有 `DshSettingsEditorInput` 则 early-return **不 reveal** | **待改**：不可见时卸 host 或标记 inactive；ensure 路径须 reveal 已有 input | `dshSettingsEditor.ts` ~89–96、~119–147；`dshSettings.contribution.ts` ~101–109；SettingsRoot | **G14 邻域** · **代码未关** |
| **IDE-DEF-30** | **待解决**：Tab 补全静默无结果；Inline Edit 显示桥已就绪却报 llm/模型不可用 | `DshEditorAiService.isAvailable()` 只查 `__DSH_IDE__.complete` 是否存在；全桥始终暴露 `complete`，而 `llm` 为 nested lazy inject（`llmHolder`）。`completeWithLlm` 在 `!llm` 时 throw；Tab 路径 catch → `undefined`，无 toast | **待改**：`isAvailable` 反映 llm/catalog 真可用性，或 Tab 失败可见 notice | `dshEditorAiService.ts` ~13–16；`catalog/client.js` `completeWithLlm` ~1227–1232 | **编辑器 AI** · DEF-05 同轴 · **代码未关** |
| **IDE-DEF-07** | Toast/Modal 可能残留半透明/opacity 残影 | `floatingPortalRoot` 要求 IDE 瞬时开关；`Menu` 已跳过 phase | **代码已落（2026-12-11）**：Toast 跳过 FADE；Toast/Modal CSS 在 `[data-dsh-floating-portal]` 下 `animation:none`；已重建 `ui-primitives` lib | **合成器** · 余 CU |
| **IDE-DEF-11** | Diagnostics/Diff/Terminal 附加可能留下孤儿 Chip | **代码已落（2026-12-11）**：有 path 的 named quote 共用 `attachSelection` 原子路径 | `dshCompose.ts` | **G2 / M3** · 余 CU |
| **IDE-DEF-12** | 非选区 Quote 常无法回跳 path+#L | **代码已落（2026-12-11）**：Diagnostics `L…`；QuotePreview 仅绝对路径可 activate | `dshCommands` / QuotePreview（重建 lib） | **G3 / M3** · 余 CU |
| **IDE-DEF-14** | tip/watermark 仍链 `chat.open*` | **代码已落（2026-12-11）**：改挂 `dsh.toggleChat` | watermark / tipCatalog | **G4 / M3** · 余 CU |
| **IDE-DEF-13** | busy/Goal Add-to-DSH 真机体验未钉 | `queueAttach` 已实现；缺真机验收 | catalog + CU | **G12 / M3** |
| **IDE-DEF-24** | **待解决（规格）**：选区「添加到对话」固定 **文件 Chip + Quote**；用户观感像多插了文件胶囊 | `attachSelection` / `attachSelectionIntoDsh` **契约写死**先 `addFileReference` 再 `insertQuote`（`#L` 回跳）。非 MIME 双插。对照 VS Code：选区 → **一个**带 range 的 attachment pill，无 Composer 内 Quote 对。**易误判**：拖放双 Chip → **DEF-22**；选区双胶囊 → 本项 | 产品二选一：保留 Chip+Quote，或改 Quote-only / 可选 | **待产品定案后改** `attachSelection` + 耦合 §3；未定案不得伪称已关 | **G17 邻域 / 选区附加** · **规格未关** |
| **IDE-DEF-16** | 模型无 IDE 编辑器事实通道 | 已根治（历史）：inbox capability + handlers；**2026-12-11 通道改定**：原 Host `ide_*` IDE-only **改 IDE-CAP**（台账 R8），不再以过滤 Host tool 提供 | handlers + 台账 §3.2 | **已关闭**（通道语义以台账为准）；**G6** 余 CU |

---

## 4. 未关闭 · P2

| ID | 症状 | 根因 | 落点 | 关联 |
|---|---|---|---|---|
| **IDE-DEF-31** | 在 DEF-25 误上传路径上，blob Worker 异常放大表面塌陷；即便日后装上 HOST_PATHS，图片上传仍走 Worker | Desktop/可选：`__DSH_FILE_UPLOAD__` 提供页面 Fetch 载体；IDE **未装** → `file-upload` 默认短命 `Worker`。Workbench HTML `require-trusted-types-for 'script'` 与 Desktop 壳 CSP 行为不同（虽有 `dshTrustedTypes` default policy，上传路径未显式复用） | **待改（DEF-25 之后）**：评估安装 `__DSH_FILE_UPLOAD__`，或 IDE 下非图片禁止 upload 回退 | `file-upload/src/client/runtime.ts`；无 IDE 安装点 | **DEF-25 放大器** · **代码未关** |
| **IDE-DEF-32** | Chip 质量坏但 `dsh:probe-plugin` / attach 探针仍绿 | `probe-attach-p1-gaps` 钉 MIME 常量、capture `drop`、Composer 作用域、禁 `ChatDragAndDrop`；**不断言** CodeEditors/ResourceURLs 互斥、URI 去重、directory kind | **待改**：静态或单元断言对齐 VS Code 互斥+folder kind（关闭条件随 DEF-22/23） | `dsh-ide-plugin` probes | **G5 / G17 门禁** · 工具债 |
| **IDE-DEF-33** | Quote/Chip 点击「开文件」偶发无反应且无错误提示 | `openIdeFile` → `runCommand`：catalog **dispatch 后恒 true**；`DshIdeCommandBridge` `executeCommand(...).catch(log)` **无 ack**；handler 内 path resolve / `openEditor` 失败对调用方不可见。另：`isDshIdeShell()` 以 **`__DSH_IDE_THEME__`** 为准，theme 先于 `__DSH_IDE__.runCommand` 时 UI 可点但手势空转 | **待改**：失败可见 notice，或 UI 以 `hasCommand`/桥完整度闸 | `ideBridge` / catalog `runCommand`；`floatingPortalRoot.isDshIdeShell` | **人机回跳** · 与 G3 验收邻域 |
| **IDE-DEF-08** | Win IDE 菜单缺 Darwin 不透明 backing | `MenuSurface` backing 仅 `html[data-platform=darwin]` | **代码已落（2026-12-11）**：`[data-dsh-floating-portal] .backing` 同开；已重建 lib | **视觉** · 余 CU |
| **IDE-DEF-09** | 字号/字体辅助仍读写 `document.body` | `ui-theme` boot 曾读 `document.body`；IDE 主题在 `getRoots()` | **代码已落（2026-12-11）**：`themeStyleHost()` 读 `__DSH_IDE_THEME__.getRoots()[0]`；已重建 `ui-theme` lib | **主题** · 余 CU |
| **IDE-DEF-15** | Accounts 双击开 Desktop/新窗 | 已根治：单击/双击统一走 `dsh://open`（Desktop 协议）；`openDesktop` 不再调 Host IDE launch | `globalCompositeBar.ts` / `dshAccountService.ts` | **G15 / M5** — 已关闭（2026-12-11，静态探针 + tsc） |
| **IDE-DEF-17** | IDE 仍见 workspace rename/delete 菜单 | **代码已落（2026-12-11）**：`isDshIdeShell()` 下 rename/delete 空 | `ui-workspace`（src+lib） | **G8** · 余 CU |
| **IDE-DEF-18** | Session panel 只能 overlay；probe 仍被置 0 | 历史缓解：canvas 曾 `contain:strict` 致 gutter 错；DEF-01 已改 `contain:layout`，**probe 置 0 是否可撤待 CU** | `dshCanvasHost.css` + SessionPanel | 与 DEF-01 同轴 |

---

## 5. 已否决 / 勿重开（2026-12-11 复盘）

| 候选 | 为何否决 |
|---|---|
| ChatView `contain:strict` 作布局 CB | 仅落在 `.runningIcon`（~14px），非聊天表面包含块；与历史 DEF-01 canvas 不同轴 |
| `__DSH_DIRECTORY_PICKER__` 缺失 | native 包回退 `uiWorkspace.pickDirectory()`；IDE 隐藏 workspace Add（G8）— 无明确产品断点 |
| `__DSH_LOCALE__` 缺失 | 可选；locale 包无桥仍可 boot |
| ComposeShell 无 ErrorBoundary | `ui-renderer` Slot/Factory 边界已包 slot 树 |
| stock `chat.open*` 键仍注册即产品门洞 | 已改挂 `dsh.toggleChat` / PEEL；无新路由根因（余 CU属 DEF-14） |
| ui-settings / ui-workspace「src>lib 漂移」致功能缺失 | 复盘时 lib 已含 IDE 钩；mtime 偏斜属流程风险，非当前功能缺口 |
| 将「两个胶囊」一律当 DEF-22 | 选区 Chip+Quote = **DEF-24**；拖放 MIME 双插 = **DEF-22** |
| 将 composer+工作区+rightbar 消失拆成三缺陷 | 同一 Compose portal 树死亡 = **DEF-25** |

---

## 6. 实施优先级（与 M 波次对齐）

| 次序 | 项 | 说明 |
|---|---|---|
| 1 | **DEF-34**（Desktop 发消息卡住） | 共存 P0：相位 A=Desktop 请求面剥离/勿挂全量 `ide_*`（对齐截图）；相位 B=inbox 短超时；先于 Chip/路径桥 |
| 2 | **DEF-25**（+→文件 / OS 落盘 / 粘贴） | 装 `__DSH_HOST_PATHS__`＝`getPathForFile`；三手势 CU |
| 3 | **DEF-31**（上传钩） | 随或紧随 DEF-25；防 Worker 放大器 |
| 4 | **M2 / G14 余 CU**（DEF-01/02/03 代码根因已拆）+ **DEF-29** | Settings 宿主可见性 |
| 5 | **DEF-22/23**（含 queue kind）+ **DEF-32** 探针 | Chip 质量；再 DEF-10/11/12/13/14 CU |
| 6 | **DEF-24** 规格定案 | 不得伪称已关 |
| 7 | **DEF-26** warm/push 序 | 冷启首 Chip |
| 8 | **DEF-27 / DEF-30** | 编辑器 AI 两槽正确性（先于「仅 CU」宣称） |
| 9 | DEF-05/07/08/09/04/06 余 CU；**DEF-33** 按需 | 浮层 / 回跳 ack |
| 10 | **M4/M5** 余 CU；DEF-17/18 | Accounts / G8 |

交织宣称最低条件仍为 **M1 ∧ M2 ∧ M3**（M1 已关闭）。DEF-20/21 为壳层回归项，不替代 M2/M3。

---

## 7. 代码地图（根因落点）

| 区域 | 路径 |
|---|---|
| Theme bridge / floating portal | `services/dshShell/common/dshThemeBridge.ts`；`dshSurfaceService` `ensureFloatingPortal` / `collectThemeRoots` |
| Shell 包含块 | `services/dshShell/browser/dshShellChrome.ts` |
| Canvas 包含块 | `dshSurfaceService.createCanvas`；`contrib/dsh/browser/media/dshCanvasHost.css` |
| 官方浮层入口 | `dsh/client/ui-primitives/.../floatingPortalRoot.ts`（`isDshIdeShell`＝theme 在场） |
| Document portal | `dsh/client/ui-renderer/.../document-portal.tsx` |
| 伪造视口 / embedded 宽 | `compose-shell/.../ComposeShell.tsx`；`ui-settings-general/.../SettingsRoot.module.css` |
| Eager face / warm / editor AI | `dsh-ide-plugin/catalog/client.js`：`installWorkspaceFace` / `installBridge` / `ensureAttachReady` / `resolveEditorAiRoute` / `completeWithLlm` |
| warm vs push 序 | `dshSurfaceService.settleBootOutcome` → `setState(Ready)`→`warmAttachReady` **先于** `pushWorkspace`（**IDE-DEF-26**） |
| IDE MIME 拖放 / Chip | `catalog/client.js`：`extractIdeDropReferences` / `decodeIdeResourceRef` / `normalizeFsPath` / `addFileReference` / `attachSelection` / `queueAttach`；对照 `platform/dnd/browser/dnd.ts` `extractEditorsDropData` |
| DSH Reference 图标 | `ui-primitives` `ReferenceIcon`（file/folder/session）；`ui-conversation` Composer `ReferenceChip` |
| 本地文件摄入 / 路径桥 | `ui-conversation` `apply.ts` `hostPathBridge`／`addFiles`；`file-intake.ts` paste；OS `Files` 落盘；Desktop=`__DSH_HOST_PATHS__`；IDE=`webUtils.getPathForFile`（**未接线**，**IDE-DEF-25**）；上传钩=`__DSH_FILE_UPLOAD__`（**IDE-DEF-31**） |
| Settings 编辑器宿主 | `dshSettingsEditor.ts` / `dshSettingsHost.ts` / `dshSettings.contribution.ts`（**IDE-DEF-29**） |
| 编辑器 AI 可用性 | `dshEditorAiService.isAvailable`；catalog `complete` / nested `llm`（**IDE-DEF-30**） |
| Desktop 发消息卡住 / Agent↔inbox | **IDE-DEF-34 代码已落**：共享注册表不再 presence-mount `ide_*`；auto-context 不 await inbox；余 CU · `probe-desktop-ide-coexistence` |
| 第三方 archive | profile `@michengai/dsh-archive-manager`（`portalToBody`、`.dsham_sidebarCard*`） |

CDP 复盘脚本（非产品门禁）：`.build/refactor/_cu-transparency-audit.mjs`、`_cu-dialog-inspect.mjs`、`_cu-contain-fixed-test.mjs`、`_cu-archive-portal-path.mjs`。

---

## 8. Desktop 全局安装对照（IDE）

| 全局 | IDE | 风险 |
|---|---|---|
| `__DSH_IDE__` / `__DSH_IDE_THEME__` / `__DSH_IDE_CANVAS__` / `__DSH_BOOT__*` / `__DSH_TRANSPORT__` / `__DSH_IDE_BLOCKS__` / `__DSH_IDE_SETTINGS_HOST__` / `__DSH_IDE_RIGHTBAR_HOST_ACTIVE__` | **已装** | — |
| `__DSH_HOST_PATHS__` | **未装** | **IDE-DEF-25** P0 |
| `__DSH_FILE_UPLOAD__` | **未装** | **IDE-DEF-31** P2（放大器） |
| `__DSH_DIRECTORY_PICKER__` / `__DSH_LOCALE__` | 未装 | 已否决为独立 DEF（§5） |
| Host 注入表（contact / remote / inspector） | `dshBootHtml` → desktopBoot | 非 IDE preload 债 |

---

## 9. 文档关系

| 文档 | 关系 |
|---|---|
| 形态重构 M2–M5 | 程序波次；本表 DEF 挂靠实施 |
| 耦合 §8 | G 唯一主表；本表不复制 G 长文；两槽缺陷交叉 **DEF-27/30** |
| 控制面契约 §0.1/§0.3 | 工作区 / 宿主盒硬约束 |
| 质量纲领 | 主题只写 theme 根；真机（CU）关闭条件 |
| 架构分层 §5 | Runtime/CanvasHost/主题根落点 |
| 重构台账 | 插件 C*/NP*；本表不记工程债 |
