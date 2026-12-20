# 2026-12-16 · 外部调研：dsh-gufa-code（古法编程）可借鉴机制

> 来源：<https://github.com/liujiangnanchenjbguo/dsh-gufa-code>；本地调研克隆 HEAD `e7f6a33`（v1.3.237，2026-12-08），仅在临时目录 `C:\Users\xiaow\AppData\Local\Temp\dsh-gufa-code` 查看，不入仓。
> 定位：外部 **DSH Web 客户端插件**（纯浏览器 overlay + Monaco + 官方会话停靠；无 Code-OSS、无 Extension Host、无独立 Electron 窗口）——与 DSH-IDE 路线不同。本文只记可借鉴机制与不适用项，**不新增/不改任何锁定决策（Q1–Q53）**；涉及 DSH API 的以本仓 pinned DSH `0.3.0-alpha.1`（741a7ae1）源码复核为准（它声明 `engines.dsh >=0.2.1-rc.1`）。

## 0. 它是怎么做的（一句话版）

一个 DSH bundle 插件：Host 半（`index.js`，`inject=['webServer','connection']`）挂一个 `/gufa-code` HTTP/SSE/WS 能力面（fs / git / ssh / 终端 / Pyright LSP / ESLint / 轻量 chat）；Client 半是单个 `client.js`（861KB，16 个 `src/client/*.js` 直接按文件名拼接成 `window.__ModuleLoader__.load` lazy-CJS factory，`scripts/build-client.mjs`）；IDE 以 `shell.overlay` 全屏覆盖层呈现，右侧 AI 用 DOM 浮层把**仍挂载在页面里的官方 DSH 会话根** `position:fixed` 停靠过来（`src/client/60-dock.js`）；Monaco/xterm 离线 vendor 进包（`vendor/`），桌面悬浮窗靠三平台原生 helper 二进制（`desktop/float/`）。

## 1. 值得借鉴的机制（按可复用度排序）

### A1 · DSH Web 插件 HTTP/WS 接入 + 鉴权模式（高）

- 路由用 `ctx.effect(() => ctx.webServer.register(...))` 挂、卸载自动回收；WS 用 `ctx.webServer.registerUpgrade(...)`（`host/context.js:273,317,359`）。
- 鉴权直接复用 `ctx.connection.requestRejection(req)`（`host/context.js:76` `authorize`），终端等长连接再加本机/同源围栏 `localRequestAllowed`（`:84`）。
- 开外部 WebView 窗口/实例窗口时用 `connection.authenticatedUrl(base)` 一次性登录 URL（`host/app-window.js:45-49`）——**不复制 Cookie、不自己造登录**。
- 安全模型：所有 `fs.*` 路径必须落在「已打开项目根」白名单 `ProjectRegistry`（`host/context.js:106`，`realpath` 规范化，只认用户显式 open/create 过的目录），防止变成任意路径读写器。
- **对 DSH-IDE 的用法**：任何未来需要从 web 侧/辅助窗口访问控制面的场景可参考“同源鉴权 + 白名单根”两件套；我们的 wire 协议仍按 Q30/Q43/Q44 走 DSH RPC 信封，不照抄它的 `{ok,value}` 自定义信封。

### A2 · 终端真实 PTY 直接借 DSH `ctx.subprocess.spawnTerminal()`（高，与 W0-1 互证）

- `host/terminal.js:387-403, 471-488`：`requireSubprocess(env).spawnTerminal(...)` 拿 PTY handle（output / write / resize / terminate / done），**插件内不依赖 node-pty**；本地实现走 DSH 自带 node-pty（W0-1 已核实 `dsh-subprocess-local` 的 `spawnTerminal`）。
- 细节可参考：终端按项目 root 分组（每 root 上限 8）、2MB 输出环缓冲 + `since` 字节偏移做 WS 断线回放、WS 短期票据（`WS_TICKET_TTL_MS = 120_000`，`:56,699`）。
- 桌面壳踩坑记录：`dsh-app://` 页面下相对 fetch 被缓冲、WS 下行不达 → 终端输出改直连 `127.0.0.1:<port>` 的 `/gufa-code/terminal-stream` SSE（`:824`，票据鉴权+CORS），页面侧从 `globalThis.__DSH_TRANSPORT__.streamBaseUrl` 取真实基址（`src/client/00-core.js:831-836`）。
- **对 DSH-IDE 的用法**：`spawnTerminal` 实际用例已见（我们 Q12 只借 subprocess；DSH-IDE 终端仍在 VS Code workbench 的 ptyHost 内，不换归属）；`dsh-app://` + `__DSH_TRANSPORT__` 这条坑如果 DSH 前端零件在桌面壳里遇到同类传输问题可回查（先对本仓 DSH 源码复核）。

### A3 · 官方会话「零协议」复用：只浮 DOM，不重写聊天（中；思路借鉴，实现不照搬）

- 进入 IDE 时只切回官方会话并让 `shell.overlay` 盖住，官方会话组件树**保持挂载**；`60-dock.js:7,18,72,218` 用 `[data-conversation-scroll]` → `closest('[data-phase]')` 找到官方会话根，**只改根节点 inline style** 设成 `position:fixed` 浮到右栏占位；覆盖 `--dsh-chat-user-width` 等 CSS 变量适配窄栏；`MutationObserver + 250ms` 轮询处理重渲染换根；退出时逐字节还原；找不到会话退内置轻聊兜底。
- 原则与我们一致：**DSH 会话原样复用，不造第二 ChatService**（Q1 / 形态）。
- 但其实现依赖 `[data-phase]` / `[data-conversation-scroll]` DOM 结构，脆弱且跨进程不成立；DSH-IDE 是独立 Electron 窗口，DSH 前端零件在 renderer 内经 `dshSurface` / portal 挂载（Q16），**不采用这个 DOM 浮层法**。

### A4 · DSH Web 客户端插槽面事实（高，用于核对能力边界）

- `src/client/99-main.js` 实际接入：`shell.overlay`（`:896,923,929,978`，全屏覆盖层）、`conversation.session.header.utilities`（`:959`，聊天头部工具区文本入口）、`shortcuts`（`:814`）、locale（`ctx.effect` 内 `locale.register`）、`main` key（只作安全网）；布局用 `ctx.inject(['layout'], ...)`。
- **缺口实证**：工作区「…」菜单**没有 slot**，它只能等原生菜单弹出后克隆 DOM 注入一行（`99-main.js:7,73` 注释）——与之前讨论的“四类接线口”一致：没有官方贡献点时只能做 DOM 级 HOOK（属于脆弱补丁，要登记台账）。
- 对 DSH-IDE：供我们对照 DSH Web 客户端现有 slot 清单与缺口；我们的 renderer 是整棵 workbench + `dsh/client` 零件，接入面更宽，但同样要按 Q48 四类口子登记。

### A5 · 轻量迭代与高频编辑性能手法（中）

- 低依赖构建：client 无打包器，16 个零件文件直接拼接（`scripts/build-client.mjs`）；Host 按 `host/*.js` mtime 签名“代”级热重载（`index.js:29-46`：每次请求比较签名，变化就 `import(...?gufa=N)` 并替换 scope/执行旧 scope `onDispose`）——改 Host 不用重启 Harness（但改 `index.js`/`context.js`/装升级仍要重启）。
- `docs/PERFORMANCE.md` 的经验：Monaco `onDidChangeModelContent` 不进 React state，只写 ref 缓冲、300ms flush，仅“干净↔脏”才 setState；光标/行号走外部 `cursorStore` + `useSyncExternalStore` 只重渲染状态栏；`EditorPane` 用 `React.memo` + `useCallback`；外部修改靠 1.6s mtime/size 轮询刷新而不是 watcher。
- 对 DSH-IDE：**不采用**无打包器/纯 JS 写法（Q7/Q14：TS→ESM 单一 esbuild；Q27 包内只装产物）；但“编辑器高频事件不要灌进 React 状态树”的教训对我们的 DSH 前端零件/壳组件通用，可作 review 检查项。

### A6 · 原生 helper 独立窗口与一次性登录 URL（低，仅事实与反面参考）

- `desktop/float/` 三平台原生 helper：macOS Swift/ObjC `.app`（universal）、Windows C++ + WebView2（`WS_EX_LAYERED` 整窗 alpha + `WS_EX_TRANSPARENT` 点击穿透）、Linux GTK3/WebKit2GTK（X11）；CI 编译后二进制随 npm 包发布（`desktop/float/bin/*`）；Host `spawn(binary, [payload])` 带 `authUrl`（`authenticatedUrl`）拉起，加载同一个 DSH Web GUI 并用 `html[data-gufa-float]` 标记模式（`host/app-window.js`、`host/dev.js`、`docs/MODES.md`）。
- 这是“平台特性用原生 sidecar helper”的路线：与 Q25（不用 sidecar 做核心能力）、Q23（无常驻守护）、Q24（单包）对照，**不作 DSH-IDE 架构借鉴**；只记“辅助窗口用一次性认证 URL 复用登录态”这个点。

### A7 · 测试/文档纪律里可抄的习惯（中）

- 一堆纯 Node 自测脚本：`scripts/selftest-client.mjs / selftest-host.mjs / selftest-http.mjs / selftest-router.mjs / selftest-terminal*.mjs / test-editor.mjs` 等；CI `test.yml` / `publish.yml` / `build-float.yml`。
- `docs/MODES.md`：三态只认 DOM 标记（无标记 / `html[data-gufa-ide]` / 再加 `data-gufa-float`），唯一判定函数 `G.isFloatMode()`，**不拿 localStorage/内存对象做第二状态源**；`docs/PERFORMANCE.md` 对性能改动留回归数据（输入/撤销字节级校验）；`docs/KNOWN-PITFALLS.md`（约 36KB）集中记层级/TCC/Monaco worker 坑。
- 对 DSH-IDE：单一状态源、性能改动带回归数据、坑集中一处的习惯一致；我们的单一真源粒度是 `DSH_SESSION` / 台账，不改成 DOM 属性。

## 2. 明确不照搬（对齐锁定决策）

| 它的做法 | 为什么不照搬 | 对应决策 |
|---|---|---|
| 自建 React + Monaco IDE 壳替代 VS Code workbench | 无 Extension Host / VSIX / Open VSX、无 95 内置扩展、无完整 LSP/DAP；DSH-IDE 保留 Code-OSS Workbench 并深度定制 | Q2 / Q3 / Q35 / Q45 |
| IDE 是 DSH Web GUI 里的 `shell.overlay`（同一窗口） | DSH-IDE 形态 = 独立一个 Electron 窗口显示 IDE 界面；不把 VS Code 进程搬进 DSH Host | Q47 |
| 自定义 `/gufa-code/api/*` JSON 信封 + 自定 SSE/WS | DSH-IDE 复用 DSH RPC 信封、通用命令总线，不造平行协议 | Q30 / Q43 / Q44 |
| LSP/helper/npm 自行 `spawn`，无统一回收；运行时 `npm install pyright` | 违背进程统一登记 + 五步回收 + 无常驻/无现场编译 | Q19 / Q21 / Q23 / Q27 |
| 用 `[data-phase]`/`[data-conversation-scroll]` 浮官方会话 DOM | 脆弱、依赖上游 DOM、跨进程不成立；我们走 `dshSurface`/portal | Q16 / Q48 |
| 三平台原生 helper sidecar 随包 | 核心不用 sidecar；Q25 只允许 NAPI 给 Rust 热点 | Q25 |
| 语言能力只接 Pyright + 正则兜底 | DSH-IDE 语言能力权威源是 IDE 完整工作台 | Q13 |

## 3. 留待回查/后续可用的线索（不是新决定）

1. `connection.authenticatedUrl` 在 pinned DSH `0.3.0-alpha.1` 是否同签名——若将来有外开窗口/WebView 复用登录态需求，先对 DSH 源码核实。
2. `dsh-app://` 桌面壳下 `__DSH_TRANSPORT__.streamBaseUrl` / WS 不通的坑——若我们的 DSH 前端零件（`dsh/client`）在桌面壳容器里遇到传输层问题，可回查此线索。
3. 外部实证：`ctx.subprocess.spawnTerminal()` 已被真实插件用于真实 PTY（`host/terminal.js:403`），与 W0-1 的 `SubprocessTerminalSpawnSpec` 对得上。
4. 工作区菜单无 slot 的证据（`99-main.js:7,73`）：后续若要改 DSH 客户端插槽/贡献点，可把它当作“现有 slot 缺口”的一个样本。

> 本文只是外部调研笔记，不改任何代码/锁定决策；DSH-IDE 路线仍以 [`重写决策台账.md`](./重写决策台账.md) 与 [`../archive/foundation-phase/01-总体落地方案.md`](../archive/foundation-phase/01-总体落地方案.md) 为准。