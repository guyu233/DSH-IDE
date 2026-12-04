# 第一层：IDE 怎么接上 DSH（现状）

> 2026-12-01 16:10 左右。依据：`D:\DSH-IDE` 现有代码 + DSH 桌面版 `app.asar` 里自带的源码（不是猜的，下面每条都给了出处）。
> 范围：只讲"IDE ↔ DSH 的连接和接口"，不涉及界面长什么样、也不涉及 chat 面板内部。

---

## 0. 一句话现状

这个工程里其实有**两条各自独立的连接**，它们到今天为止**都没有真正跑通过一次**：

- **聊天那条**（IDE 主进程 → DSH 的接口）：协议是对的，代码是齐的，但进程里加载的还是旧版本，所以一次真实调用都没有发生。
- **界面那条**（IDE 主进程起本地代理 → 取 DSH 首页塞进工作台）：第一步就断了——**没有任何人告诉它 DSH 在哪**。

而且这两条用的"地址纸条"不是同一张：一条写的是"端口 + 票"，另一条要的是"来源地址 + 一次性登录链接"。两边互相不认识。

---

## 1. 先把角色摆清楚

| 角色 | 是什么 | 谁启动谁 |
|---|---|---|
| DSH（DeepSeek Harness） | 主程序，自己带一个本机 Web 服务（有端口），所有 AI 能力都在它里面 | 用户自己开 |
| IDE（DSH-IDE） | DSH 的一个插件，借 DSH 的 Electron 跑起来，`D:\DSH-IDE` 就是它的程序目录 | 由 DSH 的插件拉起 |
| 插件 `dsh-ide-plugin` | 装在 DSH 的 profile 里（软链到 `D:\DSH-IDE\dsh-ide-plugin`），是两边唯一的中间人 | 跟着 DSH 启动时加载 |

关键一点：**IDE 是插件拉起来的**，所以插件完全知道 DSH 的端口；但 IDE 是另一个进程，它只能靠"插件写下来的纸条"去找到 DSH。这一层的所有问题，几乎都出在这张纸条上。

---

## 2. 聊天那条路（IDE 主进程里的 `dsh` 通道）

### 2.1 它现在是怎么走的

| 步骤 | 谁做 | 具体位置 |
|---|---|---|
| 插件在 DSH 里拿到 DSH 的 Web 服务地址 | 插件 | `dsh-ide-plugin/index.js` 的 `publishEndpoint()` |
| 把"端口 + 票"写成一个文件 | 插件 | `~/.dsh/dsh-ide-endpoint.json` |
| IDE 读这个文件（缓存 2 秒） | IDE 主进程 | `dshMainService.ts` 第 125 行 `readEndpoint()` |
| 拼一个 HTTP 请求发给 DSH | IDE 主进程 | 同文件第 149 行 `call()` |
| 插件把请求转给 DSH 内部的接口层 | 插件 | `host/bridge.js` 的 `forward()` |
| 结果原样返回给 IDE | 插件 | 同上 |

### 2.2 我逐字段核对过，协议这一层是对的

拿 DSH 自带的源码和 IDE 实际发出的内容对了一遍：

| IDE 发出的 | DSH 要求的 | 结论 |
|---|---|---|
| 请求外壳 `{type:'client-request', rpcId, method, payload:{args}}` | 官方示例一模一样（`DSH-Web-后端接口总览.md` 第 866 行） | 对 |
| 方法名 `session/create`、`session/prompt`、`session/wait`、`session/list` | 四个都在 DSH 的方法表里 | 对 |
| `session/prompt` 的字段 `requestId / sessionId / mode / content` | `SessionPromptRequest` 就是这个形状 | 对 |
| `session/wait` 的字段 `afterSeq / timeoutMs` | `SessionWaitRequest` 一致 | 对 |
| 返回的 `reason` 三种值 `idle / input-required / timeout` | `SessionWaitValue` 一致 | 对 |
| 端点文件路径 `~/.dsh/dsh-ide-endpoint.json` | 插件写的就是这个路径 | 对 |

所以**不是协议写错了**。这一点要先说清楚，免得后面白改。

### 2.3 但它今天一次都没跑过

证据三条：

1. 磁盘上的 `index.js` 是 **15:02** 改的，而正在跑的 DSH 进程是 **11:47** 加载的插件；
2. `~/.dsh/dsh-ide-trace.log` 最后一行是 `03:47:14Z webServer injected`——这是旧版日志文案，新版写的是 `webServer + connection injected`；
3. `~/.dsh/dsh-ide-endpoint.json` **不存在**。

结论：**当前这台机器上，聊天这条路的真实调用次数是 0。** 不重启 DSH，改多少代码都等于没改。

### 2.4 重启之后大概会怎样（推演，还没实跑）

插件会：建一个"自己人"身份 → 在 DSH 的登录检查里挂上自己 → 注册三个对外口 → 等 Web 服务的端口出现 → 写纸条。

我核过 `webServer.port` 这个属性确实存在、监听完成后才有值，所以写纸条这一步没有问题。

但**票其实没起作用**，原因见 3.2——所以"通了"也只是"能调"，不等于"安全地调"。

---

## 3. 插件对外的三个口

| 路径 | 方法 | 谁能调 | 干了什么 | 真正的问题 |
|---|---|---|---|---|
| `/dsh-ide/status` | GET | 本机任何人，不需要任何凭据 | 返回状态，**顺便把票也返回了** | 票直接送人 |
| `/dsh-ide/api/...` | POST | 本机任何人，不需要任何凭据 | 把请求转给 DSH 内部接口，用的是**插件自己的"自己人"身份** | 调用者是谁完全不校验 |
| `/dsh-ide/launch` | POST | 本机任何人，不需要任何凭据 | 拉起 IDE 窗口 | 谁都能让机器弹一个 IDE |

### 3.1 设计本意

插件确实注册了一个"验票"的检查器：请求头里带 `DshIde <票>` 就放行，并且发一张"自己人"身份卡。

### 3.2 实际没接上

问题在 `bridge.js` 的 `forward()`：

```
把调用者请求头抄一份 → 然后无条件把 authorization 换成自己的票
```

也就是说：**不管调用者有没有票，转发时都会被换成插件自己的票。** 三个口又都设成"匿名可进"，所以验票那一步根本不会被触发。

顺带一提，`/dsh-ide/status` 本来是匿名可调的，却把票原样返回——等于把门钥匙挂在门上。

### 3.3 这不是理论风险

DSH 的接口里有读写文件、开终端、改设置这类"主人级"能力。本机任何一个程序只要能连上这个端口，就能以主人身份调用它们。

### 3.4 还有一个隐患：路由注册没跟插件的生命周期绑定

DSH 自己的插件注册路由时会用 `effect()` 把"注销"动作绑在插件上（我核过 `client-modules` 和 `auth-token` 两个包的写法）。这里直接 `register(...)`，把返回的注销函数丢了。结果是：插件一旦热重载，DSH 会报 `duplicate prefix route "/dsh-ide/api"`，外面那层 `try/catch` 又会把这个错误吞成一行日志——新代码看起来"加载了"，实际什么也没生效。

---

## 4. 界面那条路（IDE 主进程里的本地代理）

这条路的目标是：起一个本机小服务，把 DSH 的首页和资源转一遍，再把首页拆成"一串启动步骤"交给界面去执行。

### 4.1 它期待什么

`dshHostProxy.ts` 只认两种来源：

- 环境变量 `DSH_IDE_ENDPOINT`（DSH 的来源地址），可再配 `DSH_IDE_LAUNCH_URL`；
- 或者三个候选文件里的 `host-endpoint.json`，内容形如 `{ "origin": "http://127.0.0.1:xxxx", "launchUrl": "..." }`。

### 4.2 谁在生产这张纸条：没有人

- 插件写的是 `~/.dsh/dsh-ide-endpoint.json`，字段是 `port / ticket / apiPath`——**文件名不同、字段也不同**；
- 拉起 IDE 的 `launch.mjs` **没有设置任何 `DSH_IDE_*` 环境变量**（我全文件搜过，只有别的用途的 `DSH_IDE_DSH_NODE_PTY`）；
- 在 DSH 自己的 220MB 包里搜 `host-endpoint`，**一处都没有**——这个名字是 IDE 这边自己起的。

所以 `/dsh-ide/launch` 拉起来的 IDE，主进程一定会抛：

> dsh host proxy: 找不到 Host 端点（设置 DSH_IDE_ENDPOINT 或 DSH_IDE_ENDPOINT_FILE）

### 4.3 就算有人给了地址，还差一个登录凭据

DSH 的首页 `/` 是要登录的。我核过 `dsh-host-frontend-static` 的鉴权函数：**只有 dist 根目录和 `index.html` 要求登录，其它静态资源匿名可拿**。

代理拿到地址后，如果没有 cookie，就会在取首页时被拒（401/403），然后重试一次、还是 401，抛错。

代码里那条"用一次性链接换 cookie"的路（`authenticateHost`）本身写得挺严谨：要求链接和声明地址同源、只认 303 + `Set-Cookie`、错误信息不回显 token。**问题是没人给它这条链接。**

### 4.4 再往后还有两道坎

**第一道：前端 dist 找不到。**

- 实测这台机器上 `dsh-web-frontend/dist` 只存在于 `...\Programs\DeepSeek Harness\resources\app.asar\dsh\node_modules\@deepseek-ai\dsh-web-frontend\dist`（在 asar 包里，我解过包头确认 `index.html` 在里面）；
- 而 `distCandidates()` 的候选路径是 `resources\runtime\primary-runtime\dsh\node_modules\...`，**少了一层 `app.asar`**；
- `findDist()` 找不到就抛错，代理直接起不来。

**第二道：启动步骤里的资源地址是"相对当前页面"的。**

DSH 的启动表（`__DSH_BOOT__`）里，插件包的地址是**相对文档**的——这是 DSH 源码注释原话："relative to the document"。DSH 自己的页面基准是它自己的服务地址，所以没问题；但塞进 VS Code 的工作台页面后，基准变成 `vscode-file://`，这批地址会解析到根本不存在的地方。

现在的回放代码只做了一件事：把地址里的 `streamBaseUrl` 设成代理地址（那是给 WebSocket 用的），**没有给页面重建基准，也没有改写启动表里的地址**。`extractBootSteps` 只改写了 HTML 里 `<script src>` 和 `<link href>` 这两类，启动表是内联 JSON，不在改写范围。

---

## 5. 两边对照

| 同一件事 | 插件那边的认知 | IDE 这边的认知 |
|---|---|---|
| DSH 在哪 | 我知道，我写 `port` | 我要 `origin`，没人给我 |
| 怎么证明我是 IDE | 我有票，但我不检查 | 我发 `DshIde <票>`，但对方不看 |
| 首页怎么拿 | 没管（那是代理的事） | 要 cookie，但没人给 cookie |
| 前端静态文件 | 在 asar 里 | 按磁盘路径找，找不到 |
| 启动表里的地址 | 相对文档 | 直接照搬，基准是错的 |

---

## 6. 判定

| 能力 | 状态 | 依据 |
|---|---|---|
| 聊天接口调通 | **协议 ✅ / 运行 ❌** | 字段逐个对过；进程里是旧插件，端点文件不存在 |
| 界面接入 | **❌ 完全没通** | 无地址、无凭据、dist 找不到、启动表基准错 |
| 调用安全 | **❌** | 三个口匿名，验票不生效，status 还送票 |
| IDE 工作区传给 DSH | **❌** | `createSession({})` 传的是空对象，DSH 支持 `cwd`/`workspaceId` 但没人填 |
| 流式输出 | **❌** | 走 30 秒一轮的"等结果"，不是推流 |

---

## 7. 建议怎么改（按顺序）

**第 1 步：把两张纸条并成一张。**
只保留 `~/.dsh/dsh-ide-endpoint.json`，字段 `{port, host, ticket, apiPath}`。代理改成读这张纸条，不要再找 `host-endpoint.json`，也不要再依赖环境变量。

**第 2 步：让代理只跟插件说话，不要再去碰 DSH 的登录。**
插件已经握着"自己人"身份，可以在插件里再加两个只读口：

- `/dsh-ide/boot`：用自己人身份取首页 HTML 返回给代理（代理就不用 cookie 了）；
- `/dsh-ide/asset/...`：转发 `/assets`、`/plugins`（这两个在 DSH 那边本来就匿名）。

这样"来源地址 + 一次性登录链接 + cookie"三样全部不需要了。

**第 3 步：把 `/dsh-ide/api` 改成要验票。**
路由设成"需要凭据"，处理函数直接用 DSH 递进来的身份（不要再自己造一个），`forward()` 不再覆盖 `authorization`，而是先验票、验不过返回 401。顺手把 `status` 里的票去掉。

**第 4 步：dist 的候选补上 `app.asar`。**
在 `distCandidates()` 里加一条 `resources\app.asar\dsh\node_modules\@deepseek-ai\dsh-web-frontend\dist`。Electron 的 Node 能直接读 asar 里的文件，所以这条路可行，不用解包。

**第 5 步：给启动表重建基准。**
两条路选一条：注入 `<base href="代理地址/">`（省事，但要先确认工作台自己没在用相对地址）；或者把内联启动表解析出来，只把里面的相对地址改成代理绝对地址（只影响 DSH，风险小）。

**第 6 步：`createSession` 传 `cwd`。**
把当前 IDE 打开的工作区目录传过去，DSH 支持这个字段。

**第 7 步：注册路由用 `effect()` 包起来。**
避免热重载时"看起来加载了、实际没生效"。

---

## 8. 还没验证的部分（说明清楚，不糊弄）

1. 没有重启 DSH，所以"重启后会写纸条、能调通"是读代码推的，不是实测。
2. "启动表地址相对文档"这条来自 DSH 源码注释和 `comboUrl` 的实现，我没有真跑一遍页面去抓请求。
3. 首页 `/` 需要登录，是从 `frontend-static` 的鉴权函数读出来的，没有用真实请求验证过（因为手上没有 cookie）。
4. 代理起不来这件事是确定的（找不到端点必抛）；但"补上端点之后还会卡在哪一步"，我没有实际跑过——按代码只能推断会卡在取首页（无 cookie）、然后卡在 dist。

下一步只要允许重启一次 DSH，上面第 1、2 条就能立刻变成实测结论。
