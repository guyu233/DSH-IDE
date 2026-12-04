# DSH-IDE Stock 补丁清单（相对 VS Code 基线）

> 日期：2026-12-03  
> 目的：把 **git 全量**触达 stock 文件的改动分成「已归房 / 必须留钩 / 待收口」，避免只收拾本会话。  
> 磁盘落点权威仍是 `DSH-IDE-架构分层.md`。

分类：

- **ROOM** — 已在 `platform/dsh` / `services/dsh*` / `contrib/dsh` / `dsh-ide-plugin`
- **HOOK** — 必须留在 stock（DI/入口/CSS 挂载点），只准薄注释 + 调房间 API
- **PEEL** — Agents/Copilot 剥皮残渣，行为是「关掉或改文案」，不必搬家，但要登记
- **TODO** — 仍应再收口

---

## 1. 已归房（ROOM）

| 房间 | 路径 |
|---|---|
| L0 门 | `src/vs/platform/dsh/**` |
| 产品开关 | `platform/dsh/common/dshProductGuards.ts`（Agents / Modern UI / Manage；Stock Chat 改道由 `revealDshProductChat` 承担，无常量） |
| 账户 | `workbench/services/dshAccount/**` |
| 连接 | `workbench/services/dshConnection/**` |
| Shell | `workbench/services/dshShell/**` |
| Runtime | `workbench/services/dshSurface/**` |
| 键策略 | `workbench/services/keybinding/common/dsh*` + `keychordLeader.ts` |
| 产品宿主 | `workbench/contrib/dsh/**` |
| Host 门 | `dsh-ide-plugin/**` |

---

## 2. 主进程 stock（全部走 ProductGuards）

| 文件 | 改动 | 状态 |
|---|---|---|
| `code/electron-main/app.ts` | 注册 `IDshMainService`、boot/launch IPC、Agents URL/`--agents` | HOOK + `refuseAgentsWindow` |
| `platform/launch/.../launchMainService.ts` | `--agents` → 普通窗 | HOOK + `refuseAgentsWindow` |
| `platform/windows/.../windowsMainService.ts` | `openAgentsWindow` no-op | HOOK + `refuseAgentsWindow` |
| `platform/native/.../nativeHostMainService.ts` | `openAgentsWindow` / `showAgentsLauncher` no-op | HOOK + `refuseAgentsWindow` |
| `platform/workspaces/.../workspacesHistoryMainService.ts` | Jump List Agents 任务 | HOOK + `DSH_AGENTS_WINDOW_DISABLED` |
| `platform/onboarding/.../onboardingTryoutHandoff.ts` | Agents tryout 拒绝 | HOOK + `DSH_AGENTS_WINDOW_DISABLED` |
| `platform/environment/*/argv.ts` | `dsh-parent-pid` CLI | HOOK（argv 定义必须在此） |
| `src/mainImpl.ts` | 安装 parent lifecycle | HOOK |

---

## 3. Workbench stock 钩子

| 文件 | 改动 | 状态 |
|---|---|---|
| `workbench.common.main.ts` | import dsh* contributions | HOOK |
| `browser/parts/globalCompositeBar.ts` | 账号 UI + Manage 隐藏 | HOOK + `DSH_HIDE_MANAGE_ACTIVITY` |
| `browser/parts/titlebar/titlebarPart.ts` | Manage 齿轮 | HOOK + `DSH_HIDE_MANAGE_ACTIVITY` |
| `browser/parts/auxiliarybar/auxiliaryBarPart.ts` | AuxBar 最小宽度 360（DSH 会话画布下限） | HOOK + 布局门禁 |
| `base/browser/ui/actionbar/actionbar.ts` | `getWidth` 100ms 宽度缓存（避免 sash 拖动时每个 action 的 `clientWidth` 强制全文档 layout） | HOOK + 注释 |
| `browser/parts/views/viewPaneContainer.ts` | `forceOrientation` / `hidePaneHeaders`（DSH 双栏横排、隐藏 pane 标题） | HOOK（仅 DSH 容器使用） |
| `browser/layout.ts` | 强制 Modern UI | HOOK + `DSH_FORCE_MODERN_UI` |
| `browser/workbench.contribution.ts` | modernUI 描述/默认 | PEEL（上游 chrome 文案） |
| `browser/media/floatingPanels.css` | DSH 四边描边 | HOOK（CSS 挂载点） |
| `contrib/modernUI/**` | 上游实验；DSH 强制开 | ROOM 外依赖，不迁 |
| `services/keybinding/browser/keybindingService.ts` | 调用 dsh 键策略 | HOOK（薄） |
| `contrib/welcomeGettingStarted/.../gettingStarted.ts` | import dshWelcomeBanner | HOOK |
| `contrib/welcomeGettingStarted/.../gettingStarted.contribution.ts` | `workbench.startupEditor` 默认 `none`（DSH 会话是启动面，避免第二棵 Welcome 布局树） | HOOK |
| `code/.../workbench.html(.dev)` | CSP / trusted-types `dshBoot*` | HOOK |
| `build/next/transpile.ts` | 保留/回填 side-effect CSS import（`VSCODE_DEV=1` import map 前置） | HOOK + 单测 |
| `product.json` / `productBrand` / `nls` rebrand | 产品身份 | HOOK |
| `eslint.config.js` | workbench↛electron-main 墙 | HOOK |

---

## 4. Chat / MCP / Copilot 剥皮（PEEL）

这些改动是「产品 AI = DSH」，stock Chat 仍保留底座但入口改道或去掉 Copilot CTA：

| 区域 | 典型文件 | 策略 |
|---|---|---|
| 打开 Chat → DSH 面 | `chatActions` / `chatWidgetService` / `chatEditor.setInput` / `chatMoveActions` / `chatNewActions` / `chatSessions` / `openPanelChatAndGetWidget` / `chatEditingExplanationWidget` / `dshToggleChat` / MCP StartPrompt | HOOK：入口一律 `revealDshProductChat`（无 stock 双轨）；F1 分类为 **DSH**；不设 `DSH_STOCK_CHAT_EDITOR_DISABLED` 之类的死常量 |
| ChatViewPane 空壳说明 | `chatViewPane.ts` | PEEL 注释 |
| Copilot CTA / MCP gallery | modelPicker、marketplace、sessionTypeAvailability… | PEEL 就地 |
| 听写 | `chat.shared.contribution` / speechToText | PEEL 就地 |
| inlineChat stub | `inlineChatSessionServiceStub` | 由 `contrib/dsh` barrel 拉起 |

**禁止**把整棵 `contrib/chat` 搬进 `contrib/dsh`；只允许薄重定向。

---

## 5. 收口优先级

1. ~~主进程 Agents 全部 `refuseAgentsWindow(log, site)`~~ ✅
2. ~~Chat 打开路径统一从 `hosts/dshChatHost` 导入~~ ✅
3. ~~Jump List / titlebar Manage / layout Modern UI 走 guards~~ ✅
4. ~~瘦身 Wave1：归档过期文档、MCP Null stub、删 `IDshApi`~~ ✅
5. ~~瘦身 Wave2–3：package strip maps / 排除 mermaid / 删 `voiceWsUrl`；peel speech·surveys·sync·editSessions·remoteAgents·defaultAccount·onboarding；磨砂默认关~~ ✅
6. ~~Wave4：Chat 入口直达 DSH；`shell` 必有（无 `replayDshBoot` 回退）；Trusted Types 策略名保留 `dshBoot`/`dshBootFallback`~~ ✅

---

## 6. 不迁清单（永远 HOOK）

- `app.ts` DI 注册与 IPC `handle`
- `argv` 字段定义
- `workbench.html` CSP
- `product.json` 品牌
- `keybindingService` 里一行策略调用
- `globalCompositeBar` 账号按钮渲染
- Chat stock 里对 `revealDshProductChat` 的调用点
