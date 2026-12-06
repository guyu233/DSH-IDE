# dsh-ide

**DSH-IDE** is DSH’s editor product, delivered as this Host plugin. It adds **Editor / 编辑器** to a Session’s More menu in DeepSeek Harness: open or focus the DSH-IDE window for the Session’s workspace. No workspace directory means the menu item stays hidden; a second click reuses the existing window. Configure `appDir` only when the compiled application is outside the default checkout, and `autoLaunch` only if the IDE should start with DSH. The plugin owns the local, ticket-protected Door and cleans up the IDE process tree when DSH exits.

**DSH-IDE** 是 DSH 的编辑器产品，以本 Host 插件交付。它在会话「更多」菜单加入 **Editor / 编辑器**：按会话工作目录打开或聚焦 DSH-IDE 窗口。没有工作目录时不显示入口，再次点击复用已有窗口。仅当编译产物不在默认 checkout 时才配置 `appDir`；需要随 DSH 自动启动 IDE 时才开启 `autoLaunch`。插件持有本机票据门，并在 DSH 退出时清理 IDE 进程树。

本插件做两件事：

1. **在会话头部的「更多操作」菜单里放一个「编辑器」入口**：点了会在 DSH 的 Electron 运行时上再开一个 DSH-IDE 窗口。
2. **开一个门（Door）**：DSH-IDE 窗口只通过这个门和 DSH 说话，没有第二条通路。

## 结构

```
index.js            装配：解析 IDE 程序位置、挂门、发布端点、拉起 IDE、注册 ide.* 工具
client.js           浏览器半边：Session/Workspace「编辑器」+ window.__DSH_IDE__
locale/*.json       插件 catalog/meta（runtime 文案在 client.js DICT，两边由 probe 同步）
host/paths.mjs      门路径表（唯一权威）
host/door.js        门：路由注册与转发（验票 / render / api / ws / launch / inbox）
host/inbox.mjs      Host→IDE 反向能力队列（工具 execute 等待 IDE 回传）
host/tools.js       模型工具：diagnostics / openFile / showDiff / buffers
host/auto-context.mjs  自动上下文 + 写后诊断回灌
host/open-routes.mjs  open-in-app 同形 apps/launch
host/bridge.js      身份：唯一 owner Peer + 票据认证
host/ticket.mjs     票据生成与 Authorization 解析
host/http.mjs       JSON 回复与 Fetch 响应管道
lib/endpoint.mjs    $DSH_HOME/dsh-ide-endpoint.json（默认 ~/.dsh）唯一读写点
lib/scrub-env.mjs   scrub + 去 ELECTRON_* + DSH_PARENT_PID
lib/borrow/         唯一借用入口（discover / catalog / electron / materialize / shims）
lib/*.mjs           fix-out、launch、lifecycle、endpoint、app-dir
```

## 数据链路

```
菜单 / IDE launch
  → POST /dsh-ide/launch  { app: "dsh-ide", path? }
  → door（owner Peer 或 DshIde 票据）
  → start → discoverDsh → scrub env → spawn IDE[…, path]
  → 复用已有 IDE 时 prepare({ skipMaterialize: true })：不重做 hardlink/prune/fixOut
  → 冷启动 materializeBorrow + 子进程 fixOut（out-stamp 跳过重复走树）
  → 写 endpoint.json（$DSH_HOME 或 ~/.dsh；port/ticket/paths/pid/idePid/borrowManifest）

IDE 主进程 DshLink
  → 读同一 endpoint.json
  → /dsh-ide/{render,api,asset,web,ws,routes,hello,ide/inbox,ide/result} + Authorization: DshIde <ticket>
  → hello.state 仅 phase/at/reason/pid/error（IDshLaunchState）
  → 工作台长轮询 inbox，执行 ide.* 能力后 POST result
```

## 门上的路由

| 路由 | 方法 | 用途 |
| --- | --- | --- |
| `/dsh-ide/hello` | GET | 探活 + 返回 IDE 需要的路径表 |
| `/dsh-ide/render` | GET | 用插件自己的 Peer 渲染 DSH 首页 HTML |
| `/dsh-ide/asset/*` | GET | 转发 `/assets/*`、`/plugins/*` 等静态资源 |
| `/dsh-ide/api/*` | POST | 转发 RPC，用插件自己的 Peer 执行 |
| `/dsh-ide/ws` | 升级 | 原样转发 `/api/remote.mux` 的 WebSocket |
| `/dsh-ide/web/*` | * | 按 Host 路由表转发 DSH 页面和插件所需的 Web 路由 |
| `/dsh-ide/routes` | GET | 返回 Host 的 exact/prefix/upgrade 路由快照 |
| `/dsh-ide/apps` | GET | 与官方 `/open-in-app/apps` 同形：`{ "apps": ["dsh-ide"] }` |
| `/dsh-ide/launch` | POST | 与官方 `/open-in-app/open` 同形：`{ "app": "dsh-ide", "path": "<绝对目录>" }` |
| `/dsh-ide/ide/inbox` | GET | IDE 长轮询：取一条 Host→IDE 能力任务（`ide.*` 工具）；空则超时返回 `job: null` |
| `/dsh-ide/ide/result` | POST | IDE 回传能力任务结果，唤醒对应 `ide.*` 工具的 `execute` |

普通门路由要求票据：`authorization: DshIde <ticket>`。`apps` / `launch` 与官方 open-in-app 相同：WebServer `auth: required` + **owner Peer**（页内会话，或 IDE 的 `DshIde` 票据）。
`/dsh-ide/api/*` 的转发请求体按 Host `/api` bridge 的 300 MiB 上限做边界检查；票据比较使用 `timingSafeEqual`。

### IDE→DSH 四层（契约 §1.1）

| 层 | 内容 |
| --- | --- |
| 自动上下文 | `systemPrompt.context`：活动文件/光标/打开标签；写后 `ide.format` + Problems 回灌（大块可 spill） |
| 忽略 | 工作区根 `.dshignore`（gitignore 子集）挡住 ide.*/@ 相关读取；终端/bash 不挡 |
| 显式附加 | F1 / 快捷键：`@Selection` `@File` `@Folder` `@Diagnostics` `@Diff` `@Terminal` → `compose` |
| 模型工具 | `ide.diagnostics` / `ide.openFile` / `ide.showDiff` / `ide.buffers`（inbox 执行） |
| 人机 UI | Diff 接受/拒绝（`dsh.acceptProposedDiff` / `dsh.rejectProposedDiff`）、SCM、Debug/Tasks（不做 tool） |

`execute` 只入队 inbox；IDE 主进程持票长轮询，工作台跑 VS Code 服务后 POST result。票不出渲染进程。内部能力 `ide.context`（自动上下文）不是模型工具。

## 票据与端点文件

插件启动时生成一张票，写到 `$DSH_HOME/dsh-ide-endpoint.json`（默认 `~/.dsh/…`，与 IDE 侧一致）：

```json
{
  "version": 1,
  "host": "127.0.0.1",
  "port": 63982,
  "ticket": "…",
  "renderPath": "/dsh-ide/render",
  "apiBase": "/dsh-ide/api",
  "assetBase": "/dsh-ide/asset",
  "wsPath": "/dsh-ide/ws",
  "pid": 12345,
  "idePid": 67890
}
```

- `pid`：DeepSeek Harness（插件宿主）进程号  
- `idePid`：已拉起的 IDE 根进程号（未拉起时为 `null`）

票据只在磁盘上露一次，HTTP 响应里不再回显。DSH-IDE 主进程读这个文件，渲染进程看不到它。
插件卸载或宿主进程退出时会：**杀掉 IDE 进程树** + **删除端点文件**，避免留下
`%LOCALAPPDATA%\dsh-ide\vscode-data` / runtime 硬链接占用。路由注册用 `ctx.effect` 包住，
卸载时整批摘掉，不会出现 `duplicate prefix route`。

## 进程生命周期

IDE 由本插件 `lib/launch.mjs` 拉起，并带上：

- 环境变量 `DSH_PARENT_PID=<HarnessPid>`
- 环境变量 `VSCODE_DEV=1`：产物是源码 `out/` 树，必须按开发态解析 `node_modules` 与 per-file CSS import map；否则 TextMate 会去找不存在的 `node_modules.asar`，布局 CSS 也会退化
- 参数 `--dsh-parent-pid=<HarnessPid>`

双保险：

1. **宿主侧**（`lib/lifecycle.mjs`）：跟踪 `idePid`；Cordis 卸载、`SIGINT`/`SIGTERM`/`exit` 时 `taskkill /T /F`（Windows）杀 IDE 树并 `clearEndpoint`。信号处理只负责清理，不抢 DSH 自己的退出流程。
2. **IDE 侧**（`src/vs/platform/dsh/electron-main/dshParentLifecycle.ts`，在 `mainImpl` 最早接入）：每秒探测父进程；父进程不在则 `app.quit()`，超时强制退出，释放 `code.lock` 与用户数据句柄。

因此 DeepSeek Harness 正常退出或被强杀后，不应再留下 IDE 孤儿进程或文件占用。

## 「编辑器」= open-in-app × VS Code 开文件夹

不必自己管窗口。两件事拼起来就够：

| 半边 | 做什么 |
|---|---|
| **DSH open-in-app** | 解析会话目录，POST `{ app, path }`，Host `spawn(exe, […, path])` |
| **VS Code 开文件夹** | 收到路径后打开该 folder；同一 `user-data-dir` 下已有窗口则单实例聚焦 |

本插件只是把 open-in-app 的 `exe` 换成自己的 IDE（官方 catalog 写死，挂不进 `/open-in-app/open`），线协议同形：

```
selectSessionDirectory(session)
  → POST /dsh-ide/launch  { "app": "dsh-ide", "path"?: "<绝对目录>" }
  → Door decideOpenIde（对齐 Cursor IDE↗ / Z3t）:
       无活 IDE            → cold GUI + path
       已活且同工作区/无 path → CLI focus（不开新窗、不重开文件夹）
       已活且另一目录         → CLI + path（单实例交接打开/聚焦该 folder）
```

无工作目录不显示菜单。客户端若 `__DSH_IDE__.getWorkspace()` 已是该目录则省略 `path`（纯聚焦）。

若上游日后给 catalog 加 `cli('dsh-ide')`，可把 `scripts/dsh-ide-open.mjs` 挂 PATH，Editor 就能改打真正的 `/open-in-app/open`。

## 借用层（`lib/borrow/`）

所有「从 DSH 桌面端安装目录借用」的资源统一走这一层，启动时 `materializeBorrow()`：

| 资源 | 方式 | 落点 |
|---|---|---|
| Electron exe / dll / pak / locales / LICENSE* | hardlink / junction | `%LOCALAPPDATA%/dsh-ide/runtime/<ver>` |
| `icon.png` / `tray.ico` | hardlink | `%LOCALAPPDATA%/dsh-ide/runtime/<ver>/resources/` |
| `rg.exe` | hardlink 进 IDE 树 | `node_modules/@vscode/ripgrep-universal/bin/win32-x64/` |
| node-pty `.node` + `conpty.dll` + `OpenConsole.exe` | hardlink（可 `.native` 回退） | `.node` → `node_modules/node-pty/build/Release/`；`conpty.dll`/`OpenConsole.exe` → `build/Release/conpty/`（与 conpty.node 旁路一致）；成功后 prune 外架构含 `third_party/.../win10-arm64` |
| Node / pnpm / Python | 绝对路径 + `%LOCALAPPDATA%/dsh-ide/bin` 下的 `node.cmd` / `pnpm.cmd` / `python.cmd` / **`dsh-ide.cmd`** | 写入主进程、Extension Host、**集成终端** 的 `PATH` 最前 |
| 系统 `git` | PATH-first 解析（与 Host `resolveExecutable('git')` 同思路；**非** Desktop 打包）→ `DSH_IDE_BORROWED_GIT` + `git.cmd` shim | PATH + SCM `pathHints` 钉死同一绝对路径 |
| `dsh.cmd` | 安装目录 `resources/runtime/cli/bin` | 同上，终端可直接打 `dsh`（勿当 Node 启动器） |
| `@deepseek-ai/*` client / asar / unpacked | 绝对路径 + env | IDE hybrid：in-tree 优先，allowlist 包可走 host-asar（`DSH_IDE_HOST_ASAR=0` 关闭） |
| `versions.json` / `runtime.json` | 绝对路径 + manifest `desktopToolchain` | 诊断 / 最低版本守卫 |

清单写到 `%LOCALAPPDATA%/dsh-ide/borrow-manifest.json`，并在 endpoint 里带 `borrowManifest`。  
成功借到 rg / pty 后会 **prune** IDE 树里其它架构的冗余二进制。目录表在 `lib/borrow/catalog.mjs`。  
注意：不用 Desktop 自带的 `runtime/bin/node.cmd`（它会设 `ELECTRON_RUN_AS_NODE`）；shim 指向 primary-runtime 的 `node.exe`。

## 复用清单（能借就借）

| 能力 | 复用谁 | 本插件还自研什么 |
|---|---|---|
| 桌面端安装资源 | `lib/borrow`（上表） | 目录表 + 物化 + manifest |
| 会话工作目录 | `@deepseek-ai/dsh-api-session-controller/client/directories`（`selectSessionDirectory` / `sessionDirectory`） | 仅保留 fallback；Workspace `sessionIds→path` |
| 打开文件夹 / 聚焦 | VS Code 单实例 + CLI 末尾 `path`（≈ `code <folder>`） | 不维护 HWND |
| 凭据 scrub | `@deepseek-ai/dsh-subprocess.scrubbedParentEnv`（可解析时） | 本地同规则；另剥 `ELECTRON_*` 身份标记并打 `DSH_PARENT_PID`（上游 open-in-app 仍会泄漏 `ELECTRON_RUN_AS_NODE`） |
| launch body / 目录校验 | open-in-app 同形 `{ app, path }` + 绝对目录 `stat` + 64KiB body | 路由挂在 `/dsh-ide/*`（catalog 写死挂不进官方） |
| 应用探测 / 图标 /「在应用中打开」子菜单 | **不复刻** — 官方 `open-in-app` 已有 | 单行「编辑器」直达本 IDE |
| Door / Peer / 生命周期绑 Host | 本插件职责 | 无法用 open-in-app 替代（IDE 要 ticket + parent 退出） |
| `fix-out` | 本插件职责 | Code-OSS 挂到借用 Electron 的专有补丁 |

## 文案双源

| 源 | 用途 |
|---|---|
| `locale/*.json` | **catalog**：Host 插件目录/meta（`title` / `description` + 菜单字符串） |
| `client.js` `DICT` | **runtime**：ModuleLoader 浏览器半边注册给 `locale`；无法 `require` 包内 JSON |

两边字符串必须一致；`scripts/probe-locale-sync.test.mjs` 校验 en/zh 全量键值。

## 浏览器半边对外接口

`client.js` 在 DSH 页面挂载后设置只读的 `window.__DSH_IDE__`，并向 `session`、`sessionHeader`
和 `workspace` 三个目标注册菜单项（图标由 `contextMenu.icon` slot 提供）。
它不注册头部工具栏按钮，也不注册 `shell.overlay` 浮层，因此在插件页等非会话页面
不会有任何悬浮控件。

```js
__DSH_IDE__.compose(text)      // 把文本放进 DSH 输入框，返回是否成功
__DSH_IDE__.focus()            // 聚焦输入框
__DSH_IDE__.setWorkspace(path) // IDE → DSH 投影当前 workbench 目录；派发 dsh-ide:workspace
__DSH_IDE__.getWorkspace()     // 读取最近一次 setWorkspace 的路径（无则 null）
```

DSH-IDE 的三条命令（发送选中内容 / 发送当前文件 / 发送当前文件的问题）
只通过这个对象和 DSH 交互。会话归属 DSH：需要会话列表就调主进程的
`session/list`，不在页面里猜。

## 配置

| 字段 | 默认 | 说明 |
|---|---|---|
| `appDir` | 自动 | IDE 应用目录（必须同时有 `package.json` 和 `out/main.js`）。缺省依次尝试 `config.appDir` → `DSH_IDE_APP_DIR` → 插件内 `app/` → 插件目录的上级 |
| `autoLaunch` | `false` | 为 `true` 时 DSH 就绪 1.5s 后自动拉起 IDE 窗口 |

## 自检

探测脚本留在仓库、**不打进插件包**（`package.json` `files` 仅含 `scripts/dsh-ide-open.mjs`）。在插件根目录执行：

```powershell
node scripts/probe-open-path.test.mjs
node scripts/probe-auth-header.test.mjs
node scripts/probe-endpoint-path.test.mjs
node scripts/probe-endpoint-mode.test.mjs
node scripts/probe-locale-sync.test.mjs
node scripts/probe-scrub-env.test.mjs
node scripts/probe-launch-reuse.test.mjs
node scripts/probe-out-stamp.test.mjs
node scripts/probe-borrow.test.mjs
node scripts/probe-system-git.test.mjs
node scripts/probe-host-asar-guards.test.mjs
node scripts/probe-door-paths.test.mjs
# 改 locale/*.json 后同步进 client.js DICT：
node scripts/sync-client-locale.mjs
# Host 已发布 endpoint 时：
node scripts/probe-bridge.mjs
node scripts/probe-apps.test.mjs
# 可选（会拉起/聚焦 IDE；冷启动慢时设 DSH_IDE_PROBE_LAUNCH=0 跳过）：
node scripts/probe-launch-focus.test.mjs
```

离线 probe 不依赖 Host；`probe-bridge` 验证 `hello` → `render` → `session/list` → WS 101；`probe-apps` 验 catalog。
`probe-launch-focus` 会打真实 launch（20s 超时）；改 Host 插件后需重载才能吃到 skipMaterialize / out-stamp。
locale：`locale/*.json` 为 catalog 真相源，`client.js` DICT 为浏览器运行时副本（`sync-client-locale.mjs` 生成）。

## 边界

- 不做 `import 'electron'` 的代码级替换：Electron API 只存在于 Electron 主进程内部。这里接管的是**启动期**——让 IDE 的 `resources/app` 由 DSH 的 Electron 加载。
- 不修改 DSH 的 `resources/app.asar`，官方更新不会覆盖本方案；升级后 runtime 版本变化会被探测发现，自动重建副本。
- 第二次点击按钮时，VS Code 的单实例锁会把请求转交给已运行的窗口并置前，不会开第二个实例。
