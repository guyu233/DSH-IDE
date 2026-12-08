# DSH-IDE 控制面契约

> 权威边界。与其它文档冲突时以本文为准。
> 产品：DSH-IDE 是 DSH 的编辑器插件产品（非上游 VS Code fork 合入目标）。
> 路线：IDE 是壳（控制面），DSH 是唯一 Agent 运行时与对话 UI。

## 1. 能力归属

| 能力 | 归属 | IDE 允许做什么 |
|---|---|---|
| 会话 / 模型 / 工具 / 审批 / 对话 UI | DSH | 只转发与挂载，不实现第二套 |
| 页面渲染与静态资源 | DSH（经 Origin / EditorPeer） | 本机 Origin 代理，不拼 dist、不持 cookie |
| 认证与会话凭据 | EditorPeer + IDE 主进程 | editor credential 不出渲染进程 |
| 编辑器事实与 IDE 副作用 | VS Code | 按 §1.1 四层落点；**能力分层**对齐 Cursor（自动上下文 / `@` 附加 / 工具 / 人机 UI；非皮肤贴合） |
| 视图壳 / 布局 / 单实例 | VS Code | ViewPane 壳 + 布局 |
| 产品快捷键 | VS Code 产品层 | Host 核心 `dispatch→pass`；ui-shortcuts 不加载 |
| `vscode.chat` / `vscode.lm` 扩展 API | 保留底座（脊柱） | 产品侧栏不得假装 `ChatViewPane.widget` |

### 1.0 脊柱 · 产品门 · 剥皮（KEEP / DOOR / PEEL）

三层不要混成一棵树：

| 层 | 保留什么 | 为什么 | 代码落点 |
|---|---|---|---|
| **脊柱 KEEP** | `vscode.chat` / `vscode.lm` 所需 DI：`IChatService`、agents、LM/tools、`IChatSessionsService`、`IChatDebugService`（common）等 | 扩展契约与编辑/工具链路仍走 VS Code API；删掉会断生态与内部消费方 | `contrib/chat/common/**` + `chat.shared.contribution` 的 singleton / extension point |
| **产品门 DOOR** | 唯一用户 Conversation 入口 | 对话 UI 属于 DSH；IDE 只挂载 CanvasHost，不实现第二套 Chat | `dsh.toggleChat` → `revealDshProductChat` → `DshChatViewPane`（`ChatViewId` 槽）；`IChatWidgetService.revealWidget` / `openSession` 仅薄改道 |
| **产品面 PEEL** | stock Chat 编辑器/菜单/F1/Models/Customizations/MCP gallery/Sessions chrome… | 避免第二套产品 AI 面；缺 Host 显式离线，不 silent fallback | 已删或不再注册；禁止再加 stock 打开桥 |

硬规则：

1. **用户手势**只认 `dsh.toggleChat`（及布局对 `ChatViewId` / AuxBar 的显隐）。
2. **内部需要「露会话面」**只调 `revealDshProductChat`（现仅 `dsh.toggleChat` + `IChatWidgetService`）。
3. **禁止**再注册 `workbench.action.chat.open` / New Chat / Quick Chat 等产品桥，哪怕是 silent redirect。
4. **禁止**对 `ChatViewId` 取 `.widget` / `loadSession` 假装原生 `ChatViewPane`。

### 1.1 IDE→DSH 能力落点（定稿）

四层，互不重复主路径。实现时只走标注的那一层。

| 层 | 含义 | DSH-IDE 落点 |
|---|---|---|
| **自动上下文** | 每轮/写后进入模型，无需 tool、无需用户点 | Host 拼进 turn / system；经 EditorPeer inbox 从 IDE 取短事实 |
| **显式附加** | 用户本轮钉死上下文 | Composer `@` + F1/快捷键 → `__DSH_IDE__.compose` |
| **模型工具** | 模型主动调用 | `ide.*`（EditorPeer inbox）或已有 DSH 工具（`read`/`grep`/`bash`/`edit`…） |
| **人机 UI** | 只给人操作，不做 tool schema | Diff 接受/拒绝、SCM 提交、Debug/Testing 面板、审批 |

#### 自动上下文

| 能力 | 注入什么 |
|---|---|
| 工作区 cwd | 已有 `setWorkspace` → 会话 cwd |
| 活动文件 + 光标行 | 路径 + 行列（短）；不含全文 |
| 打开标签（可见编辑器） | 路径列表（有上限） |
| 诊断回灌 | **文件经 DSH 工具改完后**，自动附带该文件 Error/Warning（对齐 Cursor lint 回灌） |

#### 显式附加（Composer `@` / 快捷键）

| 能力 | 用户动作 |
|---|---|
| 选区 | 快捷键 / `@Selection` → compose（**选区只走这里**） |
| 文件 / 文件夹 | `@File` / `@Folder` |
| 当前文件诊断 | `@Diagnostics`（F1 `sendDiagnostics` 等同） |
| 工作区 diff | `@Diff`（未提交改动；对齐 Cursor `@Commit`） |
| 人终端输出 | `@Terminal`（只挂输出，不共享执行） |

#### 模型工具

| 工具 | 职责 |
|---|---|
| `ide.diagnostics` | 模型主动拉取 Problems（当前文件或 workspace） |
| `ide.openFile` | 打开并定位，让用户看到位置 |
| `ide.showDiff` | 在 IDE 打开对比；**接受/拒绝由人机 UI** |
| `ide.buffers` | 读未保存缓冲（磁盘 `read` 看不到的 dirty 内容） |
| DSH `read` / `grep` / `glob` / `edit` / `write` / `bash` | 文件与 shell 的唯一主路径 |
| DSH `lsp`（后端接 VS Code `execute*Provider`） | 定义 / 引用 / hover / 实现；**不另造一堆 `ide.goTo*`** |

以下**不做**独立 `ide.*` 工具（改走别层或已有 DSH 工具）：

| 不做的 tool | 改走 |
|---|---|
| `ide.selection` | 显式附加 |
| `ide.workspace` | 自动上下文（cwd + 活动文件 + 标签） |
| `ide.git` | `@Diff` + 需要时 `bash`/`git` |
| `ide.format` | 写后钩子自动 format（inbox 内部能力，**不**注册为模型工具） |
| `ide.tasks.run` / `ide.tests.run` / `ide.debug.*` 控制 | 人机 UI；或用户审批后的 `bash` |
| 完整 rename / 任意 code action 执行 | 不做 |

允许的只读发现（需要时再加，仍算工具层）：`ide.tasks.list`、`ide.tests.list`、`ide.symbols`——默认不进第一版体感必达清单。

#### 人机 UI

| 能力 | 行为 |
|---|---|
| Diff 接受 / 拒绝 | 只在 IDE；模型只负责 `ide.showDiff` 打开 |
| Git 提交 / 暂存 | SCM 视图；agent 不提交 |
| Debug 开始/停止、断点 | Debug 视图 |
| 跑 Task / 测试 | Tasks / Testing 视图；或用户在对话里让 agent 用 `bash` |
| 工具审批 | DSH 审批，不造第二套 |

#### 禁止

- 人终端与 agent `bash` 共享执行
- 第二套 Chat / 模型 / MCP UI
- 把选区、cwd、活动文件做成「模型必须先调 tool 才知道」的主路径

## 2. 单链路

```
Renderer → http://127.0.0.1:<DshOrigin> → EditorPeer session → Host
```

- 唯一会话主体：Host `createEditorPeer`（`principal.kind: 'editor'`）
- 唯一主进程客户端：`DshLink`（持有 editor credential；票/凭据不出渲染进程）
- 唯一本机来源：`DshOrigin`（数据面直连 Host 回环；控制面仅薄 EditorPeer 方法：hello / launch / inbox…）
- 唯一产品 AI 面：`IDshSurfaceService`（官方 shell）
- **旧 HTTP Door（11 路 `/dsh-ide/*` 反代 + 借 owner + 磁盘 ticket）不是产品路径**

## 3. 连接状态机

```
HostDown → PeerLive → OriginUp → SurfaceBooted → MuxLive
```

| 状态 | 含义 | 所有者 |
|---|---|---|
| HostDown | 无 endpoint / Harness 未起 / EditorPeer 未挂载 | 插件未发布端点 |
| PeerLive | EditorPeer 已挂载；无票 endpoint + 主进程 credential 可用 | Host `createEditorPeer` + 插件 `peer/` |
| OriginUp | 本机回环 HTTP/WS 在听 | `DshOrigin` |
| SurfaceBooted | 官方 shell 已挂进 document | `IDshSurfaceService` |
| MuxLive | Host generation ready（`/api/remote.mux` opening frame / ConnectionState=`connected`） | Host `@deepseek-ai/dsh-client-connection`；IDE 仅镜像探测至 Cordis handle 可发现 |
| 退避重连 | Host `recovery-config`（500×2ⁿ / max 10s / 50–100% jitter；3s warn / 15s hard；`followBrowserNetwork`） | `platform/dsh/common/dshConnectionRecovery.ts`（从 Host 源码迁入）；IDE Origin 默认 `followBrowserNetwork=false`；壳起来后 `connection.reconnect()` |

每个转移只有一个 owner、一个 dispose 路径。UI 区分 **Retry（Host reconnect / Peer 重连）** 与 **冷启 Harness（仅 Surface 未 Boot）**。**SurfaceBooted ≠ MuxLive。** IDE 窗经 `__DSH_TRANSPORT__` 挂载时，in-tree connection 强制 `followBrowserNetwork=false`（回环 Origin 不应被浏览器 offline 暂停）。Peer.abort ≡ PeerDown（撤 credential / admit）。

## 4. 禁止项

1. 第二套客户端、第二套凭据、cookie 换票、磁盘猜 `dsh-web-frontend/dist`（默认关闭）。
2. editor credential / 旧票进入渲染进程、`localStorage`、boot HTML、URL query。
3. 复活 Gen-A（`platform/dshClient`、`contrib/dsh/browser/vscode/*`）作为产品 AI 面。
4. 产品入口对 `ChatViewId` 取 `.widget` / `loadSession` 假装原生 ChatViewPane。
5. 渲染进程直连 Host 端口或绕过 Origin（主进程持凭据转发除外）。
6. 产品路径长期双轨：旧 Door HTTP 反代 + EditorPeer「以防万一」并存（γ）。
7. 产品 endpoint 再写 ticket；借 `owner` Peer 冒充 IDE 身份。

## 5. 出口策略

| 场景 | 出口 |
|---|---|
| Surface 已 boot 的页面流量 | 仅 Origin（相对 `api/` 等由 transport 改写） |
| 启动前 chrome（探活 / launch） | 仅 DI 注入的 `IDshMainService` |
| 禁止 | 手搓 `ProxyChannel`、平行 HTTP 客户端 |

## 6. 借鉴边界（BaoCode）

可迁移：控制面/运行时拆开、包墙按权限、凭证隔离、生命周期可观察、代理保真、不重做 Agent。
不可迁移：Flutter/GPU、弃 Electron、在 IDE 重画对话。
