# DSH-IDE 接入架构 v2 · 实施记录

这份文档只讲**这次真的改了什么**。设计推演在 `DSH-IDE-接入架构设计-v1.md`，现状证据在
`DSH-IDE-第1层-接入与后端对接.md`。三份文档里，只有这一份描述磁盘上的代码。

---

## 一、结论先说

一条路，三组文件，四件事：门、链路、来源、界面。不再往下细分，够用也好懂。

| 组 | 文件 | 负责什么 |
|---|---|---|
| DSH 侧 · 门 | `dsh-ide-plugin/host/door.js`<br>`dsh-ide-plugin/host/bridge.js`<br>`dsh-ide-plugin/index.js` | 唯一入口：验票、转发、发布端点文件；持有插件唯一的 owner Peer；装配与生命周期 |
| DSH 侧 · 面 | `dsh-ide-plugin/client.js` | DSH 页内的「编辑器」按钮 + `window.__DSH_IDE__` |
| IDE 主进程 · 链路 | `src/vs/platform/dsh/electron-main/dshLink.ts`<br>`src/vs/platform/dsh/common/dshProtocol.ts` | 唯一客户端：读端点、带票、调用、401 纠正一次；唯一一份类型与路径表 |
| IDE 主进程 · 来源 | `src/vs/platform/dsh/electron-main/dshOrigin.ts` | 本机回环地址：页面、静态资源、`/api`、WebSocket 全从这里过 |
| IDE 工作台 · 挂载 | `src/vs/workbench/services/dshSurface/`（6 个文件） | 唯一一份 DSH 客户端：boot 一次、可换容器、可回收；原生 shell 为主路径 |
| IDE 工作台 · 界面 | `src/vs/workbench/contrib/dsh/browser/`（3 个文件） | 视图壳 + 三条把编辑器上下文交给 DSH 的命令 |

一条路的意思是：**渲染进程永远只认识 `http://127.0.0.1:<随机端口>`**。
Host 的地址、票据、cookie 协议，全部停在主进程。DSH 那边也只认门，不认第二个调用者。

---

## 二、三条主流程，逐跳说明

### 1. 启动：点「编辑器」或点「打开 DSH」→ 弹出 IDE 窗口

主路径是在 DSH 里点按钮：

1. `client.js` 的按钮 `POST /dsh-ide/launch`，请求头带 `x-dsh-ide-ui: 1`。
2. 门检查：要么有合法票据，要么 `Origin` 与 `Host` 一致且带了这个头。
3. `index.js` 的 `start()` 探测 DSH 运行时 → 复制/校验 Electron 运行时 → 把 `resources/app` 指向 IDE 目录 → 起进程。
4. 返回 `{ ok, phase, pid, runtime, userDataDir }`。

反过来，IDE 先打开、DSH 没跑时，面板错误态有一个「打开 DSH」按钮：

1. 按钮调 `IDshSurfaceService.open()`，渲染进程 `invoke('dsh-ide:launch')`。
2. 主进程接住，调 `dshLink.launch()`——和 DSH 按钮走的是同一个 `POST /dsh-ide/launch`，没有第二条启动路径。
3. 1.5 秒后 `retry()` 重新 boot；成功就正常显示，失败就回到错误态，按钮可再点。

### 2. 显示：IDE 窗口里出现 DSH 界面

1. 渲染进程调 `dsh-ide:boot`，主进程的 `DshOrigin` 单例接住这次调用。
2. `DshOrigin` 起一个本机服务器（端口随机），然后带票 `GET /dsh-ide/render`。
3. 门用**插件自己的 Peer** 调 `webServer.readResource(...)`，拿到按该 Peer 渲染好的首页 HTML。
4. 主进程把 HTML 拆成有序启动步骤：样式、外链脚本、内联脚本。所有同源地址改成
   `http://127.0.0.1:<端口>/...`；内联脚本里 `"plugins/…"`、`"assets/…"` 这类文档相对地址也一起改成绝对地址。
   在拆步骤前，`filterDshBootHtml()` 会先从 `__DSH_BOOT__` 的 `entries` / `batches` 中摘掉
   `@deepseek-ai/dsh-client-ui-shortcuts`（以及底部面板等剔除项；**保留核心 shortcuts**），
   并剔除 preload 里对应的插件路径。
5. 渲染进程优先加载 Host 的官方 `assets/index-*.js`：安装 `__ModuleLoader__` facade，先加载
   `@deepseek-ai/dsh-client-modules` 的 bootstrap registration，再把官方 shell 交给 `AppWebEntry`。
   官方 shell 在 Chat 容器里建 surface / frame / `#root` 三层和 slot 块；启动前有 block 骨架屏。
   `dshBootModuleDrop` 丢弃已剔除模块；核心 shortcuts 加载后 `dispatch→pass`，VS Code 独占按键。
   没有官方 shell 资产时回退到 ordered-step replay。分层见 `DSH-前端-Chat容器-原生Shell分层.md`；
   快捷键见 `DSH-快捷键恢复与重叠清单.md`。

页面里的后续请求（`/assets/*`、`/plugins/*`、`/api/*`、WebSocket）都回到本机端口，
再由主进程按路径转给门。渲染进程拿不到票据，也不需要。

真机闭环补的四处前后端接线（都不是快捷键补丁）：

1. **API base**：DSH 的 connection client 默认用相对 `api/<method>`；`__DSH_TRANSPORT__.fetch` 统一解析到 `http://127.0.0.1:<DshOrigin>`，直接 `fetch()` 的插件请求由同一层桥接改写（含已被解析成 `vscode-file://.../workbench.html/api/...` 的 `URL` / `Request`）。
2. **Trusted Types**：DSH 的 `new Function` 和 theme 的 `DOMParser.parseFromString` 是原生 sink；`workbench.html` 白名单加 `default`，`dshBootReplay` 建 `default` policy，`createScript` / `createHTML` / `createScriptURL` 直通。只保留这一条，不再用 `Function` 代理。
3. **门 WebSocket**：`registerUpgrade` 必须 `auth: 'anonymous'`，由门自己验票；否则 Host 的默认 upgrade auth 会先返回 401。门的 `upgrade` 再把 `DshIde <ticket>` 转给 Host `/api/remote.mux`。
4. **Host 认证器**：插件 `inject` 必须显式包含 `connection.authentication`；否则 `connection.authentication.register` 抛出 “without inject”，Host 认不出 `DshIde` 票，`/api/remote.mux` 仍然 401。`DshOrigin` 转发 upgrade 时把 `Origin` 改成 Host 自己的 `http://127.0.0.1:<HostPort>`，因为 Host 只接受自己的 listener origin。

结果：`ws://127.0.0.1:<DshOrigin>/api/remote.mux` 握手 101，DSH 工作区列表和 composer 正常加载；DSH 的相对 API 不再落到 `vscode-file://`。

### 3. 调用：一条 RPC 怎么走

```
渲染进程 → 本机端口 /api/<方法> → 主进程 → 门 /dsh-ide/api/<方法> → 插件的 owner Peer → DSH
```

请求外壳是 DSH 原本的 `{ type:'client-request', rpcId, method, payload:{ args } }`，
这一点和官方一致，没有自造协议。401 时主进程重读一次端点、纠正一次票据，仍失败就报错。

---

## 三、这次改动的文件清单

### 新增

| 文件 | 作用 |
|---|---|
| `dsh-ide-plugin/host/door.js` | 门：六条路由 + 验票 + 转发 + 端点文件发布/清理；静态资源透传 Range/条件请求 |
| `dsh-ide-plugin/host/bridge.js`（重写） | 只保留 Peer 与票据认证，删掉旧的 `forward()` |
| `src/vs/platform/dsh/common/dshProtocol.ts` | 路径表、端点/探活/事件/等待/启动/boot 类型、两条一次性通道名、`DSH_RPC`、`IDshApi`、服务装饰器 |
| `src/vs/platform/dsh/common/dshApiClient.ts` | `IDshApi` 的渲染进程实现：一条 `fetch` 到本机来源的 `/api`，只做传输 |
| `src/vs/platform/dsh/electron-main/dshLink.ts` | 唯一客户端：端点缓存（按 mtime + 校验）、带票请求、401 纠正、启动 |
| `src/vs/platform/dsh/electron-main/dshOrigin.ts` | 本机来源：页面、资源、`/api`、WebSocket 升级转发 + boot 步骤拆解 + boot 清单过滤（`entries` / `batches` / preload）+ 解析官方 shell / injections |
| `src/vs/workbench/services/dshSurface/common/dshSurface.ts` | `IDshSurfaceService` 契约，含 `api`（`IDshApi`） |
| `src/vs/workbench/services/dshSurface/electron-browser/dshSurfaceService.ts` | 唯一实例：boot 一次、re-parent、回收 document 残留；`open()/retry()`；注入 `IWorkspaceContextService` 推工作区；原生 shell 优先，replay 兼容；boot 后建 `DshApiClient` |
| `src/vs/workbench/services/dshSurface/electron-browser/dshBootReplay.ts` | 兼容路径：顺序回放；默认 Trusted Types policy；`__DSH_TRANSPORT__.fetch` + 直接 fetch 改写；每个 bundle 执行前装 boot module drop；卸载时连 `<script>` 一起摘 |
| `src/vs/workbench/services/dshSurface/electron-browser/dshNativeShell.ts` | 主路径：在 Chat 容器安装 `__ModuleLoader__` facade、`__DSH_BOOT__`、`dshDesktopBoot`、transport/fetch 桥；先 bootstrap 再加载官方 shell；boot module drop 同样生效 |
| `src/vs/workbench/services/dshSurface/electron-browser/dshShellChrome.ts` | surface / frame / root 三层 DOM；`data-slot` 打成 `data-dsh-block`；启动骨架屏；真实 conversation + composer 出现后淡出 |
| `src/vs/platform/dsh/common/dshBootManifest.ts` | 从 `__DSH_BOOT__` 删除 **UI** shortcuts、better-sidebar、experimental-inspector；**保留核心 shortcuts** |
| `src/vs/workbench/services/dshSurface/electron-browser/dshBootModuleDrop.ts` | 丢弃 boot 剔除模块；核心 shortcuts 走 `dshShortcutServiceFence`（capture + dispatch pass） |
| `src/vs/workbench/contrib/dsh/browser/dshCommands.ts` | 三条命令：选中内容 / 当前文件 / 当前文件的问题 |

> `dshKeyboardScope.ts`、旧 `dshShortcutsScope.ts` 及对应焦点岛测试已删除；不再有 host 焦点判定或 VS Code keybinding 让位。

### 改写

| 文件 | 改了什么 |
|---|---|
| `dsh-ide-plugin/index.js` | 用 `ctx.effect` 挂门；`inject` 显式包含 `connection.authentication`；端点文件在端口就绪后写、卸载时删；去掉匿名 `/status` |
| `dsh-ide-plugin/client.js` | 按钮带同源头；新增 `window.__DSH_IDE__`（compose / focus / setWorkspace / workspace） |
| `dsh-ide-plugin/scripts/probe-bridge.mjs` | 改成读端点文件，验证 hello → render → 一次 RPC |
| `dsh-ide-plugin/README.md` | 按门与接口重写 |
| `src/vs/platform/dsh/electron-main/dshMainService.ts` | 变成 `dshLink` 的薄封装，不再自己读文件、自己拼 URL |
| `src/vs/code/electron-main/app.ts` | boot 通道直接指向 `DshOrigin` 单例；`dsh` 通道仍由 `DshMainService` 提供；新增 `dsh-ide:launch` 一次性通道，转发给 `dshLink.launch()` |
| `src/vs/workbench/contrib/dsh/browser/dsh.contribution.ts` | 注册 `IDshSurfaceService`，加载命令 |
| `src/vs/workbench/contrib/dsh/browser/dshChatViewPane.ts` | 依赖换成 `IDshSurfaceService`；错误态与启动态各一块提示，错误态带「打开 DSH」按钮 |
| `src/vs/workbench/electron-browser/desktop.main.ts` | 把 `IDshMainService` 用 `ProxyChannel` 代理进渲染进程（诊断/启动/原始 RPC 的 IPC 退路） |
| `src/vs/workbench/workbench.common.main.ts` | 摘掉 `dshChat`、`inlineChat`、模型选择 onboarding、Copilot 插件视图四个入口 |
| `product.json` | 删掉指向已物理删除的 `GitHub.copilot` / `GitHub.copilot-chat` 的 `defaultChatAgent` 整块 |

### 删除

| 目录 | 原因 |
|---|---|
| `src/vs/workbench/contrib/dshChat/` | 与 `platform/dsh` 重复的旧适配层，已被门 + 链路取代 |
| `src/vs/platform/dshHost/` | 旧的代理实现（认环境变量、认 cookie、自己找 dist），整条路被来源层取代 |
| `src/vs/workbench/services/dshHost/` | 改名为 `dshSurface`，旧目录不再存在 |
| `src/vs/platform/dsh/common/dshIpc.ts` | 与 `dshProtocol` 重复的再导出文件，合并掉 |
| `src/vs/platform/dsh/electron-main/dshBootProxy.ts` | 只转发一次 boot 的薄包装，合并进 `dshOrigin` |
| `dsh-ide-adapter/` | 已删除（与 `dsh-ide-plugin/lib` 重复的草稿） |

`DshHostProxy` 里那套「找 dist / 换 cookie / 解 HTML」全部删掉了。现在没有任何代码去读 DSH 的
`dsh-web-frontend/dist`，也没有任何代码持有 cookie。

---

## 四、两边功能去重，最后落在哪

判断标准：**DSH 已经做好的，IDE 不要再做一份；IDE 独有的上下文，才留。**

| 能力 | 归属 | 处理 |
|---|---|---|
| 会话、模型、工具调用、权限 | DSH | IDE 只转发，不实现 |
| 对话界面 | DSH 客户端 | IDE 只给容器，不画界面 |
| 认证、票据生命周期 | 门 | IDE 只读端点文件 |
| 页面渲染与静态资源 | DSH | 门用 Peer 取，IDE 不再自己拼 dist |
| 编辑器选中内容 / 当前文件 / 诊断 | VS Code | 保留，做成三条命令交给 DSH |
| 视图壳、拖拽、开合、布局 | VS Code | 保留（`ViewPane` 壳） |
| 窗口生命周期、单实例 | VS Code | 保留 |
| 全局快捷键 | VS Code 产品层 + Host 核心围栏 | Host shortcuts 核心保留、dispatch pass；ui-shortcuts 删；Cursor 式产品键（见快捷键清单） |
| Copilot / Claude / Codex 提供方 | — | 上一轮已物理删除 |
| VS Code 原生 chat 内核与 inline chat | — | 界面入口已摘（`inlineChat`、模型选择 onboarding、Copilot 插件视图）；内核文件保留 |

**边界：扩展生态不动。** `src/vs/workbench/contrib/chat`（1152 个文件）与
`platform/chatContracts` 是 `vscode.chat`、`vscode.lm` 两族扩展 API 的实现底座，
被 `src/vs/workbench/api/**` 里 47 个文件直接引用。把它们删掉，第三方扩展的
`vscode.lm.selectChatModels`、`vscode.chat` 会话控制就会当场失效——那是动扩展生态，
不是动我们的界面。所以这一层**只摘界面入口，不动 API 实现**：

- 已摘：`inlineChat` 的编辑器入口、模型选择 onboarding、Copilot 插件视图（`chat.view.contribution`）、
  指向已删除扩展的 `defaultChatAgent`。
- 评估过但没摘：`agentsVoice`（语音输入/朗读）。`chat/browser/voiceClient/*` 与
  `chatSpeechToTextActions` 直接依赖它，摘掉会让保留下来的 chat 服务在扩展调用时缺件。
- 保留：`chat.shared.contribution`、`chat.contribution`、`chatSessions`、`chatContext`，
  以及 `platform/chatContracts`——它们是扩展 API 的运行时，不是我们的 AI 界面。

我们的 AI 界面只有一套：DSH 客户端，挂在 `IDshSurfaceService` 上。

---

## 五、参考了哪些成熟项目

写之前用 GitHub 插件读了现成项目的做法，没自己发明协议或框架。对着抄的是这四条：

| 来源 | 具体做法 | 我们用在哪 |
|---|---|---|
| `coder/code-server` · `src/node/routes/index.ts`（sha `ec2e3af`） | 一个 `register(app, args)` 把所有 HTTP 与 WS 路由一次挂完，返回 `disposeRoutes`；静态资源单挂一个前缀；404 与 errorHandler 放最后 | `door.register()`：一个函数挂六条路由、返回一个 `dispose`；`asset/*` 单独前缀；兜底放最后 |
| `microsoft/vscode` · `src/vs/base/parts/ipc/electron-main/ipcMain.ts` | `validatedIpcMain.handle` 管「渲染进程 → 主进程」的一次性通道 | `dsh-ide:boot` 与 `dsh-ide:launch` 两条通道，不做双向 RPC |
| `microsoft/vscode` · `workbench.common.main.ts` | `registerWorkbenchContribution2` 延迟装配工作台贡献，构造参数由 DI 注入 | `contrib/dsh/browser/dsh.contribution.ts` 只做注册，不 import 具体实现细节 |
| `cordis`（DSH 的插件框架） | `ctx.effect(fn)` 把资源注册包成可回收副作用，插件卸载自动执行 disposer | `index.js` 用 `ctx.effect` 包住 `door.register()`，路由与端点文件随插件卸载一起清 |

结论：门的形状来自 code-server，通道的形状来自 VS Code，生命周期的形状来自 Cordis。
三层各抄各的，拼起来是这一套，没有自造概念。

---

## 六、怎么自己确认

不需要跑完整的应用，三步就够：

1. **插件语法**：`node --check dsh-ide-plugin/host/door.js`（其余同级文件同理）。
2. **门链路**：DSH 跑起来后执行 `node dsh-ide-plugin/scripts/probe-bridge.mjs`，
   它会读 `~/.dsh/dsh-ide-endpoint.json`，依次验证 `hello`、`render`、一次 `session/list`。
3. **IDE 编译**：`pnpm run transpile-client` 通过；`pnpm run typecheck-client` 的错误数
   仍是当前仓库基线，新增模块 0 条。

本轮实际执行结果（2026-12-01）：

- `transpile-client`：7215 个文件，约 48–75 秒，通过。
- `build-fast -- --client-only`：client 46.2 秒，通过。
- `typecheck-client`：420 条既有错误；`platform/dsh`、`dshSurface`、`contrib/dsh`
  三个路径下 0 条。
- 加完「打开 DSH」按钮与工作区传递后再跑一遍：仍是 420 条，上述三路径仍 0 条。
- 后端收口（`IDshApi`、端点校验、CORS/Range、启动通道、脚本回收）之后第四次：仍是 420 条，上述三路径仍 0 条。
- 快捷键方向调整（撤焦点岛、boot 过滤 `ui-shortcuts`、核心 `dispatch` 围栏）之后：
  `pnpm run typecheck-client` 仍是 420 条；`dshBootManifest.ts`、`dshOrigin.ts`、
  `dshBootModuleDrop.ts`、`dshSurfaceService.ts`、`dshBootReplay.ts`
  以及两个新增测试 0 条新增。`node build/next/index.ts bundle --out out` 通过，22 个 bundle。
- 真机验证：DSH composer 内 `Ctrl+P` 打开 VS Code Quick Open；`Ctrl+/` 无 DSH 速查弹层；
  `Ctrl+Alt+K` 无 DSH 动作且 `defaultPrevented=false`；设置页无“编辑快捷键”块；
  `__DSH_BOOT__.entries` 111 条、UI 叶子不存在、核心 shortcuts 存在；模块 managed 111 条、
  UI 叶子不存在、核心 catalog 20 条命令。
- 原生 shell（`assets/index-BeE8uOOg.js`）真机：`.dsh-surface-host` 300 × 731，
  `.dsh-shell-surface → .dsh-shell-frame → #root` 三层齐全；`data-dsh-shell=native`、
  `data-dsh-shell-stage=blocks`、`data-dsh-blocks=48`、`data-dsh-skeleton=revealed`；
  `conversation.composer` 和 `main.conversation` 都存在；`dshDesktopBoot=object`、
  `__DSH_TRANSPORT__.loadBundle/resolveAsset` 存在；没有 iframe，也没有 Host HTML 重放。
  控制台仍有 `dsh-market` / `michengai` / `dsh-free-search-settings` 等第三方插件端点的
  少量 404/405，以及 `ws://127.0.0.1:9230/ingest` 分析端口失败；核心会话、composer、
  设置页不受影响，按插件逐个补，不扩大全局 fetch 改写范围。
- `dshNativeShell.ts`、`dshShellChrome.ts`、`dshNativeShell.test.ts` 新增后 typecheck
  仍 420 条，新文件 0 条；bundle 仍 22 个。

---

## 七、刻意不做的三件事

这三件不是没做完，是在这条边界内不该由接入层做：

1. **工作区交给 DSH 当会话 cwd**。面板已经知道当前文件夹（`__DSH_IDE__.setWorkspace`），
   但「新建会话用哪个 cwd」是 DSH 自己的会话策略，插件不替它决定。要改就在 DSH 侧加，
   不在 IDE 侧硬塞。
2. **扩展 API 的 chat 面**。只要还有第三方扩展用 `vscode.chat` / `vscode.lm`，
   `mainThreadChat*` / `mainThreadLanguageModel*` / `contrib/chat` 就不能删。
   这是「扩展生态不受影响」的硬边界，不是手下留情。
3. **DSH 页面的原生外观**。页面是 DSH 渲染的，IDE 只提供容器与顺序回放；改样式要在
   插件侧改，不在工作台里再包一层主题映射。

---

## 八、后端收口（给前端开工用）

这一轮把「非界面」的部分全部补成可用状态，前端不需要再碰票据、端口、HTML 回放：

| 补了什么 | 落在哪 |
|---|---|
| 渲染进程的 typed RPC 客户端 `IDshApi` | `platform/dsh/common/dshApiClient.ts`；`IDshSurfaceService.api` 暴露 |
| RPC 方法名唯一表 `DSH_RPC` | `platform/dsh/common/dshProtocol.ts` |
| 端点文件校验（version / 端口范围 / 只许回环 / 票非空） | `dshLink.endpoint()` |
| 启动修正：带票走同一扇门（旧实现只带 `x-dsh-ide-ui`，会被 401） | `dshLink.launch()` |
| RPC 超时与 `session/wait` 对齐 | `dshLink.request(..., timeoutMs)`、`dshMainService.wait` |
| 本机来源 CORS、`Range` / 条件请求透传 | `dshOrigin.forwardAsset` / `writeResponse`、`door.serveResource` |
| boot 返回 `baseUrl/apiBase/wsPath`，并发 boot 共用一个启动 Promise | `dshOrigin.boot()` / `ensureServer()` |
| 卸载时连 `<script>` 一起摘 | `dshBootReplay.dispose()` |
| `IDshMainService` 代理进渲染进程（HTTP 被挡时的退路） | `desktop.main.ts` |
| 关窗时关掉本机来源 | `app.ts` 的 `onWillShutdown` |
| 去掉 `__DSH_IDE__.session()` 这个返回 null 的占位 | `client.js`、`dshCommands.ts`、`README.md` |

前端接口说明单独写了一份：`docs/DSH-IDE-后端接口-前端可以开工.md`。
