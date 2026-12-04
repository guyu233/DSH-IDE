# DSH 客户端接入分析（重新分析版）

> **历史文档（2026-11-28 分析）**：本文第 5 节的 iframe / `ChatHostPart` 方案已被放弃。
> 当前实现是 Chat 容器里的**原生 shell**：`assets/index-*.js` + `AppWebEntry` + 48 个 slot 块，
> 没有 iframe、没有 Host HTML 整页回放。现状与分层以 `DSH-前端-Chat容器-原生Shell分层.md` 为准；
> 本文只保留当时的源码事实和早期推演，不要再按第 5 节施工。

> 版本：`0.2.3-alpha.3`，commit `841f76d3`（master HEAD，2026-11-28）
> 源码：`C:\Users\xiaow\Downloads\dsh-src`（已拉到本地）
> 本文取代 `DSH-CLIENT-RUNTIME-VENDOR.md` 的核心结论：**不需要把 80 个包搬进 VS Code。**

---

## 一、三条结论

1. **DSH 前端已经支持"非浏览器壳"。** 桌面版就是这么跑的：壳负责起 Host、拿 boot 注入、起一个自己的协议、把前端 dist 喂给页面。IDE 照抄这套即可，不用发明协议。
2. **不要 vendor 80 个包。** Host 安装目录里自带 `@deepseek-ai/dsh-web-frontend/dist`，那是与 Host 同版本的构建产物。直接用它，版本天然一致；自己 vendor 反而会踩 release 校验。
3. **IDE 的活只有三件**：起/连 Host、当协议代理、把容器放进工作台。业务、会话、终端、模型全部由插件经 `ctx.remote` 自己拿。

---

## 二、版本与事实

| 项 | 值 |
|---|---|
| 版本 / commit | `0.2.3-alpha.3` / `841f76d3` |
| client 包 | 80 个（0.2.2 为 69 个） |
| `.tsx` / React 文件 | 768 / 501 |
| `src/client/**` 的 `node:` 引用 | 0（纯浏览器代码） |
| React | 19.3.1 |
| 平台单例 | 11 个（`PLATFORM_MODULES`） |

0.2.3 相对 0.2.2 新增：`remote-connection`（扫码登录/配对）、`script-realm`、`ui-session-panel`、`ui-session-status`、`ui-agent-team`、`ui-action-cards`、`ui-account-notifications` 等 13 个；移除 2 个 settings 插件包。

---

## 三、前端真实的启动链（源码证据）

```
Host（Node 侧）
  ├─ 扫描已启用的 Loader 条目 → 组 WebBootGraph（entries / batches / release）
  ├─ 提供 /plugins 路由，按 combo 批量下发 bundle
  └─ 往 index.html 注入：__ModuleLoader__ 队列门面 + 预加载 + __DSH_BOOT__
                              ↓
浏览器（AppWebEntry）
  ├─ 阶段一：__ModuleLoader__.create({ boot, staticModules })
  │     → 建 ClientModuleSystem，解析 manifest，预取 immediately 层
  └─ 阶段二：Cordis Loader 逐行创建 entry → await 全部激活 → 审计
        → mountClient → 把挂载点交给 ui-renderer
```

关键源码位置：

| 文件 | 作用 |
|---|---|
| `packages/client/web/src/boot.ts` | `AppWebEntry`，两阶段启动 |
| `packages/client/modules/src/index.ts:621` | `bootInjections(graph)`：把 graph 编成注入行 |
| `packages/client/modules/README.md` | 「Host 组图、/plugins 下发、浏览器懒加载」的权威说明 |
| `packages/client/web/README.md` | 两阶段启动、平台模块表、必需插件审计 |

**必需插件**（`boot-client.ts` 的 required 名单）：module system、Session control、renderer、application frame、Session view、sidebar。缺任何一个，启动直接抛聚合错误。

---

## 四、桌面壳已经把路走通了（照抄对象）

桌面版 `apps/desktop` 的四个动作，就是 IDE 要做的全部：

| 动作 | 源码 | 说明 |
|---|---|---|
| 注入 seam | `apps/desktop/src/preload-app.ts:119` | 暴露 `dshDesktopBoot { ready, failed }` |
| 返回 boot | `apps/desktop/src/main.ts:858` | `ready()` → `{ injections, streamBaseUrl }` |
| 服务前端 | `apps/desktop/src/main.ts:834` | `SCHEME://app` 下：`/` 与 `/assets` 直接读 `dsh-web-frontend/dist`；其余 `forwardWebRequest` 带 cookie 转发给 Host |
| 前端消费 | `apps/web/src/main.ts:12` | 检测到 `dshDesktopBoot` → 等 `ready()` → `applyIndexInjections()` → 设 `__DSH_TRANSPORT__` → `AppWebEntry.run()` |

**结论：IDE 与桌面版是同一类东西，只是壳换成 VS Code。**

---

## 五、IDE 方案：壳 + 容器 + 桥

```
┌ 主进程（electron-main）────────────────────────────┐
│ 1. Host 生命周期：发现/启动/重连（host-endpoint.json）│
│ 2. boot：拿 { url, cookie, injections }              │
│ 3. 协议代理：dsh-app://app                          │
│    /、/assets → Host 自带 web-frontend dist          │
│    其余        → forwardWebRequest（带 cookie）      │
└──────────────────────┬──────────────────────────────┘
                       │ IPC
┌ 渲染进程 ─────────────▼──────────────────────────────┐
│ ChatHostPart 容器                                    │
│   └ iframe（src=dsh-app://app/）                     │
│        └ 同一份前端 dist，自己 boot、自己 ctx.remote  │
│ 另：API adapter（8 个 mainThread 桥）                 │
└──────────────────────────────────────────────────────┘
```

容器用 **iframe** 而不是 webview：它是工作台里的一个 DOM 节点，能跟着布局走；内容就是 Host 自带的那份前端，和桌面版逐字节相同。

### 5.1 主进程要做的

1. **Host 生命周期**：复用现有 `dshIdeBackendFactory` 的端点发现逻辑（`host-endpoint.json` / 环境变量 / launchUrl 换 cookie）。
2. **拿 boot**：对接 Host 的 ready 载荷（桌面版就是 `host.start()` 返回的 `injections`）。如果只能连已有 Host，就用 `GET /` 解析出 `__DSH_BOOT__` 与注入行。
3. **注册 `dsh-app://app`**：完全照 `apps/desktop/src/main.ts:834-850` 的协议处理。
4. **转发**：`forwardWebRequest` 带 cookie，覆盖 `/api`、`/plugins`、媒体、上传。
5. **IPC**：暴露 `dshDesktopBoot` 的等价物给渲染器（`ready()` / `failed()`）。

### 5.2 渲染进程要做的

1. `ChatHostPart`（从原始 1.148.0 恢复，8.2KB 通用容器，顺带修掉 `layout.ts` 的断链）。
2. 里面放一个 iframe，`src = dsh-app://app/`。
3. 主题：把 VS Code 的 `--vscode-*` 注入 iframe 的根（或让前端用自己主题），这只是外观，不是数据映射。
4. 打开文件：已有 `client.js` 走 `remote.ide.launch`；容器里的“在 IDE 打开”同理调 `remote.ide.*`。

### 5.3 不需要做的

- 不需要写 `AppWebEntry` 的等价物——前端自己会 boot。
- 不需要实现 workspace / terminal / settings 服务——Host 已经提供 remote 命名空间。
- 不需要投影、快照、消息映射——插件直接 `ctx.remote`。

---

## 六、如果坚持"原生挂载"（不用 iframe）

只有这种情况才需要 vendor：把 `@deepseek-ai/dsh-client-web` 当库，`new AppWebEntry(container).run()` 直接挂进工作台 DOM。代价：

1. **版本必须锁死**：graph 带 `release {version, commit}`，页面只接受自己 boot 时那个 release。IDE 自带的 shell 必须与 Host 完全同版本，否则 graph 一律不生效。
2. **要搬 80 个包 + React 19 + Cordis**，单独 Vite 构建，产物进 `out/vs/dshClient/`。
3. **11 个平台单例**必须全进程唯一。
4. **CSS Modules / Shadow DOM**：`ui-*` 的样式要隔离，`document` 级交互要逐个验证。
5. **`__ModuleLoader__` 全局**：多窗口要隔离命名。

这条路能走，但工作量和风险都比 iframe 高一个量级。**建议先用 iframe 跑通，再决定要不要换原生。**

---

## 七、旧的 `dshIde` 管线怎么办

| 文件 | 处置 |
|---|---|
| `platform/dshClient/ide/transport/*` | 保留：端点发现与 cookie 交换还能用 |
| `ide/main/ide-view-service.ts` | **删除**：快照投影的源头 |
| `protocol/dshIdeConversation.ts` / `dshIdeProjections.ts` | **删除**：不再需要客户端投影 |
| `host/bridge/ide-view-host.js`（83KB） | **删除**：只服务旧 view 模型 |
| `client/client.js` | **保留**：它是标准的 DSH client plugin，走 `remote.ide.launch` |
| `common/dshClientService.ts` | 重写为壳的 IPC 客户端（boot/status） |

---

## 八、里程碑

| # | 目标 | 验收 |
|---|---|---|
| M0 | 主进程协议 `dsh-app://app` 能返回 Host 的 dist | 浏览器打开 `dsh-app://app/` 能看到登录页 |
| M1 | 注入 `__DSH_BOOT__` + `__ModuleLoader__` 门面 | 插件全部 active，无 loader 报错 |
| M2 | iframe 进 `ChatHostPart` | 侧栏出现完整 DSH 界面 |
| M3 | 会话端到端 | 列会话、发消息、收流 |
| M4 | IDE 桥 | 点“在 IDE 打开”能落到编辑器 |
| M5 | API adapter 8 桥 | `vscode.chat` 不崩 |
| M6 | 删旧层、摘钩、删 841 个 UI 文件 | 断链收敛 |

---

## 九、坑清单

1. **release 校验**：前端只认自己 boot 时的 release（`version + commit`）。所以要用 Host 自带的 dist，不要自己编一份。
2. **cookie 与源**：`dsh-app://app` 的页面请求必须经协议代理转发，不能让它直连 Host，否则跨源 + 无 cookie。
3. **WebSocket**：WS 不能走自定义协议；`streamBaseUrl` 指 Host 源，需确认握手带凭证的方式（桌面版已有实现，照抄）。
4. **CSP**：VS Code 渲染进程的 CSP 要放行 `dsh-app:` 与 iframe 所需的 `frame-src`。
5. **主题**：iframe 内是独立文档，父窗口的 CSS 变量不会自动继承，需要显式注入。
6. **多窗口**：`__ModuleLoader__` 与 `__DSH_BOOT__` 是全局，每个窗口独立 document 没问题，但同 document 只能有一份。
7. **不要混版本**：客户端、协议、Host 必须同一 release。

---

## 十、不要做

- 不要 vendor 80 个包只为"看起来原生"——先证明 iframe 不够用。
- 不要复活 `DshIdeViewService` 的投影模型。
- 不要自己实现 `remote.$mount` 或 Typert 校验——`api/gateway` 的 client 已经做了。
- 不要用 VS Code 的 chat 面板承载——那条线我们要删。
