# DSH-IDE 控制面契约

> 权威边界。与其它文档冲突时以本文为准。  
> 路线：IDE 是壳（控制面），DSH 是唯一 Agent 运行时与对话 UI。

## 1. 能力归属

| 能力 | 归属 | IDE 允许做什么 |
|---|---|---|
| 会话 / 模型 / 工具 / 审批 / 对话 UI | DSH | 只转发与挂载，不实现第二套 |
| 页面渲染与静态资源 | DSH（经门） | 本机 Origin 代理，不拼 dist、不持 cookie |
| 认证与票据 | 门 + IDE 主进程 | 票不出渲染进程 |
| 编辑器选区 / 当前文件 / 诊断 | VS Code | 三条命令交给 DSH |
| 视图壳 / 布局 / 单实例 | VS Code | ViewPane 壳 + 布局 |
| 产品快捷键 | VS Code 产品层 | Host 核心 `dispatch→pass`；ui-shortcuts 不加载 |
| `vscode.chat` / `vscode.lm` 扩展 API | 保留底座 | 产品侧栏不得假装 `ChatViewPane.widget` |

## 2. 单链路

```
Renderer → http://127.0.0.1:<DshOrigin> → Door(/dsh-ide/*) → Host Peer
```

- 唯一门：`dsh-ide-plugin`
- 唯一主进程客户端：`DshLink`
- 唯一本机来源：`DshOrigin`
- 唯一产品 AI 面：`IDshSurfaceService`（官方 shell）

## 3. 连接状态机

```
HostDown → DoorUp → OriginUp → SurfaceBooted → MuxLive
```

| 状态 | 含义 | 所有者 |
|---|---|---|
| HostDown | 无 endpoint / Harness 未起 | 插件未发布端点 |
| DoorUp | `~/.dsh/dsh-ide-endpoint.json` 可用 | 插件 `door` |
| OriginUp | 本机回环 HTTP/WS 在听 | `DshOrigin` |
| SurfaceBooted | 官方 shell 已挂进 document | `IDshSurfaceService` |
| MuxLive | Host generation ready（`/api/remote.mux` opening frame / ConnectionState=`connected`） | Host `@deepseek-ai/dsh-client-connection`；IDE 仅镜像探测至 Cordis handle 可发现 |
| 退避重连 | Host `recovery-config`（500×2ⁿ / max 10s / 50–100% jitter；3s warn / 15s hard） | `platform/dsh/common/dshConnectionRecovery.ts`（从 Host 源码迁入）；壳起来后 `connection.reconnect()` |

每个转移只有一个 owner、一个 dispose 路径。UI 区分 **Retry（Host reconnect / 门重连）** 与 **冷启 Harness（仅 Surface 未 Boot）**。**SurfaceBooted ≠ MuxLive。**

## 4. 禁止项

1. 第二套客户端、第二套凭据、cookie 换票、磁盘猜 `dsh-web-frontend/dist`（默认关闭）。
2. 票进入渲染进程、`localStorage`、boot HTML、URL query。
3. 复活 Gen-A（`platform/dshClient`、`contrib/dsh/browser/vscode/*`）作为产品 AI 面。
4. 产品入口对 `ChatViewId` 取 `.widget` / `loadSession` 假装原生 ChatViewPane。
5. 渲染进程直连 Host 端口或绕过门。

## 5. 出口策略

| 场景 | 出口 |
|---|---|
| Surface 已 boot 的页面流量 | 仅 Origin（相对 `api/` 等由 transport 改写） |
| 启动前 chrome（探活 / launch） | 仅 DI 注入的 `IDshMainService` |
| 禁止 | 手搓 `ProxyChannel`、平行 HTTP 客户端 |

## 6. 借鉴边界（BaoCode）

可迁移：控制面/运行时拆开、包墙按权限、凭证隔离、生命周期可观察、代理保真、不重做 Agent。  
不可迁移：Flutter/GPU、弃 Electron、在 IDE 重画对话。
