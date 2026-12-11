# DSH-IDE 架构分层（磁盘 + Runtime）

> 索引：[`README.md`](./README.md)。冲突时：契约 > 形态重构程序 > 能力台账 > 本文落点。质量见 [`质量纲领`](./DSH-IDE-质量纲领.md)。Runtime 缺陷见 [`缺陷根因清单`](./DSH-IDE-缺陷根因清单.md)。问题状态见 [`known-issues`](./known-issues.md)。  
> **现行分层地图：** 重构可重划房间（形态 §0.1b）；改完必须同步本文。  
> **能力通道：** L4 遵守台账 R8（HOST-TOOL / IDE-CAP / DROP；取消 Host tool 过滤）。  
> **文风：** 可验证技术术语与可判定条件；禁止隐喻与口语化表述。  
> 2026-12-10：原《前端-Chat容器-原生Shell分层》并入 §5 后删除。

产品 = `dsh-ide-plugin` + Code-OSS 壳。IDE 拥有 Explorer/Editor/Terminal/Diff/Browser；DSH 拥有对话与 Agent。一事一房；禁止 boot/连接/宿主/门协议堆入同一目录。

---

## 1. 编辑器层 × DSH 房间

| 编辑器层 | DSH 房间 | 路径 | 允许做什么 | 禁止 |
|---|---|---|---|---|
| `base` | 品牌 | `src/vs/base/common/productBrand.ts` | 产品名常量 | 业务逻辑 |
| `platform/dsh` | L0 控制面 | `src/vs/platform/dsh/` | 门协议、Link、Origin、boot HTML 过滤、主进程 IPC | React/UI、ViewPane |
| `workbench/services/dshConnection` | 连接控制面 | `…/services/dshConnection/` | 连接状态机、IDE ConnectionIndicator、退避重连、与 Host Indicator 交接 | Cordis 挂载、slot adopt |
| `workbench/services/dshShell` | L2–L5 Shell | `…/services/dshShell/` | ModuleLoader / shell 挂载、frame/#root、transport、boot drop、shortcuts 桥、in-tree 资产映射、compose 工作区未绑定占位策略 | ViewPane、设置页 UI |
| `workbench/services/dshSurface` | L1 Runtime API | `…/services/dshSurface/` | `IDshSurfaceService`：ensureBooted / CanvasHost(`mount*Canvas`) / portal；**断连仍保留 IDE 壳** | 伪顶栏、连接绘制；SlotHost DOM steal（已删除） |
| `workbench/services/dshAccount` | 账户投影 | `…/services/dshAccount/` | Host account RPC / 登录 / 拉起桌面端 | ViewPane、设置页 DOM |
| `workbench/services/keybinding` | 键位策略 | `…/services/keybinding/common/dsh*` | 产品键目录与策略 | DSH UI |
| `platform/dsh` product guards | 产品开关 | `platform/dsh/common/dshProductGuards.ts` | Agents 窗关闭、`refuseAgentsWindow`、Stock Chat Editor 关闭、强制 Modern UI、隐藏 Manage | UI |
| `workbench/contrib/dsh` | L6 产品宿主 | `…/contrib/dsh/` | Chat/Sidebar/Settings 薄宿主、**View 注册**、命令桥（`dsh.ide.*` 人机 + Chip/Quote attach）、**ide.* 能力执行（inbox 轮询，handlers 共用）**、编辑器 AI（`ai/` → `IDshEditorAiService`）、产品键、chrome 默认、布局门闩；CanvasHost 挂载 `main`/`sidebar`/rightbar 工具标签 | 持票；整页 AppFrame embed；ChatService 会话真相源；Rightbar 第二套 FS/终端/预览 |
| `workbench/services/dshEditorAi` | 编辑器 AI 门面 | `…/services/dshEditorAi/` | Tab / Inline / Fix / 终端 NL → `complete`（`kind` 选 DSH-IDE 设置槽，非会话模型） | Conversation UI；Agent harness |
| `dsh/client/` | L4 **产品** client（in-tree） | 仓库根 `dsh/client/` | 官方 client 零件。**Runtime 读 `*/lib`，改 `src` 必须重建 lib 才算上线。** IDE 分流（`isDshIdeShell` → `openIdeFile` / …）；停注册 files/terminal/documentpreview/changes-review；单工作区投影见契约 §0.1。`.build/dsh-source` 仅构建缓存。会话直连 Mux | 在 `dsh/` 下植入整仓 DSH/harness；整包 web-frontend；第二 ChatService；IDE 多工作区台；Rightbar 文件面 |
| `workbench/contrib/modernUI` | 上游 chrome | `…/contrib/modernUI/` + `floatingPanels.css` | 保持上游；DSH 只强制默认开启 | 迁入 `dsh*` |
| `code/electron-main` | 接线 | `app.ts` 等 | 注册 `IDshMainService`、关掉 Agents 窗 | 业务实现 |
| `dsh-ide-plugin/` | Host 插件包（**包内四层**） | 仓库根 | 见下表；`index.js` 只装配 | IDE 渲染 / ViewPane / CanvasHost；禁止在 IDE 侧再抄一份 borrow |

**Runtime ≠ Part。** `IDshSurfaceService` 是窗口单例；AuxBar / Sidebar / Editor 只提供 DOM 宿主。

### 1.1 `dsh-ide-plugin/` 包内分层（一事一房）

层边界不可逾越；层内可增删实现。权威细节见 [`dsh-ide-plugin/README.md`](../dsh-ide-plugin/README.md)。

| 层 | 路径 | 允许 | 禁止逾越 |
|---|---|---|---|
| L1 Catalog | `catalog/` | 菜单、`__DSH_IDE__`（含 `complete`）、locale、DSH-IDE 设置栏（startup + **编辑器 AI 两槽**）；经 EditorPeer 控制面 `POST /dsh-ide/launch` 打开 | 持凭据；borrow；注册 `ide.*`；import Launch |
| L2 Launch | `launch/`（含 `borrow/`） | 安装期 borrow + ready-stamp；热路径 stamp-only CLI；scrub；杀树；open 决策 | 热路径 materialize；Mux/RPC；`tools.register` |
| L3 Peer | `peer/` | EditorPeer 挂载、无票发现、控制面方法（含 `/dsh-ide/editor-ai`）、credential 文件、inbox 运输 | spawn Electron；拼 systemPrompt |
| L4 Agent | `agent/` | HOST-TOOL（双方、无过滤）+ IDE-CAP inbox；写后 format 非阻塞；diag 按需 IDE-CAP（台账 §2–§3） | 决定 cold/focus；写 borrow-manifest；import Launch |
| shared | `shared/` | `trace` 等非业务助手 | 业务逻辑 |

依赖：`L1 → EditorPeer 控制面 → L3 → L2`；`L4 → L3`（inbox 语义）；禁止 `L4 → L2`。

---

## 2. 控制面单链路（不可拆）

```
Renderer → DshOrigin(127.0.0.1) → EditorPeer 控制面(/dsh-ide/*) → Host
数据面：Origin 直连 Host /api、/assets、mux（无 /dsh-ide/web）
```

稳定面：`dshProtocol` 通道名、`dshLink`/`dshOrigin`、凭据不出主进程、`IDshSurfaceService` 公共方法、eslint workbench ↛ electron-main。
---

## 3. 服务目录

```
services/dshConnection/     # 连接 FSM + IDE indicator
services/dshShell/          # native shell / chrome / transport / shortcuts / asset source
services/dshSurface/        # IDshSurfaceService（boot / CanvasHost / setWorkspace 投影）
services/dshAccount/        # Host account 投影
services/dshEditorAi/       # Tab / Inline / Fix / 终端 NL → complete（kind=设置槽）
```

插件旁路（L3）：`peer/editor-ai-store.mjs` + `editor-ai-routes.mjs`（持久化两槽；非会话模型）。

注册顺序：`dshConnection` → `dshSurface`（其余按 contribution 挂载）。

仓库根：

```
dsh/client/                 # 产品 L4；Runtime = */lib（src 变更须 rebuild）
# 禁止 dsh/harness；构建缓存只许 .build/dsh-source
```

---

## 4. 产品宿主目录

```
contrib/dsh/browser/
  hosts/         # Chat / Sidebar / Settings（layout 传盒；内容排版在 client）
  layout/        # 开门 / Welcome；G14 落点在 client/compose-shell/画布（契约 §0.3）
  chrome/        # Modern UI、主题、window.title（契约 §0.2）
  commands/      # Chip/Quote；dsh.ide.*
  ai/            # Tab / Inline / Fix
  capabilities/  # ide.* + inbox
  stubs/         # stock Chat 等 PEEL
```

---

## 5. Runtime 与 CanvasHost（原前端分层精要）

**Runtime ≠ Part。** `IDshSurfaceService` 窗口单例；ViewPane 仅 adopt/park 画布。

```
.dsh-surface-host → .dsh-shell-surface → .dsh-shell-frame → #root
AuxBar DshChatViewPane:
  main canvas  ← portal(main.conversation…)
  sidebar canvas ← portal(sidebar…)  （≥660 并排；更窄则折叠列）
Settings / 工具 rightbar → Editor 标签 portal/画布
```

| 要点 | 规则 |
|---|---|
| 挂载 | `compose-shell` `createPortal`；关面板 park，不拆 Cordis 树 |
| IDE 几何 | `__DSH_IDE_CANVAS__` / `variant=embedded`；布局根 = 宿主盒（契约 §0.3 · **M2/G14**）；禁伪造 `viewportWidth≥1200`（缺陷清单 **IDE-DEF-03**） |
| 主题 | 只写 `__DSH_IDE_THEME__` 根（含 `getFloatingPortalRoot()` / `data-dsh-floating-portal`）；**禁止**依赖 `document.body` token（Desktop body=主题根；IDE body 无 token） |
| 浮层 | 官方 Menu/Modal/Toast/Tooltip → `getFloatingPortalRoot()`；Shell **不得**对 host 使用 `transform` / `contain:paint` 困住树内 `position:fixed`（已关 IDE-DEF-20/21）；canvas 已改 `contain: layout`（**IDE-DEF-01** 代码根因已拆；槽内 overflow 裁切与 CU 仍属 G14 验收） |
| 打开文件/终端/Diff | `__DSH_IDE__.runCommand`，不进 Rightbar 文件面 |
| Desktop | 无桥时仍整页 AppFrame；IDE 分支不得污染 Desktop |
| 适配落点 | client / compose-shell / 画布；禁 workbench overflow 遏制 CSS |
| 审计 | `dsh:audit-adaptive` / `dsh:audit-settings` / `dsh:perf-resize`（需 CDP） |
| 缺陷 SSOT | [`缺陷根因清单`](./DSH-IDE-缺陷根因清单.md)（含路径桥 DEF-25/31、Chip DEF-22–24、warm DEF-26、编辑器 AI DEF-27/30、Settings DEF-29） |

---

## 6. 原则

1. 一事一房；先编辑器层再 DSH 房。  
2. `contrib/dsh` 薄宿主，不持票、不 boot。  
3. Runtime 读 `dsh/client/*/lib`；禁整包 web-frontend；无第二 ChatService。  
4. services ↛ contrib。  
5. 断连仍留 IDE 壳。  
6. 分层重划后同步本文 + 探针路径。  
7. **宿主兼容 / 产品底线（契约 §0.0）：** DSH-IDE 与 Desktop **共用同一 Host 后端**。装 `dsh-ide` 后三条面须同时成立——**(B1)** Desktop 正常（含 IDE 已开）、**(B2)** 第三方插件正常、**(B3)** IDE 内嵌 DSH 正常。改插件或 IDE↔Host 边界前对照 DSH 官方源码/文档；加性安装；实例隔离与可逆 unload。细则与探针：契约 §0.0 · 插件 README「Coexistence」· `probe-desktop-ide-coexistence`。  
8. **产品秉持（契约 §0.0）：** 对 DSH 本体与其他插件无伤；高性能；低占用；体积小；操作舒适；**token / 上下文占用小**（自动上下文短事实；Problems 按需；IDE-CAP 不进共享 tool schema）。与底线同级，不可降级。
