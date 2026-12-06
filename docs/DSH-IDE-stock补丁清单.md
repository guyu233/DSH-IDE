# DSH-IDE Stock 补丁清单（相对 VS Code 基线）

> 日期：2026-12-05（2026-12-06：挂接重构基线 R2 HOOK 复验）  
> 目的：把 **git 全量**触达 stock 文件的改动分成「已归房 / 必须留钩 / 待收口」，避免只收拾本会话。  
> 磁盘落点权威仍是 `DSH-IDE-架构分层.md`。工程目标是 DSH-IDE 插件产品，不是维护可合入的 VS Code fork。  
> Code/Electron 升级后按 [`DSH-IDE-重构基线.md`](./DSH-IDE-重构基线.md) §4 对本清单 HOOK/ROOM 逐项复验。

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

权威分层见 [`DSH-IDE-控制面契约.md`](./DSH-IDE-控制面契约.md) §1.0（脊柱 KEEP / 产品门 DOOR / 产品面 PEEL）。

| 层 | 现状 |
|---|---|
| **脊柱 KEEP** | `IChatService` / agents / LM / tools / `IChatSessionsService` / `IChatDebugService` / `IAgentHostConnectionsService` 等仍 DI；扩展 API 不断 |
| **产品门 DOOR** | 唯一入口 `dsh.toggleChat` → `revealDshProductChat` → `DshChatViewPane`（占用 `ChatViewId`）；`IChatWidgetService` 的 reveal/openSession 只薄改道，不返回 stock widget |
| **产品面 PEEL** | stock Chat F1/menus/welcome、ChatEditor/Debug/AgentPlugin、Models/Customizations UI、MCP contrib、Sessions 产品菜单、AgentHost electron debug、silent open 桥、Agents Settings/TOC/titlebar agentsControl、plugin F1/URL/`@agentPlugins`、marketplace 改 Null、tips/timeline/survey/exp/queue 死树、Issue AgentsWindow 默认、STT 仅 Unavailable stub — 均已收口 |

| 区域 | 策略 |
|---|---|
| A1–A3 / 悬空桥 / 重复面 | 已 ✅（清单 §5 项 7–11） |
| Agents Window | Jump List 删除；`--agents` 仍 `refuseAgentsWindow` |
| inlineChat stub | `contrib/dsh` barrel 拉起 Null |

**禁止**把整棵 `contrib/chat` 搬进 `contrib/dsh`；只允许 `revealDshProductChat` 薄钩。**禁止**再加 silent `workbench.action.chat.*` 打开桥。

---

## 5. 收口优先级

1. ~~主进程 Agents 全部 `refuseAgentsWindow(log, site)`~~ ✅
2. ~~Chat 打开路径统一从 `hosts/dshChatHost` 导入~~ ✅
3. ~~Jump List / titlebar Manage / layout Modern UI 走 guards~~ ✅ → A2 起 Jump List Agents **删除**（非仅 guard）
4. ~~瘦身 Wave1：归档过期文档、MCP Null stub、删 `IDshApi`~~ ✅
5. ~~瘦身 Wave2–3：package strip maps / 排除 mermaid / 删 `voiceWsUrl`；peel speech·surveys·sync·editSessions·remoteAgents·defaultAccount·onboarding；磨砂默认关~~ ✅
6. ~~Wave4：Chat 入口直达 DSH；`shell` 必有（无 `replayDshBoot` 回退）；Trusted Types 策略名保留 `dshBoot`/`dshBootFallback`~~ ✅
7. ~~A1–A3 产品面消去：stock Chat F1/menus、Agents Jump List、Inline empty-hint CTA、MCP gallery DI、agentsColors 主入口~~ ✅
8. ~~扩展生态保留清理：electron voice/CLI/AgentHost openNewSession/Copilot export F1 去掉；停 chatPetAchievements 副作用；删空壳 ChatViewPane / 孤儿 action / agentsWindow.ts；marketplace 打开改道 DSH。保留 `vscode.chat`/`vscode.lm` DI 与 `DshChatViewPane` 槽~~ ✅
9. ~~断线尸体续拆：删 voiceChatActions；删 pet achievements contribution；invitation 主进程 no-op + 状态机删除；gut New/Quick register；ContinueInCopilot → DSH~~ ✅
10. ~~悬空收口后再削桥并删干净：去掉 silent chat.open/newChat/fork/alias、Help/Command Center/banner/ContinueInCopilot/marketplace/MCP/session/editor 打开桥及空壳 register/Action；`revealDshProductChat` 只留 `dsh.toggleChat` + `IChatWidgetService`；产品入口只剩 `dsh.toggleChat` / DshChatViewPane~~ ✅
11. ~~重复面削干净（库存 1/2/3/4/5/6/10/12/13）：删 ChatEditor/ChatDebug/AgentPlugin 窗格与 resolver；削 Chat Sessions 产品菜单；删 `chatManagement` / `aiCustomization` UI 树与 MCP contrib；删 electron AgentHost debug/restart 与未注册 action 尸体；剥 Agent Status/Sessions/Customizations 等产品 settings 与 boot 副作用（survey/STT/queue/exp/plugin auto-update）。保留 `vscode.chat`/`vscode.lm` 脊柱与 `IChatSessionsService`~~ ✅
12. ~~脊柱/产品门收口：控制面契约 §1.0 + AGENTS/stock 清单对齐；`revealDshProductChat` 仅 DOOR；禁止再加 silent chat.open 桥~~ ✅
13. ~~剩余重复面清干净：Settings/TOC Agents chrome；plugin F1/URL/slash/welcome；titlebar agentsControl；marketplace Null；tips/timeline/survey/exp/queue 死树；Issue AgentsWindow 默认改 VS Code；STT 仅留 Unavailable stub~~ ✅
14. ~~可选 KEEP 再削：Pet 产品 UI/成就树删净（仅留接口 + Null DI）；Tip/Survey/Queue/ContextUsage chrome 删掉；ChatStatus 薄 Null；听写 UI 删、接口+Unavailable 留给 terminal voice DI~~ ✅

---

## 6. 不迁清单（永远 HOOK）

- `app.ts` DI 注册与 IPC `handle`
- `argv` 字段定义
- `workbench.html` CSP
- `product.json` 品牌
- `keybindingService` 里一行策略调用
- `globalCompositeBar` 账号按钮渲染
- `revealDshProductChat` 调用点（仅 `dsh.toggleChat` + `IChatWidgetService`）
