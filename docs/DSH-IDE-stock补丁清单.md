# DSH-IDE Stock 补丁清单（相对 VS Code 基线）

> 日期：2026-12-05（2026-12-06：挂接重构基线 R2 HOOK 复验）  
> 目的：把 **git 全量**触达 stock 文件的改动分成「已归房 / 必须留钩 / 待收口」，避免只收拾本会话。  
> 磁盘落点权威仍是 `DSH-IDE-架构分层.md`。工程目标是 DSH-IDE 插件产品，不是维护可合入的 VS Code fork。  
> Code/Electron 升级后按 [`DSH-IDE-重构基线.md`](./DSH-IDE-重构基线.md) §4 对本清单 HOOK/ROOM 逐项复验。

分类：

- **ROOM** — 已在 `platform/dsh` / `services/dsh*` / `contrib/dsh` / `dsh-ide-plugin`
- **HOOK** — 必须留在 stock（DI/入口/CSS 挂载点），只准薄注释 + 调房间 API
- **PEEL** — Agents/Copilot 剥皮残渣，行为是「关掉或改文案」，不必搬家，但要登记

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
| `platform/workspaces/.../workspacesHistoryMainService.ts` | Jump List Agents 任务已删除；Recents 过滤 agent-sessions | PEEL（A2 消产品面，非 guard 隐藏） |
| `platform/onboarding/.../onboardingTryoutHandoff.ts` | Agents tryout 拒绝 | HOOK + `DSH_AGENTS_WINDOW_DISABLED` |
| `platform/environment/*/argv.ts` | `dsh-parent-pid` CLI | HOOK（argv 定义必须在此） |
| `src/mainImpl.ts`（仓库根 `src/`，非 `src/vs/`） | 安装 parent lifecycle + borrowed tool PATH | HOOK |
| `extensions/git/src/main.ts` | `DSH_IDE_BORROWED_GIT` 优先进 `pathHints`（与 Host PATH-first `resolveExecutable('git')` 对齐；非第二套 git） | HOOK |

---

## 3. Workbench stock 钩子

| 文件 | 改动 | 状态 |
|---|---|---|
| `workbench.common.main.ts` | import dsh* contributions | HOOK |
| `browser/parts/globalCompositeBar.ts` | 账号 UI + Manage 隐藏 | HOOK + `DSH_HIDE_MANAGE_ACTIVITY` |
| `browser/parts/titlebar/titlebarPart.ts` | Manage 齿轮 | HOOK + `DSH_HIDE_MANAGE_ACTIVITY` |
| `browser/parts/auxiliarybar/auxiliaryBarPart.ts` | AuxBar 最小宽度 360（DSH 会话画布下限） | HOOK + 布局门禁 |
| `base/browser/ui/actionbar/actionbar.ts` | `getWidth` 100ms 宽度缓存（避免 sash 拖动时每个 action 的 `clientWidth` 强制全文档 layout） | HOOK + 注释 |
| `browser/parts/views/viewPaneContainer.ts` | `forceOrientation` / `hidePaneHeaders`（历史双 ViewPane 横排；产品已改单 pane 内嵌侧栏，**当前无调用方**） | HOOK（可留，待清） |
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

权威分层见 [`DSH-IDE-控制面契约.md`](./DSH-IDE-控制面契约.md) §1.0（脊柱 KEEP / 产品门 DOOR / 产品面 PEEL）。

| 层 | 现状 |
|---|---|
| **脊柱 KEEP** | `IChatService` / agents / LM / tools / `IChatSessionsService` / `IChatDebugService` / `IAgentHostConnectionsService` 等仍 DI；扩展 API 不断 |
| **产品门 DOOR** | 唯一入口 `dsh.toggleChat` → `revealDshProductChat` → `DshChatViewPane`（占用 `ChatViewId`）；`IChatWidgetService` 的 reveal/openSession 只薄改道，不返回 stock widget |
| **产品面 PEEL** | stock Chat F1/menus/welcome、ChatEditor/Debug/AgentPlugin、Models/Customizations UI、MCP contrib、Sessions 产品菜单、AgentHost electron debug、silent open 桥、Agents Settings/TOC/titlebar agentsControl、plugin F1/URL/`@agentPlugins`、marketplace 改 Null、tips/timeline/survey/exp/queue 死树、Issue AgentsWindow 默认、STT 仅 Unavailable stub — 均已收口 |

| 区域 | 策略 |
|---|---|
| A1–A3 / 悬空桥 / 重复面 | 已收口（见上表 PEEL） |
| Agents Window | Jump List 删除；`--agents` 仍 `refuseAgentsWindow` |
| inlineChat stub | `contrib/dsh` barrel 拉起 Null |

**禁止**把整棵 `contrib/chat` 搬进 `contrib/dsh`；只允许 `revealDshProductChat` 薄钩。**禁止**再加 silent `workbench.action.chat.*` 打开桥。

---

## 5. 不迁清单（永远 HOOK）

- `app.ts` DI 注册与 IPC `handle`
- `argv` 字段定义
- `workbench.html` CSP
- `product.json` 品牌
- `keybindingService` 里一行策略调用
- `globalCompositeBar` 账号按钮渲染
- `revealDshProductChat` 调用点（仅 `dsh.toggleChat` + `IChatWidgetService`）
