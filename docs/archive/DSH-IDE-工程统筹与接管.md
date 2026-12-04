# DSH-IDE 工程统筹与接管

> 生成时间：2026-12-01 15:40 左右（本地 CST）
> 口径：以**五个会话的最新结论** + **本次对 `D:\DSH-IDE` 的实机核对**为准；文档里写的历史结论如与实机不符，一律以第四节"实机核对"为准。
> 设备：GUYU（Windows）。仓库 HEAD `e3914605`（分支 `main`），工作区实际版本 1.148.0。

---

## 一、五个会话各自负责什么

这五条线不是并列的五个任务，而是同一件事的五个切面：**把 VS Code（Code-OSS 1.148）改造成 DSH 的壳，让 DSH 成为唯一的 AI 后端。**

| # | 会话 | 时间 | 负责什么 | 核心结论 | 产出 |
|---|---|---|---|---|---|
| 1 | DSH Web 与 DSH core 合作组成 DSH 整体的分析（`38457334393378818`） | 11-30 | 先把 DSH 本身讲透 | DSH = 一棵 Cordis 插件树 + 两个运行时半边（Host/Client）+ 三套约定（profile 补丁、Typert Remote + 事件流、启动图 + `/plugins`）。Web 与 core 是"同一棵树的两端"，不是两套系统 | `DSH-Web-后端接口总览.md`（38 命名空间 / 167 方法 / 20 流 / 31 事件） |
| 2 | 删除 DSH-IDE 文件并回填 VSCode 源码 3（`38457525953486338`） | 12-01 上午 | 产品身份与构建链 | 品牌统一走**显示层替换**（不改 message key，避免装中文语言包后 key 对不上导致中英杂糅）；任务栏 AUMID `com.deepseek.dsh`；产品名定为 **DSH-IDE** | `product.json`、`productBrand.ts`、`nls.ts`、构建链修复、`out/` 生产包 |
| 3 | DSH 插件机制分析（`38457539562473474`） | 12-01 下午 | 后端接线（S1） | `IAgentHostService` 这份 fork 里是 `NullAgentHostService`，三家 provider 的实现根本不在 `src/vs`。所以 S1 先做"**chat 直连 DSH**"（`IChatAgent`），AHP 留后；Agents Window 删本体、留入口，入口改为唤出 DSH 窗口；Claude/Codex/Copilot CLI 彻底移除 | `dsh-ide-plugin/host/bridge.js`、`platform/dsh/**`、`contrib/dshChat/**`、`DSH-IDE-S1落地记录.md` |
| 4 | 删除 DSH-IDE 文件并回填 VSCode 源码（`38457633942065666`） | 12-01 14:46–15:09 | 上游对照与"还能删什么" | 同一 tag 1.148.0 对照：`platform` 112/116、`contrib` 102/104、扩展 95/95 同名共有；DSH 只多 `contrib/dsh`、`platform/{chatContracts,copilotConnectors,dsh,dshHost}`。**ChatViewPane 不是死代码**（仍被 10 个文件 import，`chatWidgetService` 按 `.widget` 取值） | 差异表、可替代 ABC 分档、三条硬约束 |
| 5 | DSH-IDE 插件界面显示分析（`38457633175352578`） | 12-01 14:30–15:16 | 前端主路径 | 三套前端曾争用同一份会话（A 真 UI / B 原生外观 / C 官方桥）。决策：**B 整条物理删除、C 与 i18n 删净、A 是唯一主路径**，并把 boot 从 ViewPane 上移到工作台服务层；快捷键现为**混合模型**（保留核心 inject/invoke + dispatch 围栏 + Cursor 产品层；只删 ui-shortcuts） | `services/dshSurface/**`、`services/keybinding/common/dshKeybindingCatalog.ts`、`docs/DSH-快捷键恢复与重叠清单.md` |

另外两条只在本轮对话里出现、没有独立会话的上下文：后端施工会话 `thread/xpLeEWWhmUtv9cDZ2`（S1 的实现细节），以及本次接管。

---

## 二、工程现在的真实形态

**一句话：DSH 是宿主，IDE 是插件；IDE 窗口里有两套入口，共用同一份 DSH 会话真源。**

```
┌─ DSH Host 进程（DeepSeek Harness.exe，宿主）
│    Cordis 树：llm / sessions / agent-loop / tools / sandbox / approval
│    ├─ webServer  ── HTTP 路由表（/、/api、/plugins、/api/remote.mux）
│    ├─ connection ── Peer / 共享 Fetch / authentication 注册点
│    └─ dsh-ide 插件（profile 里 link:D:/DSH-IDE/dsh-ide-plugin）
│         ├─ GET  /dsh-ide/status
│         ├─ POST /dsh-ide/api/<ns>/<method>   （ticket → Peer → 共享 Fetch）
│         ├─ POST /dsh-ide/launch
│         └─ 写 ~/.dsh/dsh-ide-endpoint.json {port,ticket,apiPath,pid}
│                    │ HTTP 127.0.0.1 + Authorization: DshIde <ticket>
└────────────────────┼──────────────────────────────────────────
                     ▼
┌─ IDE 进程（DSH 的 Electron 运行时 + D:\DSH-IDE 作为 resources/app）
│  主进程
│    ├─ DshMainService     读 endpoint 文件 → /dsh-ide/api 信封调用 → IPC channel 'dsh'
│    └─ DshHostProxy       发现 Host、换 cookie、回环代理、WS upgrade、boot 步骤抽取
│                          └─ IPC channel 'dsh-host:boot' → {baseUrl, steps[]}
│  渲染进程（workbench document）
│    ├─ 通道一 · surface：DshHostSurfaceService（文档级单例）
│    │     attach 容器 → 按序回放 style/script → DSH 自带 dist 在 #root 里长出来
│    │     Chat 视图 = DshChatViewPane（只有壳 + 容器，没有原生控件）
│    └─ 通道二 · agent：DshChatAgentContribution
│          注册 id='dsh' 的 IChatAgent → session/create → prompt → wait 长轮询
└──────────────────────────────────────────────────────────
```

两条通道的分工要说清楚，否则会误判：

- **surface 是给人看的**：整份 DSH 客户端 dist 挂进工作台 document，UI、审批卡、工具卡全是 DSH 自己的。
- **agent 是给 VS Code 的 chat 服务看的**：`isDefault/isCore`，Ask/Edit/Agent 三模式，`session/wait` 30 秒一轮、最长 15 分钟，**非流式**。

---

## 三、代码地图（当前磁盘实况）

### IDE 侧（`D:\DSH-IDE\src\vs`）

| 模块 | 文件数 | 职责 | 状态 |
|---|---|---|---|
| `platform/dsh/` | 2 | `DSH_CHANNEL_NAME='dsh'`、`IDshMainService` 契约；`DshMainService` 读 endpoint、发 `client-request` 信封、`createSession/prompt/wait/launch` | ✅ 已接线（`app.ts:1300` 服务、`app.ts:1415` 通道） |
| `platform/dshHost/` | 2 | `dsh-host:boot` 契约 + `DshHostProxy`：Host 发现、cookie、回环代理、WS upgrade、boot 步骤抽取 | ⚠️ 见 P0-2（dist 候选路径缺 `app.asar`） |
| `workbench/services/dshSurface/` | 6 | `IDshSurfaceService`（Booting/Ready/Error）、`DshSurfaceService`（唯一一次 boot，之后 re-parent）、`dshNativeShell`（官方 shell / module loader / transport）、`dshShellChrome`（surface/frame/root + slot 块 + 骨架屏）、`dshBootReplay`（兼容回放）、`dshBootModuleDrop`（丢弃 boot 剔除模块的再注册） | ✅ 真机 Electron 已跑通；原生 shell 在 chat 容器里，无 iframe |
| `contrib/dsh/` | 3 | `dsh.contribution.ts`（只注册 surface 服务）、`dshChatViewPane.ts`（壳 + `.dsh-surface-container`）、图标 | ✅ 与文档一致（B/C 已删净） |
| `contrib/dshChat/` | 1 | 注册 `IChatAgent id='dsh'`，把 `session/wait` 的 assistant 记录投影成 `markdownContent` | ✅ 已接线；未被 surface 路径使用 |

其它相关点：`chatParticipant.contribution.ts:78` 的 `ctorDescriptor` 已换成 `DshChatViewPane`；`agentSessionsBanner.ts` 保留 `workbench.action.openAgentsWindow` 这个 id，`run` 走 `dsh.launch()`；`workbench.html` 的 CSP 已放行 `127.0.0.1:*` 且 trusted-types 白名单含 `dshBoot`。

### 插件侧（`D:\DSH-IDE\dsh-ide-plugin\`，**未纳入 git**）

`index.js`（路由 + endpoint 发布）、`host/bridge.js`（ticket / Peer / 共享 Fetch / forward）、`lib/{discover,runtime,launch,fix-out,index}.mjs`、`scripts/probe-bridge.mjs`、`cordis.patch.yml`、`package.json`。

### 遗留目录

`dsh-ide-adapter/`：**已删除**（能力并入 `dsh-ide-plugin/lib/*`）。

---

## 四、实机核对：7 条与文档不一致的事实

> 这一节是本次接管的增量价值。文档写的是"代码到位"，实机测的是"链路是否真跑过"。

**4.1 线上插件曾是旧版；本次已重启 DSH 并验证新 bridge。**
旧 DSH 进程（10:35 启动）里的 `dsh-ide` 没有 `bridge`：`/dsh-ide/status` 不返回票据，端点文件不存在，trace 没有 `peer created` / `auth provider registered`。根因是 `host/bridge.js` 代码在磁盘、进程未重新 `apply`，必须重启 DSH。
→ 本次已重启，trace 现在是 `webServer + connection injected` → `auth provider registered` → `endpoint written` → `door ready`；`ws://127.0.0.1:<DshOrigin>/api/remote.mux` 握手 101，DSH 工作区可加载。

**4.2 旧的 dist 候选路径问题已被 render 路径绕开。**
旧实现从 `dsh-web-frontend/dist` 找 index/assets，候选少一层 `app.asar`；本次改为 `DshOrigin` 直接走 Host 的 `/dsh-ide/render` 和 `/dsh-ide/asset`，HTML 与插件表由 Host 现场给出，不再依赖仓库外的 dist 目录。

**4.3 `out/` 现在必须是 bundle，不是 transpile。**
`transpile-client` 会清空 `out`，只生成 TS→JS 和资源，没有 `workbench.desktop.main.css` 与入口 bundle，单独启动会空白。本次用 `node build/next/index.ts bundle --out out` 生成完整 22 个 bundle（`workbench.desktop.main.js` 约 42 MB、CSS 约 2.1 MB）后才跑通真机。曾留下的 `out-transpile-backup` / `out-bundle` 已清理；运行只认 `out/`。

**4.4 类型检查（历史记录 471 条；当前复查 420 条），DSH 模块 0 条，但有 6 条是自己弄出来的。**
`pnpm run typecheck-client` 当时 → 471 条；当前仓库复查 → 420 条。历史分布：`TS7006` 168（Electron 无类型导致的隐式 any）、`TS2307` 55（其中 53 条是 `Cannot find module 'electron'`）、`TS2503` 105（`Electron` 命名空间缺失）。**`platform/dsh`、`dshHost`、`services/dshHost`、`contrib/dsh`、`contrib/dshChat` 全部 0 条**。
两条例外，不是 Electron 基线：
- `terminalInstallActions.ts` 5 条 `ChatConfiguration.CopilotCliCommandEnabled` 不存在 —— Copilot CLI 设置被删后遗留的引用，属于清理未收尾（同名的 test 也在引用）。
- `workbench/browser/layout.ts:15` 的 `import type { ChatHostPart } from './parts/chat/chatHostPart.js'` 指向一个不存在的文件 —— 因为是 `import type`，transpile 会擦掉，运行时无害，但类型检查一直红。

**4.5 `product.json` 的默认 chat 扩展仍是占位，不是最终产品配置。**
原 `defaultChatAgent.extensionId = "GitHub.copilot"`，扩展已物理删除，onboarding 会因 `assertDefined` 空白。本次为了让 workbench 能加载，加了占位 `deepseek.dsh-chat`（provider `dsh` / `dsh-enterprise`）和 `builtInExtensionsEnabledWithAutoUpdates: []`。这不是 DSH 的真实产品配置，后续如果恢复 A 线的产品化 onboarding，需要替换成真正的 chat agent 扩展或明确关闭 onboarding。

**4.6 `ChatViewPane` 的 `.widget` 契约裂缝仍在。**
`chatWidgetService.ts:87 / 136–144 / 164–165` 仍 `openView<ChatViewPane>(ChatViewId)` 然后取 `.widget`；而 `ChatViewId` 现在绑的是没有 `.widget` 的 `DshChatViewPane`。凡是走 `ChatViewPaneTarget` 的路径（chat move、fork、import/export、agentSessionsOpener）都会拿到 `undefined`。**不是编译错误，是运行期的静默缺口。**

**4.7 仓库没有可回滚的基线，且核心产物全部在 git 之外。**
`git status`：**3106 项**（删除 449 / 修改 1993 / 未跟踪 664），HEAD 还是 `e3914605`（8 天前的 docs 提交）。
更关键的是：`dsh-ide-plugin/**`、`docs/DSH-*.md` **都是 untracked**。一次 `git clean -fd` 就能把插件和设计文档删掉。

---

## 五、未完成清单

### P0（不做这三件，工程处于"黑灯"状态）

1. **重启 DSH，跑通 S1 链路**：确认 endpoint 文件生成 → `node scripts\probe-bridge.mjs <port>` 打印 `OK unary: session/list returned N item(s)` → IDE 里发一句话有回音。
2. **修 dist 发现**：给 `distCandidates()` 补 `join(localAppData,'Programs','DeepSeek Harness','resources','app.asar','dsh','node_modules','@deepseek-ai','dsh-web-frontend','dist')`（ProgramFiles 同理）；并让 `findDist()` 失败时**降级为"静态全部走代理"**而不是抛错——Host 自己的 `frontend-static` 本来就带 cookie 能服务同一份 dist。
3. **建基线**：要么提交一次（把插件与文档纳入版本管理），要么至少打一个 tag/备份。**在这之前不要做任何批量删除。**

### P1（骨架已定，能力还缺）

4. **AHP / Agents Window 未接 DSH**：`IAgentHostService` 仍是 Null，`agentSessions/**` 40+ 文件没有后端。要接就得实现一个真实 `IAgentHostService`，把 DSH 会话投影成 AHP 的 `RootState/ChatState`（万行级）。
5. **非流式**：现在靠 `session/wait` 长轮询，整段推。要真流式得在主进程连 `/api/remote.mux`（`ws@8.21.0` 在 `node_modules` 里），把帧转成 channel 事件。
6. **审批归属未定**：AHP 侧 VS Code 弹、DSH 侧 `$events` waterfall 弹，两边都挂会双弹。
7. **会话列表未接 UI**：`session/list` 可用，但没投到 Agents Window 列表。

### P2（收尾与韧性）

8. `ChatViewPane.widget` 契约：要么给 `DshChatViewPane` 补一个显式 `widget: undefined` 的契约声明并把三条调用路径改成走 DSH，要么把这批路径降级。
9. `product.json` 的 `defaultChatAgent` 清场（指向 DSH 或直接删）。
10. `terminalInstallActions` 的 5 条 Copilot CLI 残留引用。
11. `layout.ts` 的 `chatHostPart` 类型缺失（或补空声明）。
12. DSH 快捷键：**混合**——Host shortcuts **核心保留**（inject / `settings.open`）但 `dispatch→pass`；**ui-shortcuts 仍删**；IDE 内 Cursor 式产品层（`keychord.leader`=`Ctrl/Cmd+R`、`dsh.toggleChat`=`K/L/I`）；见 `docs/DSH-快捷键恢复与重叠清单.md`。
13. `__ModuleLoader__` 是文档级单例，boot 失败没有安全重试路径（只能重载窗口）。
14. ~~`dsh-ide-adapter/` 去重~~（已删）。

---

## 六、接手指南

### 构建与启动

```powershell
cd D:\DSH-IDE
pnpm run transpile-client        # 开发态：tsc 转译到 out/（会 clean）
node build/next/build-fast.ts    # 需要 bundle 时
pnpm run typecheck-client        # 当前基线 420 条，看增量而不是看总数
```

启动不靠 IDE 自己的 exe，靠插件：

```powershell
# DSH 内：命令面板 "Open DeepSeek Harness Window"，或
Invoke-RestMethod -Method Post http://127.0.0.1:<port>/dsh-ide/launch
```

### 验证顺序（每次都一样）

1. `Get-Content "$HOME\.dsh\dsh-ide-endpoint.json"` → 有 `port/ticket/apiPath`
2. `node dsh-ide-plugin\scripts\probe-bridge.mjs <port>` → `OK unary: session/list ...`
3. IDE 窗口：surface 能出 DSH 界面；agent 通道在 Chat 面板能发一句话
4. 关掉侧栏再打开 → 不能白屏（验证 re-parent 而不是二次 boot）

### 三条边界合同（改代码前先看这一节）

| 层 | 允许 | 禁止 |
|---|---|---|
| 视图（`contrib/dsh`） | 给容器、layout、订阅状态 | `ipcRenderer`、`document.head/body`、`new Function`、`__DSH_*` |
| 工作台服务（`services/dshHost`） | IPC、boot 回放、document 级回收、re-parent | 依赖具体 ViewPane |
| 主进程（`platform/dshHost`） | 发现、cookie、回环代理、WS、boot 抽取 | 向前端暴露 Host 地址/凭据 |

### 红线

- **不要**另起一个 Cordis 根、不要绕过 Remote 直接读会话文件（会破坏"同一份会话真源"）。
- **不要**把 DSH 的 `staticModules` 重新打包（会拿到第二套 React，slot 系统打架）。
- Host shortcuts：**核心可加载**，键盘必须 `dispatch→pass`；**不要**恢复 ui-shortcuts / 焦点岛 / 空 stub。IDE 按键只走 `contrib/dsh/browser/keybindings/` + `keychordLeader` / `dshKeybindingPolicy`；Host 命令用 `invokeDshShortcutCommand`。
- **不要**在没建 git 基线前做批量删除。
- **不要**指望 `pnpm run compile`：420 条既有类型错误挡着，只用 `transpile-client` + `build-fast`。

---

## 七、建议的推进顺序

1. **P0-1 + P0-2 一起做**（改 dist 候选 + 降级，然后重启 DSH 一次，把 S1 与 A 线一起验掉）。验收：endpoint 文件出现、probe 通过、IDE 里 surface 与 agent 两条通道都有输出。
2. **P0-3 建基线**（提交/打 tag）。验收：`git status` 干净、插件与文档进版本库。
3. **P1-5 真流式**（接 `/api/remote.mux`）。这是体验分水岭：现在的 30 秒轮询让 chat 看起来像"憋一大段再吐"。
4. **P1-4 AHP**：只有在确认要恢复 Agents Window 语义时才做；否则保持"两条通道"即可。
5. **P2 收尾**：契约裂缝、product.json、Copilot 残留、adapter 去重。

---

## 八、接手声明

从本轮起，这个工程按上面这套结构维护：**surface 是唯一 UI 主路径，agent 是唯一原生 chat 后端，DSH 是唯一 AI provider，B/C 两条线不再存在，任何"开关式回退"都不加。** 变更一律按第六节的三条边界合同落位，验证一律走"endpoint → probe → 两条通道"三步。
