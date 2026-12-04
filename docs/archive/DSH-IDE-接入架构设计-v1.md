> 实施结果与最终文件对照见 DSH-IDE-接入架构-v2-实施记录.md；本文是设计推演，代码以 v2 为准。

# DSH-IDE 接入架构设计 v1

> 2026-12-01。范围：DSH-IDE 与 DSH 的**连接方式**、**分层**、**两边功能去重**、**要删要改的清单**。
> 不含具体界面视觉设计，但包含界面与后端的接缝定义。
> 所有数字都是在这台机器上对着 `D:\DSH-IDE` 和 DSH 自带的源码数出来的。

---

## 一、设计目标

1. **只有一条连接。** 不是"两条各有用途"，而是"一个门、一个客户端、一个界面"。现在那两条（聊天直连、界面代理）合并成一条，不允许再出现第二套地址来源或第二套登录方式。
2. **分层清楚。** 每层只干一件事，跨层只能从上往下调，不能反向依赖。
3. **人能看懂。** 每层不超过 3 个文件，命名就是它干的事；不搞"为了以后可能要用"的抽象。
4. **稳。** 任何一环挂掉，能明确告诉用户挂在哪、能不能自己恢复，而不是白屏。
5. **快。** 一次启动只发必要的请求；对话是流式的，不是"憋 30 秒吐一段"。

**非目标**（这版不做）：
- 不做第二个聊天界面（VS Code 的聊天面板、内联聊天、终端聊天、笔记本聊天全部去掉）。
- 不做第三个 AI 后端（不保留任何"等等看"的 provider 开关）。
- 不重新实现 DSH 已有的东西（工具执行、会话、审批、插件市场、设置）。

---

## 二、"一条路"具体是什么

```
                      ┌────────────────────────────────────────────┐
                      │  DSH 主程序（Host）                         │
                      │  自己的 Web 服务（端口 P）                   │
                      │                                            │
                      │  ┌──────────────────────────────────────┐  │
      浏览器里的 DSH ──┼─▶│ 门：dsh-ide 插件的 7 个路由            │  │
      客户端（前端）    │  │  只有它对外，票是唯一的钥匙            │  │
                      │  └──────────────────┬───────────────────┘  │
                      └─────────────────────┼──────────────────────┘
                                            │ 本机 HTTP / WS
                        ┌───────────────────▼────────────────────┐
                        │ IDE 主进程                              │
                        │  DshLink   ：唯一的客户端（发请求、收流） │
                        │  DshOrigin ：唯一的本地来源（给页面用）   │
                        └───────────────────┬────────────────────┘
                                            │ IPC
                        ┌───────────────────▼────────────────────┐
                        │ 工作台                                  │
                        │  服务层：面（surface）的生命周期          │
                        │  界面层：Chat 视图 = 唯一的 AI 界面       │
                        │  编辑层：命令把编辑器上下文喂给 DSH       │
                        └────────────────────────────────────────┘
```

三个"唯一"要解释清楚，否则容易又被做成两条：

- **唯一的门**：DSH 那边只有插件注册的路由对外。DSH 自己的 `/api`、`/`、`/plugins` 不直接给 IDE 用，IDE 也不去碰它们。理由：那三个口要 cookie，而 cookie 只有 DSH 桌面版自己会发；插件手里已经有"自己人"身份，不需要再走一遍登录。
- **唯一的客户端**：主进程里只有一个类负责和 DSH 说话（`DshLink`）。任何地方要调 DSH，都调它。理由：现在 `DshMainService` 和 `DshHostProxy` 各写一套请求、各自维护自己的"DSH 在哪"，是这次所有问题的根源。
- **唯一的界面**：AI 界面就是 DSH 自己的客户端界面，挂在 Chat 视图里。VS Code 那套聊天 UI 全部删掉。理由：两套界面 = 两套流式渲染、两套工具卡、两套审批，永远对不齐。

**"唯一的本地来源"不是第二条路。** 页面的地址是 `vscode-file://`，而 DSH 的客户端要求"相对当前页面"去加载资源（DSH 源码原话：relative to the document）。所以必须在主进程起一个 `http://127.0.0.1:<随机端口>`，让页面有个真来源。它只是把请求转给那个门，不读磁盘、不碰 cookie、不自己找地址——所以它是门的本地映射，不是另一个入口。

---

## 三、分层

一共 6 层。前三层是"接得上"，后三层是"用得好"。

| 层 | 名字 | 只干这件事 | 落点 | 规模 |
|---|---|---|---|---|
| L0 | **门**（Host 侧 Node） | 认票、转发、启动 IDE、发布地址 | `dsh-ide-plugin/index.js` + `host/door.js` | 2 个文件 |
| L1 | **面**（Host 侧浏览器） | 和 DSH 自己的界面打交道（填输入框、拿当前会话） | `dsh-ide-plugin/client/index.js` | 1 个文件 |
| L2 | **链路**（IDE 主进程） | 唯一客户端：读地址、发请求、收流、重连 | `platform/dsh/electron-main/dshLink.ts` | 1 个文件 |
| L3 | **来源**（IDE 主进程） | 给页面一个本地地址，全部转给门 | `platform/dsh/electron-main/dshOrigin.ts` | 1 个文件 |
| L4 | **服务**（工作台） | 面的生命周期：启动一次、挂载、搬家、回收 | `workbench/services/dshSurface/**` | 2 个文件 |
| L5 | **用**（工作台） | Chat 视图壳 + 编辑器命令（把选区/文件/诊断喂进去） | `contrib/dsh/**` | 3 个文件 |

### L0 门（唯一的对外接口）

职责：认票、转发、启动 IDE、把"我在这"写下来。

| 路由 | 方法 | 要票 | 干什么 |
|---|---|---|---|
| `/dsh-ide/hello` | GET | **要** | 返回版本、能力清单、`{apiBase, wsPath}`。IDE 用它做"活着吗"的探活 |
| `/dsh-ide/render` | GET | **要** | 用插件自己的身份渲染首页 HTML（替代 cookie 那条路） |
| `/dsh-ide/asset/*` | GET | 不要 | 把 `/assets`、`/plugins` 转给 Host（这两个在 DSH 那边本来就匿名） |
| `/dsh-ide/api/*` | POST | **要** | 一元接口，转给 Host 的 Remote |
| `/dsh-ide/ws` | 升级 | **要** | 转到 `/api/remote.mux`，给流式用 |
| `/dsh-ide/launch` | POST | **要** | 拉起/聚焦 IDE 窗口 |
| `/dsh-ide/ide/inbox` | GET | **要** | IDE 长轮询，拿"DSH 想让 IDE 做的事"（见 L5 反向能力） |
| `/dsh-ide/ide/result` | POST | **要** | IDE 回传上面那件事的结果 |

三条硬规则：

1. **`/dsh-ide/api` 必须验票，并且用 WebServer 递进来的身份转发**，不再自己造身份、不再覆盖 `authorization`。现在那套"转发时无条件换成自己的票"等于没有验票（详见 `DSH-IDE-第1层-接入与后端对接.md` 第 3 节）。
2. **地址文件只写一份**：`~/.dsh/dsh-ide-endpoint.json`，字段 `{version, port, ticket, apiBase, wsPath, pid, updatedAt}`。不需要第二份 `host-endpoint.json`，也不需要环境变量。
3. **注册路由必须用 `effect()` 包住**，跟插件生命周期绑定。否则热重载时报"路由重复"，外面再一 `try/catch`，就变成"看起来加载了、实际没生效"。

### L1 面（和 DSH 界面打交道）

这是我这次设计里唯一的新东西，也是让"编辑器集成"能干净落地的关键。

DSH 的客户端支持第三方插件带"浏览器半边"：在 `package.json` 里声明 `dsh.client`（字段是 `platform`，可选 `inject` / `external` / `immediately`），插件就同时有了 Host 半边和浏览器半边，浏览器那半边的代码会被 DSH 当作自己的插件加载。

给它的职责只有一件：**把 IDE 想做的事翻译成 DSH 界面能接受的动作。** 对外暴露一个极小的函数表：

```js
window.__DSH_IDE__ = {
  compose(text)            // 把文本填进输入框（可以把光标放末尾）
  focus()                  // 把焦点挪到输入框
  session()                // 当前会话 id（没有就 null）
  setWorkspace(path)       // 告诉界面"这个窗口打开的是哪个目录"
}
```

为什么必须有这一层：编辑器里"把选中代码发给 AI"这件事，要么往输入框里塞字（直接操作 DOM，DSH 界面一改就崩），要么从 DSH 界面内部动手。后者是官方支持的扩展点，前者是碰运气。这一层让"改 DSH 界面"的风险收敛到 1 个文件。

### L2 链路（唯一的客户端）

职责：把"和 DSH 说话"这件事做到只有一处。

```
读地址（唯一文件，2 秒缓存）
  ├─ 探活：/dsh-ide/hello
  ├─ 一元：POST /dsh-ide/api/<ns>/<method>，带票
  ├─ 流：  WS /dsh-ide/ws，带票
  └─ 断线：退避重连（1s/2s/5s/10s，封顶 30s）
```

四条规则：

1. **所有请求从这里出**。工作台、视图、命令都不许自己拼 HTTP。
2. **票失效（401）只做一次纠正**：重读地址文件、重试一次；还失败就报"DSH 未运行"，不无限重试。
3. **一元调用只重试幂等的**（读类：`session/list`、`settings/get` 这类）。写类（`session/prompt`、`file/write`）绝不自动重试，避免重复提交。
4. **一条 WS 只能有一条**（DSH 规定同一个身份只允许一个 socket，重复会 409）。所以 `DshLink` 内部持有唯一连接，多处订阅共用一个多路复用器。

### L3 来源（本地地址）

职责：让页面有个 `http://127.0.0.1:*` 的来源，并把所有路径转给门。

| 页面请求 | 转给 |
|---|---|
| `/`、`/index.html` | `/dsh-ide/render` |
| `/assets/*`、`/plugins/*` | `/dsh-ide/asset/*` |
| `/api/*` | `/dsh-ide/api/*` |
| `/api/remote.mux`（升级） | `/dsh-ide/ws` |

它**不读磁盘**（不需要 `dsh-web-frontend/dist`，也就不会卡在 asar 里），**不碰 cookie**，**不解析 HTML**。

启动步骤的地址重写也归它：`/dsh-ide/render` 回来的 HTML 里所有同源地址改成 `http://127.0.0.1:<本地端口>`；启动表（`__DSH_BOOT__`）里那些"相对文档"的地址，改成以本地地址为基准（用 `<base>` 或者解析后重写，见第七节）。

### L4 服务（面的生命周期）

职责：一个窗口只启动一次面。

- `ensureStarted()`：探活 → 拿启动步骤 → 只在第一次真正回放；之后是"把已有的容器搬到新视图里"（re-parent），不再执行脚本。
- `attach(container)`：挂上，返回句柄。
- `detach()` / `dispose()`：把样式、脚本、容器还回去。
- 失败状态：`Booting | Ready | Error(reason)`，界面按状态显示，**不重载整个窗口**。

### L5 用（视图壳 + 编辑器命令）

**视图壳**：`DshChatViewPane` 只负责"给一个容器 + 订阅状态"，不画任何 AI 内容。

**编辑器命令**（这是 VS Code 作为 DSH 补充的地方，全部走 L1 的 `compose`）：

| 命令 | 干什么 |
|---|---|
| `dsh.sendSelection` | 取当前选区 + 文件路径 + 语言，拼成一段上下文，塞进输入框并聚焦 |
| `dsh.sendDiagnostics` | 取光标所在行的诊断，塞进输入框 |
| `dsh.sendFile` | 取当前文件路径（不塞全文，只给路径 + 光标位置） |

这三条命令的共同点是：**它们不做任何渲染、不自己发请求、不碰会话**。只负责"把编辑器知道而 DSH 不知道的东西，送进去"。

---

## 四、两个消费者，一个门

你说的"DSH 后端除了和 DSH 前端连接，还要和 DSH-IDE 那部分连接"，在这一版里就是**同一个门的两种用法**：

| 消费者 | 用什么 | 走哪条路 | 频率 |
|---|---|---|---|
| 页面里的 DSH 客户端 | 渲染页 + 静态资源 + 流 | `/dsh-ide/render`、`/dsh-ide/asset/*`、`/dsh-ide/ws` | 启动一次 + 常驻一条 WS |
| IDE 自己（主进程） | 一元接口 + 反向请求 | `/dsh-ide/api/*` + `/dsh-ide/ide/inbox` | 按需 |

两条路共用同一个端口、同一张票、同一个客户端类。区别只在于"发给谁看"：一个给页面，一个给编辑器。

**为什么不能共用一条流**：页面里的 DSH 客户端要的是完整事件（工具卡、审批、todo 全都要），IDE 要的是"够用就行"（比如诊断、打开文件）。硬把两者塞进同一条流，就要在客户端做过滤和二次分发，反而更复杂。

---

## 五、三条主流程

### 5.1 启动

```
用户点"打开 DSH 窗口"
 → 门 /dsh-ide/launch → 复制运行时、拉起 IDE
 → IDE 主进程 DshLink 读 ~/.dsh/dsh-ide-endpoint.json
 → GET /dsh-ide/hello（验票，确认活着、拿版本）
 → DshOrigin 起本地端口
 → L4 ensureStarted → GET /dsh-ide/render（拿 HTML）
 → 抽启动步骤 → 起页面 → DSH 客户端长出来
```

失败点与表现：地址文件不存在 → "DSH 没在跑"；hello 401 → "票失效，请重启 DSH"；render 失败 → "界面没起来"，给"重试"按钮（不重载窗口）。

### 5.2 一次对话

```
用户在 DSH 界面里打字（这是 DSH 自己的输入框）
 → DSH 客户端自己 POST /api/session/prompt（经本地来源转到门）
 → 流式事件经 /dsh-ide/ws 回来
 → DSH 界面自己渲染
```

注意：**IDE 不参与这一条**。IDE 不需要知道用户说了什么、AI 答了什么——它就是宿主。这也是"一个界面"的好处：不用同步两份状态。

### 5.3 DSH 改了文件

```
DSH 的工具改文件（它自己的 sandbox 里）
 → 文件在磁盘上变了
 → VS Code 的文件监听发现变化 → 编辑器/源代码管理自然显示
 → （可选）DSH 主动问编辑器"有没有编译错误" → 经 /dsh-ide/ide/inbox
 → IDE 取 LSP 诊断 → 回传 → DSH 拿到诊断继续修
```

这条是 VS Code 真正能**补充** DSH 的地方：DSH 没有语言服务器，而 VS Code 有。让 agent 改完代码后看一眼"编辑器报什么错"，比它自己猜要准得多。

前提是两边看的是同一个目录——所以 `session/create` 必须把 IDE 打开的工作区传过去（`cwd`）。现在传的是空对象。

---

## 六、功能去重矩阵

原则：**同一个能力只留一份实现，另一份删掉或者退回"只管自己那一半"。**

### 6.1 DSH 能替代 VS Code 的 → 删 VS Code 的

| VS Code 里的东西 | DSH 里对应的 | 结论 |
|---|---|---|
| 聊天面板、内联聊天、Quick Chat、终端里的聊天、笔记本里的聊天 | DSH 客户端界面 | **全删**。这是最大的一块，见第七节 |
| 聊天会话的存储、标题、历史、导出 | `session` 命名空间 | 删 VS Code 的；历史只在 DSH 里 |
| 语言模型选择、密钥、额度 | `llm`、`credentials`、`settings` | 删 VS Code 的 chat 设置；模型只在 DSH 里选 |
| 提示词/自定义指令/斜杠命令 | `commands`、`skills`、`agent-instructions` | 删 VS Code 的；指令只在 DSH 里写 |
| 工具调用、审批、权限预设 | agent-loop、`permissionPresets` | VS Code 本来就没有，不用删也不用建 |
| 附件上传、图片引用 | `fileUploads`、`fileReferences` | 用 DSH 的 |
| MCP / 插件市场 | `mcpManager`、`pluginMarket`、`pluginManager` | 用 DSH 的；IDE 的扩展市场不承载 AI 插件 |
| 任务进度、后台任务 | `job`、任务卡 | 用 DSH 的；IDE 通知只报编辑器事件 |

### 6.2 VS Code 能补充 DSH 的 → 保留，并接上

| VS Code 能力 | 为什么 DSH 替代不了 | 怎么接 |
|---|---|---|
| 编辑器 + 语言服务（补全、跳转、诊断、格式化） | DSH 没有语言服务器 | 原样保留；诊断通过反向通道喂给 DSH |
| 差异对比视图 | DSH 只有 unified diff 文本（`changes.diff`），没有并排/内联高亮 | 保留 VS Code 的 diff 编辑器；DSH 提供数据 |
| 源代码管理 | DSH 没有提交/分支 UI | 保留；agent 用 bash 调 git，人在 IDE 里提交 |
| 调试器 | 没有 | 保留 |
| 人用的终端 | DSH 的 `terminal` 是给 agent 执行命令用的，不是给人敲的 | 保留 VS Code 终端；**两边不互通**（agent 的命令在 DSH 的沙箱里跑，避免污染人的终端） |
| 文件树 / 全局搜索 | DSH 的 `workspaceFiles` 是 agent 的工具 | 保留 IDE 的；把打开文件夹同步成 DSH 的 workspace |
| 键盘、命令面板、设置页、主题、多窗口 | 编辑器基础设施 | 保留；快捷键混合模型（核心 inject/invoke + VS Code 独占按键）；见 `DSH-快捷键恢复与重叠清单.md` |

### 6.3 两边都有、但受众不同的 → 划清边界，不做桥

| 能力 | 人的入口 | 机器的入口 | 边界 |
|---|---|---|---|
| 终端 | VS Code 终端 | DSH bash 工具 | 不共享 shell、不共享历史 |
| 搜索 | VS Code 搜索面板 | DSH 搜索工具 | 不互相调用 |
| 设置 | VS Code 设置页（编辑器项） | DSH 设置面板（AI 项） | **VS Code 设置页里不再出现任何 DSH/AI 项**，避免两处都能改 |
| 通知 | IDE 通知（保存失败、扩展报错） | DSH 任务卡（跑任务、等审批） | 各报各的 |

---

## 七、删除清单（这是最大的一块收益）

现在这个 IDE 里同时住着两套 AI 栈：DSH 的，和 VS Code 自带的。第二套已经没人用了，但代码还全在，还在编译、还在修。

| 目录 | 文件 | 行数 | 处置 |
|---|---|---|---|
| `src/vs/workbench/contrib/chat` | 1152 | 451,527 | 删 |
| `src/vs/platform/chatContracts` | 354 | 55,063 | 删（AHP 那套已经确定不做了） |
| `src/vs/workbench/contrib/inlineChat` | 22 | 5,209 | 删 |
| `src/vs/workbench/services/chat` | 2 | 1,430 | 删 |
| `src/vs/platform/chat` | 6 | 759 | 删 |
| `src/vs/platform/copilotConnectors` | 4 | 370 | 删 |
| `src/vs/platform/agentHost` | 2 | 34 | 删 |
| **合计** | **1542** | **约 51.4 万行** | |

外加散落在别处的：扩展 API 里的 `chat` / `languageModel` 那十几个 `mainThread*`/`extHost*` 文件、终端里的 `terminalContribChatExports.ts`、笔记本里的 `notebook.chat.contribution.ts`。

**不要一次删完。** 顺序按"依赖从外到内"：

1. **先摘入口**：命令、菜单、视图注册、欢迎页卡片、状态栏按钮。这一步不改逻辑，只让用户看不到。验收：界面干净，功能还在（DshChat 通道不受影响）。
2. **再删内联聊天和终端/笔记本里的聊天**：它们只依赖 `IChatService`，独立度高。
3. **再删扩展 API 里的 chat/languageModel**：这会让第三方 AI 扩展彻底装不进来——这是想要的，但要同步把 `mainThreadChatAgents2` 等注册从 `extHost.protocol` 里摘掉。
4. **最后删 `contrib/chat` 与 `platform/chatContracts`**：这一步会碰到很多类型的引用，建议单独一个提交、单独验证。

验收标准（每一步都要过）：`transpile-client` 通过、IDE 能启动、DSH 界面能出来、能发一条消息。

---

## 八、稳定与性能

| 场景 | 现在的做法 | 这版的做法 | 为什么 |
|---|---|---|---|
| 启动 | 解析 HTML + 逐个请求资源 + 找 dist | 一次 `/dsh-ide/render` + 本地来源转发 | 少一次磁盘探测、少一次 cookie 交换；dist 在 asar 里也不用管 |
| 对话 | 30 秒一轮问"好了没" | 一条 WS 收流 | 首字延迟从"最长 30 秒"变成"来就推" |
| 断线 | 报错，等用户重来 | 退避重连 + 用 seq 续上 | 会话不丢 |
| DSH 重启 | 一直 401 | 重读地址文件一次，失败转"DSH 未运行" | 不无限刷 |
| 视图搬家 | 可能二次 boot | re-parent | 不重复执行脚本，不产生第二套 React |
| 大文件 | 全读进内存 | 直通转发 | 不炸内存 |
| 静态资源 | 每次全量 | 依赖 Host 自带 ETag/304 | 二次启动几乎零流量 |

一条要求：**所有超时都要显式设**（连接 3 秒、一元 30 秒、WS 心跳 20 秒）。现在很多 `fetch` 没有超时，Host 一卡，IDE 就跟着卡死。

---

## 九、迁移步骤

| 步 | 做什么 | 验收 | 可回滚 |
|---|---|---|---|
| 1 | 门改造：合并地址文件、`/api` 改验票、注册用 `effect()`、加 `/hello` `/render` `/asset` `/ws` | `hello` 返回版本；`probe` 能调通 `session/list`；不带票的 `/api` 返回 401 | 是（旧路由保留一个版本） |
| 2 | 主进程合并：`DshLink` + `DshOrigin` 取代 `DshMainService` + `DshHostProxy` | IDE 启动无"找不到 Host 端点"；Chat 视图出 DSH 界面 | 是（旧服务先不删，只是不再被调用） |
| 3 | 面生命周期：re-parent、错误态、重试按钮 | 关掉侧栏再打开不白屏；杀掉 DSH 后界面给出明确提示 | 是 |
| 4 | 流式：接 `/dsh-ide/ws`，去掉 30 秒轮询 | 首字 < 1 秒；长回答边生成边显示 | 是（保留轮询兜底一个版本） |
| 5 | 编辑器集成：三条命令 + `dsh.client` 半边 | 选中代码点命令，DSH 输入框里出现上下文 | 是 |
| 6 | 删 VS Code 的 AI 栈（按第七节的四小步） | 每小步都过 transpile + 启动 + 一条消息 | 逐小步可回滚 |
| 7 | 反向能力：`ide.diagnostics`（可选） | 改完文件后 DSH 能拿到诊断 | 是 |

---

## 十、风险与取舍（提前说清楚）

1. **L1 面这一层依赖 DSH 的客户端插件机制。** 我已确认它支持第三方包声明 `dsh.client`（`dsh-client-modules` 的 `parseDshClient` 接受 `platform`/`inject`/`external`/`immediately`），但具体打包方式要落地时按它的构建约定对齐。如果这条路发现走不通，退路是"命令只做复制到剪贴板 + 聚焦"，功能会打折但不至于崩。
2. **删 51 万行有风险。** 所以分四步、每步单独验证。`contrib/chat` 被 47 个文件引用，其中大部分是扩展 API，少数是笔记本/终端/测试——这些要一起处理。
3. **agent 的终端和人的终端分开**，这意味着 agent 看不到人在终端里跑过什么。这是故意的：混在一起会带来"AI 把你正在跑的命令打断了"这类问题。
4. **不桥接 DSH 的 `changes.diff` 到 VS Code 的 diff 视图（第一版）**。第一版靠文件监听自然显示，够用；专门做一个"改动面板"反而是第二套 UI。
5. **票仍然是本机信任模型。** 它防的是"别的程序随手就能调"，不防"同一个人故意读文件拿票"。真要更强，需要 DSH 侧的进程级授权，那是 DSH 的事，不是 IDE 的。

---

## 十一、和现有代码的对应关系

| 现在 | 之后 | 动作 |
|---|---|---|
| `dsh-ide-plugin/index.js`（路由 + 发布 + 启动） | 拆成 `index.js`（装配）+ `host/door.js`（路由/验票/转发/发布） | 改 |
| `dsh-ide-plugin/host/bridge.js` | 并入 `door.js`，去掉"覆盖 authorization" | 改 |
| 新增 `dsh-ide-plugin/client/index.js` | 面的浏览器半边 | 新增 |
| `platform/dsh/electron-main/dshMainService.ts` | `dshLink.ts` | 合并 |
| `platform/dshHost/electron-main/dshHostProxy.ts` | 拆成 `dshLink.ts` + `dshOrigin.ts` | 合并 + 拆 |
| `platform/dshHost/common/dshHostProxyIpc.ts` | 并入 `platform/dsh/common/dshProtocol.ts`（只有一套类型） | 合并 |
| `workbench/services/dshHost/**` | `workbench/services/dshSurface/**`（2 个文件） | 改名 + 精简 |
| `contrib/dsh/browser/*` | 视图壳 + 3 条命令 | 精简 |
| `contrib/dshChat/**` | **删除**（不再有第二个聊天后端） | 删 |
| `contrib/chat`、`inlineChat`、`chatContracts` 等 | 删除（见第七节） | 删 |
| `dsh-ide-adapter/` | 删除（能力和 `dsh-ide-plugin/lib` 重复） | 删 |

最终形态：**门 2 个文件、面 1 个文件、链路 1 个、来源 1 个、服务 2 个、视图 3 个**——加起来 10 个文件左右，就是 IDE 这边的全部接入代码。剩下的都是 VS Code 原来就有的编辑器能力。
