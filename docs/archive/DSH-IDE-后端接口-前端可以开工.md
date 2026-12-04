# DSH-IDE 后端接口 · 前端可以开工了

这份文档是给**接下来写前端的人**看的。后端（门、链路、来源、RPC、启动、生命周期）
已经全部落盘；前端只需要挑一个入口调，不需要再碰票据、端口、HTML 回放这些东西。

---

## 一、结论

后端只剩一个形状：

```
前端（工作台里的视图 / 面板）
        │
        ├─ IDshSurfaceService   挂载点、状态、api、打开 DSH
        ├─ IDshApi              会话/消息的调用来回
        ├─ IDshMainService      诊断、启动、原始 RPC（经 IPC 代理）
        └─ window.__DSH_IDE__   IDE 上下文塞进 DSH 输入框
        │
        ▼
本机来源 http://127.0.0.1:<随机端口>   ← 渲染进程只认识这个
        │
        ▼
门 /dsh-ide/*                         ← 插件自己的 owner Peer
        │
        ▼
DSH
```

票据、Host 端口、cookie 协议全部停在主进程。前端拿到的只有本机来源地址和一个
`IDshApi`，没有任何凭据。

---

## 二、前端可以直接用的四个入口

### 1. `IDshSurfaceService`（工作台 DI）

```ts
const surface = accessor.get(IDshSurfaceService);
surface.attach(container);              // 第一次调用会 boot，之后是换容器
surface.state;                          // Booting / Ready / Error
surface.onDidChangeState;               // 状态事件
surface.api;                            // Ready 后是 IDshApi，之前是 undefined
surface.baseUrl;                        // 本机来源地址，图片/媒体/链接用
surface.open();                         // DSH 没跑时：拉起 DSH，1.5s 后自动重试
surface.retry();                        // 手动重试
```

视图只负责给一个 `HTMLElement`，DSH 页面的样式、脚本、body 背景都由服务回收。

### 2. `IDshApi`（渲染进程直接调 RPC）

`surface.api` 就是它。所有方法都走 `http://127.0.0.1:<端口>/api/...`，
请求外壳是 DSH 原本的 `{ type:'client-request', rpcId, method, payload:{ args } }`：

| 方法 | 作用 | 返回 |
|---|---|---|
| `listSessions(cursor?)` | 会话列表 | `{ items, nextCursor? }` |
| `createSession({ cwd?, sessionId?, agentPreset? })` | 新建/复用会话 | `{ sessionId, agentPreset? }` |
| `prompt(sessionId, text, { mode?, clientTimeZone? })` | 发一条消息 | `void` |
| `wait(sessionId, afterSeq?, timeoutMs?)` | 等到空闲/需要输入 | `{ reason, state, output }` |
| `request<T>(method, args)` | 还没封装的方法 | 原样 |

`wait` 的 `output.records` 里是 DSH 的线事件（`{ type, seq, time, data }`），
前端按 `type` 渲染即可；`reason` 是 `idle | input-required | timeout`。

### 3. `IDshMainService`（工作台 DI，主进程代理）

```ts
const dsh = accessor.get(IDshMainService);
await dsh.status();                     // 端点 + 可达性，**不含票据**
await dsh.launch();                     // 拉起/置前 IDE 窗口
await dsh.request('session/list', {}); // 原始 RPC
```

它和 `IDshApi` 是同一套东西的两个通道：`IDshApi` 走本机 HTTP（前端常用），
`IDshMainService` 走 Electron IPC（诊断、启动、以及 HTTP 被挡时的退路）。

### 4. `window.__DSH_IDE__`（IDE → DSH 的上下文桥）

```js
__DSH_IDE__.compose(text)      // 写进 DSH 输入框，返回成功与否
__DSH_IDE__.focus()            // 聚焦输入框
__DSH_IDE__.setWorkspace(path) // 告诉 DSH 当前目录
__DSH_IDE__.workspace          // 当前目录（只读）
```

三条命令（`dsh.sendSelection` / `dsh.sendFile` / `dsh.sendDiagnostics`）已经在用；
前端如果要做“把报错发给 AI / 把选中代码发给 AI”，同样走这个对象。
会话归属 DSH，不在页面里猜。

---

## 三、boot 回来后前端拿到什么

主进程 `dsh-ide:boot` 返回：

```ts
interface IDshBootPayload {
  baseUrl: string;   // http://127.0.0.1:<随机端口>
  apiBase: string;   // '/api'
  wsPath: string;    // '/dsh-ide/ws'（门的路由；页面实际连 baseUrl + '/api/remote.mux'，由 DshOrigin 转给门）
  steps: DshBootStep[]; // 样式 / 外链脚本 / 内联脚本，按原顺序（兼容路径）
  shell?: IDshShellBoot; // 原生 shell 输入：过滤后的 __DSH_BOOT__、injections、bootstrapUrl、scriptUrl、styleUrl
}
```

`steps` 的四种形态：`style`（外链 CSS）、`style-text`（内联 CSS）、
`script`（外链脚本）、`inline`（内联脚本）。回放器会按顺序执行，并在卸载时把
`<link>`、`<style>`、`<script>` 全部摘掉。

当前前端优先用 `shell`：`dshNativeShell` 安装 `__ModuleLoader__` facade，先加载
`bootstrapUrl`，再加载官方 `scriptUrl`，由 `AppWebEntry` 在 Chat 容器里原生挂载。
`shell` 缺失时才走 `steps` 回放。

前端如果要自己画界面，可以**不用** `steps`，只拿 `baseUrl` + `IDshApi`；
`steps` 是给“直接把 DSH 原页嵌进来”这条路线用的。

---

## 四、后端已经替你处理好的事

| 事情 | 现在怎么处理 |
|---|---|
| 票据 | 只写在 `~/.dsh/dsh-ide-endpoint.json`，由主进程读；渲染进程永远看不到 |
| 端点校验 | `version`、端口范围、只允许回环地址、票非空；不合格就当没有端点 |
| 401 | 主进程重读一次端点、纠正一次票据；仍失败就报错，不无限重试 |
| 启动 | 面板按钮 → `dsh-ide:launch` → `dshLink.launch()` → 门 `/dsh-ide/launch`；只有这一条 |
| 页面资源 | 外链/内联地址全部改写成 `http://127.0.0.1:<端口>/…`，不依赖工作台 document base |
| DSH API base | `__DSH_TRANSPORT__.fetch` 把相对 `api/<method>` 解析到本机来源；直接 `fetch('/api/...')` 的插件请求也由同一层改写，避免落到 `vscode-file://.../workbench.html/api/...` |
| DSH WebSocket | `DshOrigin` 把 `Origin` 改成 Host 自己的 listener origin，再带 `DshIde` 票据转给门；门 `registerUpgrade` 用 `auth:'anonymous'` 自己验票，插件显式注入 `connection.authentication` 注册票据认证器；握手 101 |
| Trusted Types | `workbench.html` 白名单加 `default`；`dshBootReplay` 建 `default` policy，直通 `createScript` / `createHTML` / `createScriptURL`，覆盖 DSH 的原生 `new Function` 与 theme 的 `DOMParser.parseFromString` |
| 静态资源 | 透传 `Range` / `If-None-Match` / `If-Modified-Since`，支持断点与大文件 |
| 跨源 | 本机来源所有响应带 `Access-Control-Allow-Origin: *`，`OPTIONS` 直接 204 |
| 键盘 | 保留核心 shortcuts（inject/`settings.open`）；`dispatch` 围栏 pass；boot 只删 `ui-shortcuts`；VS Code 产品层独占按键 |
| 清理 | 卸载时删样式、脚本、portal、body 背景，删端点文件，摘路由 |
| 并发 boot | 本机来源只启动一次，重复 boot 复用同一个 Promise |

---

## 五、前端还没做的（这次故意留给前端）

1. **真正的聊天界面**：消息列表、流式渲染、工具调用卡片、权限确认、模型选择。
   现在视图里挂的是 DSH 原页（`steps` 回放）或一个错误态。
2. **欢迎页 / 空状态 / 首次引导**：后端只提供 `open()`，画什么由前端定。
3. **多会话标签、历史列表的交互**：`listSessions` 已可用，界面没画。
4. **设置页**：`DSH_IDE_APP_DIR`、`autoLaunch` 是插件配置，IDE 侧还没做设置 UI。

---

## 六、文件地图（后端）

| 层 | 文件 | 职责 |
|---|---|---|
| DSH 插件 · 门 | `dsh-ide-plugin/host/door.js` | 六条路由 + 验票 + 转发 + 端点发布 |
| DSH 插件 · 身份 | `dsh-ide-plugin/host/bridge.js` | 唯一 owner Peer、票据认证器 |
| DSH 插件 · 装配 | `dsh-ide-plugin/index.js` | `ctx.effect` 生命周期、启动、autoLaunch |
| DSH 插件 · 页内桥 | `dsh-ide-plugin/client.js` | `__DSH_IDE__`、`compose/focus/setWorkspace` |
| IDE 主进程 · 契约 | `src/vs/platform/dsh/common/dshProtocol.ts` | 全部类型、路径表、`DSH_RPC` |
| IDE 主进程 · 客户端 | `src/vs/platform/dsh/electron-main/dshLink.ts` | 端点缓存、带票请求、401、启动 |
| IDE 主进程 · 本机来源 | `src/vs/platform/dsh/electron-main/dshOrigin.ts` | 页面/资源/API/WS 转发、boot 拆解 |
| IDE 主进程 · 服务 | `src/vs/platform/dsh/electron-main/dshMainService.ts` | 薄封装，给 IPC 用 |
| IDE 渲染 · RPC 客户端 | `src/vs/platform/dsh/common/dshApiClient.ts` | `IDshApi` 的 HTTP 实现 |
| IDE 工作台 · 挂载 | `src/vs/workbench/services/dshSurface/` | 服务、原生 shell 装载（`dshNativeShell`）、三层容器与骨架屏（`dshShellChrome`）、replay 兼容、快捷键围栏；boot 清单过滤在 `platform/dsh/common/dshBootManifest.ts` / `electron-main/dshOrigin.ts` |
| IDE 工作台 · 接线 | `src/vs/workbench/electron-browser/desktop.main.ts` | 把 `IDshMainService` 代理进渲染进程 |

---

## 七、自己确认

```powershell
node dsh-ide-plugin/scripts/probe-bridge.mjs
```

依次验证 `hello` → `render` → 一次 `session/list`。DSH 跑起来、插件加载后执行即可。

类型检查：`npx tsc --project ./src/tsconfig.json --noEmit --skipLibCheck`，
当前 420 条（与改动前基线一致），`platform/dsh`、`dshSurface`、`contrib/dsh` 三个路径 0 条。
快捷键方向调整后仍是 420 条；`dshBootManifest.test.ts` 与 `dshBootModuleDrop.test.ts` 覆盖 boot 剔除。
