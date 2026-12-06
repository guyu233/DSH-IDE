# dsh-ide

**DSH-IDE** is DSH’s editor product, delivered as this Host plugin. It adds **Editor / 编辑器** to a Session’s More menu in DeepSeek Harness: open or focus the DSH-IDE window for the Session’s workspace. No workspace directory means the menu item stays hidden; a second click reuses the existing window. Configure `appDir` only when the compiled application is outside the default checkout, and `autoLaunch` only if the IDE should start with DSH. The plugin mounts a Host **EditorPeer** session and cleans up the IDE process tree when DSH exits.

**DSH-IDE** 是 DSH 的编辑器产品，以本 Host 插件交付。它在会话「更多」菜单加入 **Editor / 编辑器**：按会话工作目录打开或聚焦 DSH-IDE 窗口。没有工作目录时不显示入口，再次点击复用已有窗口。仅当编译产物不在默认 checkout 时才配置 `appDir`；需要随 DSH 自动启动 IDE 时才开启 `autoLaunch`。插件挂载 Host **EditorPeer** 会话，并在 DSH 退出时清理 IDE 进程树。

本插件做两件事：

1. **在会话头部的「更多操作」菜单里放一个「编辑器」入口**：点了会在 DSH 的 Electron 运行时上再开一个 DSH-IDE 窗口。
2. **挂载 EditorPeer 会话**：IDE 以 `principal.kind: 'editor'` 连上 Host；无借 owner、无产品路径 HTTP 反代门。

## 分层（一事一房）

边界不可逾越；层内可增删实现。`index.js` **只装配**。

```
index.js                 薄装配：挂 L2→L4（L1 由 ModuleLoader 加载 catalog/client）
catalog/                 L1 产品入口：client.js + locale（菜单 / __DSH_IDE__）
launch/                  L2 γ：安装期 borrow + 运行时只 CLI
  install-prepare.mjs    全量 materialize + ready-stamp.json
  borrow/                Desktop Electron / rg / pty / shims
  controller.mjs         install / repair / start（戳门）/ teardown
peer/                    L3 EditorPeer（终态；无 door.js / ticket.mjs）
  attach.mjs             createEditorPeer + 无票 endpoint + credential 文件
  bridge.js              EditorPeer mount（fail-closed；无 owner 借用）
  install-editor-peer-contract.mjs  旧 Desktop lib 上安装同合同（非借 owner）
  session.mjs            控制面方法（hello/launch/inbox…）
  credential.mjs         DshEditor Authorization
  endpoint.mjs           无票发现 + 独立 credential 文件
  paths.mjs / http.mjs / body.mjs / when-port.mjs
  open-path.mjs / open-routes.mjs
agent/                   L4 ide.* 工具 + auto-context
  attach.mjs             tools.register + systemPrompt 钩子
shared/trace.mjs         非业务日志
scripts/                 probe（不打进插件包，除 dsh-ide-open.mjs）
```

| 层 | 允许 | 禁止逾越 |
|---|---|---|
| L1 Catalog | 菜单、compose 桥、workspace 投影、调 open | 持凭据；borrow；注册 `ide.*` |
| L2 Launch | 安装期 borrow、scrub、CLI spawn/focus、杀树、`appDir` | 热路径 materialize；Mux/RPC；`tools.register` |
| L3 Peer | EditorPeer 挂载、无票发现、控制面方法、credential 文件 | spawn Electron；拼 systemPrompt |
| L4 Agent | `ide.*`、auto-context、写后 format/diag | 决定 cold/focus；写 borrow-manifest |

依赖方向：`L1 → EditorPeer 控制面 → L3 → L2 start`（L1 不 import L2）；`L4 → L3`（经 inbox 语义）；`L4 ↛ L2`。

## 数据链路

```
插件 apply
  → launch.install → discoverDsh + materializeBorrow(full) + ready-stamp.json
  → connection.createEditorPeer → 无票 endpoint.json + editor-credential.json

菜单 / IDE launch
  → POST /dsh-ide/launch  { app: "dsh-ide", path?, focus? }
  → EditorPeer 控制面（auth: required；editor credential 或 page owner）
  → launch.start → await installInFlight → assertReadyStamp → stamp-only CLI

IDE 主进程 DshLink / DshOrigin
  → 读无票 endpoint + credential（仅主进程）
  → 控制面：/dsh-ide/{hello,render,routes,apps,launch,ide/inbox,ide/result}
  → 数据面：Origin 直连 Host /api、/assets、mux（无 /dsh-ide/web loopback）
```

## 路由 → EditorPeer 方法对照

| 旧 Door 路由 | 终态 | 运输 |
| --- | --- | --- |
| `/dsh-ide/hello` | EditorPeer **hello** | 控制面 HTTP（editor auth） |
| `/dsh-ide/render` | EditorPeer **render**（`readResource`） | 控制面 HTTP |
| `/dsh-ide/routes` | EditorPeer **routes** | 控制面 HTTP |
| `/dsh-ide/apps` | EditorPeer **apps** | 控制面 HTTP |
| `/dsh-ide/launch` | EditorPeer **launch** → L2 `start` | 控制面 HTTP |
| `/dsh-ide/ide/inbox` | EditorPeer **inbox.take** | 控制面 HTTP（L4 语义不变） |
| `/dsh-ide/ide/result` | EditorPeer **inbox.complete** | 控制面 HTTP |
| `/dsh-ide/api/*` | **退役** → Host `/api/*` | Origin 直连 + editor credential |
| `/dsh-ide/asset/*` | **退役** → Host `/assets` 等 | Origin 直连 |
| `/dsh-ide/web/*` | **退役**（无 loopback 双转发） | Origin 直连 Host 路径 |
| `/dsh-ide/ws` | **退役** → `/api/remote.mux` | Origin 直连 upgrade |

鉴权：`authorization: DshEditor <credential>`。L1 页面 `POST /dsh-ide/launch` 仍可用 Host page **owner** Peer（same-origin）；IDE 主进程只用 editor credential。

### IDE→DSH 四层（契约 §1.1）

| 层 | 内容 |
| --- | --- |
| 自动上下文 | `systemPrompt.context`：活动文件/光标/打开标签；写后 `ide.format` + Problems 回灌 |
| 忽略 | 工作区根 `.dshignore` |
| 显式附加 | F1 / 快捷键 → `__DSH_IDE__.compose` |
| 模型工具 | `ide.diagnostics` / `ide.openFile` / `ide.showDiff` / `ide.buffers` |
| 人机 UI | Diff 接受/拒绝、SCM、Debug/Tasks |

## 发现与凭据（分离）

**产品 endpoint**（无 ticket）`$DSH_HOME/dsh-ide-endpoint.json`：

```json
{
  "version": 2,
  "host": "127.0.0.1",
  "port": 63982,
  "peerId": "…",
  "authScheme": "DshEditor",
  "renderPath": "/dsh-ide/render",
  "apiBase": "/api",
  "assetBase": "/assets",
  "wsPath": "/api/remote.mux",
  "pid": 12345,
  "idePid": 67890
}
```

**Editor credential**（仅主进程）`$DSH_HOME/dsh-ide-editor-credential.json`：`{ "credential": "…", "peerId": "…", "authScheme": "DshEditor" }`。

渲染进程看不到 credential。插件卸载或宿主退出时会：杀掉 IDE 进程树 + 清除 endpoint 与 credential。

Desktop 必须带同合同的 `@deepseek-ai/dsh-client-connection`（`createEditorPeer`）；缺失则 fail-closed，**不**回退借 owner。

## 进程生命周期

IDE 由 **L2** `launch/launch.mjs` 拉起，并带上：

- `DSH_PARENT_PID=<HarnessPid>`
- `VSCODE_DEV=1`（源码 `out/` 树）
- `--dsh-parent-pid=<HarnessPid>`

双保险：

1. **宿主侧**（`launch/lifecycle.mjs`）：跟踪 `idePid`；退出时 `taskkill /T /F`（Windows）并经 Peer 钩子清除发现文件。
2. **IDE 侧**（`src/vs/platform/dsh/electron-main/dshParentLifecycle.ts`）：父进程不在则退出。

## 借用（L2 `launch/borrow/`）

所有「从 DSH 桌面端安装目录借用」的资源统一走这一层。**仅安装期** `installPrepare` → `materializeBorrow()`；热路径不 materialize。清单写到 `%LOCALAPPDATA%/dsh-ide/borrow-manifest.json`。

## 浏览器半边（L1）

`catalog/client.js` 在 DSH 页面挂载后设置只读的 `window.__DSH_IDE__`，并向 `session`、`sessionHeader`、`workspace` 注册菜单项。打开编辑器经 `POST /dsh-ide/launch`（EditorPeer 控制面），不直接调 L2。

```js
__DSH_IDE__.compose(text)
__DSH_IDE__.focus()
__DSH_IDE__.setWorkspace(path)
__DSH_IDE__.getWorkspace()
__DSH_IDE__.runCommand(id, ...args)  // → IDE dsh-ide:command（人机 UI）
```

## 配置

| 字段 | 默认 | 说明 |
|---|---|---|
| `appDir` | 自动 | 须同时有 `package.json` 和 `out/main.js` |
| `autoLaunch` | `false` | 为 `true` 时 Peer 发布 discovery 且 ready-stamp 有效后拉起 IDE（无定时器） |

就绪戳：`%LOCALAPPDATA%/dsh-ide/ready-stamp.json`。Desktop 版本/根变化或缺少 `out/cli.js` 时戳失效；`start` 失败并提示 reload/repair，**不会**在点击路径上偷跑 materialize。

## 自检

探测脚本留在仓库、**不打进插件包**。推荐：`pnpm run dsh:probe-plugin`（仓库根）。

说明：`probe-apps` / `probe-launch-focus` / `probe-bridge` 需活 Host（L3 在线）；离线探针覆盖路径同步、无票 endpoint、auth、open-routes、边界。

## 边界

- 不做 `import 'electron'` 的代码级替换：接管的是**启动期**。
- 不修改 DSH 的 `resources/app.asar`。
- 第二次点击由 VS Code 单实例锁聚焦，不开第二实例。
- **L3 = EditorPeer 终态**（方案 D / δ）；禁止 Door+Peer 产品双轨。
