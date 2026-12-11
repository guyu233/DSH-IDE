# W3-DEAD 完整扫描表（_raw）

扫描日期：2026-12-10  
方法：自写 Node 脚本（`docs/workbench/w3/_probe/w3-reach.mjs`、`w3-dup.mjs`），相对 import 闭包；无 knip/ts-prune；只读扫描，未改任何运行期文件。  
机器可读输出：`docs/workbench/w3/_probe/w3-reach-output.json`

---

## Q1 生产闭包未引用文件（3）

定义：入口 `dsh-ide-plugin/index.js` + `dsh-ide-plugin/catalog/client.js`，递归相对 import，排除 `node_modules`/`dist`/`scripts/**`。  
生产闭包大小：46；非脚本 importable 文件：49；未被闭包引用：3。

| # | 文件 | 说明 |
|---|---|---|
| 1 | `catalog/locale/en.json` | 由 Cordis locale 服务消费（`client.js` 通过 `inject:['locale']` + `registerDictionaries` 注册），非静态 import；属运行期依赖，**非真死代码** |
| 2 | `catalog/locale/zh.json` | 同上 |
| 3 | `package.json` | 插件清单，由 Cordis 加载器读取，非 import；**非死代码** |

结论：静态闭包 3 个"未引用"均有运行期加载机制，不能判死。

---

## Q2 仅被 scripts/** 引用的导出（21）

判定：导出符号在 46 个生产闭包文件中无其他文件引用 token，仅 scripts 中引用。完整 21 项如下：

| # | 文件 | 导出 | 引用脚本 |
|---|---|---|---|
| 1 | `launch/borrow/fs.mjs` | `CrossDeviceLinkError` | probe-borrow-cross-volume.test.mjs, probe-launch-reuse.test.mjs |
| 2 | `launch/borrow/fs.mjs` | `hardlinkOnly` | probe-borrow-cross-volume.test.mjs |
| 3 | `launch/host-peers.mjs` | `peerRelativeCandidates` | probe-host-peers.test.mjs |
| 4 | `launch/host-peers.mjs` | `isInsideAsar` | probe-host-peers.test.mjs |
| 5 | `launch/host-peers.mjs` | `peerAlreadyResolvable` | probe-host-peers.test.mjs |
| 6 | `launch/host-peers.mjs` | `peerLocallyWired` | probe-host-peers.test.mjs |
| 7 | `launch/host-peers.mjs` | `peerLinkPath` | probe-host-peers.test.mjs |
| 8 | `launch/host-peers.mjs` | `resolvePeerCandidate` | probe-host-peers.test.mjs |
| 9 | `launch/host-peers.mjs` | `writeAsarReexportShim` | probe-host-peers.test.mjs |
| 10 | `launch/host-peers.mjs` | `asarReexportSpecifier` | probe-host-peers.test.mjs |
| 11 | `launch/host-peers.mjs` | `connectPeerPackage` | probe-host-peers.test.mjs |
| 12 | `launch/launch.mjs` | `readCodeLockPid` | probe-launch-reuse.test.mjs |
| 13 | `launch/launch.mjs` | `waitForCodeLockPid` | probe-launch-reuse.test.mjs |
| 14 | `peer/body.mjs` | `readBoundedBodyFromRequest` | probe-control-body-budget.test.mjs |
| 15 | `peer/credential.mjs` | `EDITOR_AUTH_SCHEME` | probe-editor-peer-lib.test.mjs |
| 16 | `peer/endpoint.mjs` | `ENDPOINT_FILE` | 6 个 probe（apps/bridge/discovery/endpoint-mode/endpoint-path/launch-focus） |
| 17 | `peer/endpoint.mjs` | `CREDENTIAL_FILE` | 7 个 probe（同 16 + open-routes） |
| 18 | `peer/endpoint.mjs`（实为 .mjs） | `readEndpoint` | dsh-ide-open.mjs + 6 probe |
| 19 | `peer/endpoint.mjs` | `readCredential` | 5 个 probe |
| 20 | `peer/open-routes.mjs` | `mapLaunchFailure` | probe-open-routes.test.mjs |
| 21 | `peer/paths.mjs` | `SESSION_ROOT` | probe-agent-boundary.test.mjs, probe-session-paths.test.mjs |

注：18/19 实际文件为 `peer/endpoint.mjs`（机器输出中显示 `peer/endpoint.mjs`），是生产闭包内文件，导出仅供测试/CLI 脚本消费。

结论：21 个导出为"测试/工具可见接口"，不可直接判死；删除前须同步删测试或确认契约废弃。

---

## Q3 空壳机制核验

- `agent/tools.js`：`registerIdeTools(tools, inbox)` **注册 0 个工具**；`tools.register` 调用次数 = 0；返回空 disposer。注释明确 §2 七个 ide_* 工具"approved, implementation pending"。
- `agent/attach.mjs` 为其保留的机制：
  - `ctx.inject(['tools'], …)` 同步捕获 tools（L34–45，12 行）
  - `injected.effect(() => …)` 生命周期作用域（L47–112，66 行）
  - 懒加载 `import('./tools.js')` + mount/unmount disposer（L66–89，24 行）
  - presence 订阅 `inbox.subscribePresence(onPresence)`（L91–100，10 行）
  - 合计 tools 专属块 **74 行**（L34–112），另 tools.js 本体 29 行。
- `agent/auto-context.mjs` L89–100：12 行 presence 门控（非 tools 专属，服务于 ide.context ask，与空壳 tools 无直接关系）。
- 判定：**空壳成立**——74 行机制只为 0 个工具服务。但 mount/unmount 路径有测试锁定（`probe-ide-tools-contract`、`probe-l4-inject-crash`），删除需同步改测试，并保留 §2 未来落点。

---

## Q4 重复实现核验

两段 `createEditorPeer` 函数体提取 + 归一化（去注释/空白/可选链/TS 转译差异/空 catch 表达），做 LCS 行级 diff：

| 指标 | 数值 |
|---|---|
| 插件侧归一化行数 | 38 |
| Desktop lib 侧归一化行数 | 35 |
| 相同行 | 25 |
| 删除行（仅插件侧） | 13 |
| 新增行（仅 lib 侧） | 10 |
| **归一化差异行数** | **23** |

关键差异：
- 凭证：`randomBytes(24).toString('hex')` vs `mintEditorCredential()`（lib 走主进程凭证）
- Peer 构造：`connection.createPeer({...})` vs `new Peer(this.ctx, {...})`
- 认证：`presentAsOwnerSurface(peer)` vs `return peer`（安全语义不同）
- 可选链/语法：`connection.disposed === true` 展开 vs `this.disposed` 单行；`authenticate(request){}` vs 箭头函数；空 catch 两行 vs 一行（纯格式，已归一化但 LCS 仍计差异）
- dispose 主体、abort 监听、返回值（id/peer/credential/signal/dispose）**完全一致**（25 行相同）

结论：并非完全同构（差异 23 ≠ 0）；重复实现属"结构同构、语义有差"的兼容 shim，不能无条件判死——需确认 Deck Desktop lib 版本覆盖后再决定是否移除。

---

## Q5 未跟踪运行期文件（6）与 importer

`git ls-files --others --exclude-standard dsh-ide-plugin | grep -v scripts/` → 6 个：

| # | 文件 | importer（相对 import） |
|---|---|---|
| 1 | `launch/borrow/manifest.mjs` | `launch/launch.mjs`, scripts/probe-borrow.test.mjs, scripts/probe-install-execute.test.mjs |
| 2 | `launch/ready-stamp.mjs` | `launch/controller.mjs`, `launch/install-prepare.mjs`, scripts/dsh-ide-open.mjs, scripts/probe-install-execute.test.mjs |
| 3 | `launch/startup-window.mjs` | `launch/controller.mjs` |
| 4 | `peer/json-body.mjs` | `peer/open-routes.mjs`, `peer/session.mjs`, `peer/startup-routes.mjs`, scripts/probe-json-body.test.mjs |
| 5 | `peer/startup-routes.mjs` | `peer/session.mjs`, scripts/probe-startup-routes.test.mjs |
| 6 | `shared/dsh-home.mjs` | `peer/endpoint.mjs`, `shared/trace.mjs` |

结论：6 个全部有生产 importer（DEV-W3-01 验收数 6 成立），非孤儿；应补 git add 而非删除。

---

## Q6 体积 Top 15（排除 node_modules/dist）

| # | 字节 | 文件 |
|---|---|---|
| 1 | 60848 | `catalog/client.js` |
| 2 | 21359 | `README.md` |
| 3 | 16972 | `scripts/probe-attach-depth.test.mjs` |
| 4 | 16091 | `scripts/probe-plugin-lifecycle.test.mjs` |
| 5 | 14284 | `icon.svg` |
| 6 | 12501 | `agent/auto-context.mjs` |
| 7 | 12358 | `launch/controller.mjs` |
| 8 | 11861 | `scripts/probe-borrow.test.mjs` |
| 9 | 11281 | `agent/inbox.mjs` |
| 10 | 10790 | `scripts/probe-lifecycle-regressions.test.mjs` |
| 11 | 10729 | `peer/session.mjs` |
| 12 | 10686 | `launch/host-peers.mjs` |
| 13 | 9411 | `launch/launch.mjs` |
| 14 | 9151 | `peer/install-editor-peer-contract.mjs` |
| 15 | 9009 | `scripts/build-plugin.mjs` |

Top 5（回执用）：catalog/client.js (60848)、README.md (21359)、probe-attach-depth.test.mjs (16972)、probe-plugin-lifecycle.test.mjs (16091)、icon.svg (14284)。

---

## Q7 依赖树

```json
{
  "deps": {},
  "peer": {
    "@deepseek-ai/dsh-tools": "^0.2.3-alpha.4",
    "@deepseek-ai/dsh-subprocess": "^0.2.3-alpha.4",
    "@deepseek-ai/schemastery": "^3.19.0 || >=3.20.0-0 <4.0.0-0"
  }
}
```

运行期 import 核对：
- `@deepseek-ai/dsh-tools` → `index.js` 引用（仅类型/注入标识）
- `@deepseek-ai/dsh-subprocess` → `launch/scrub-env.mjs` 引用
- `@deepseek-ai/schemastery` → `config.mjs`, `launch/host-peers.mjs`, `shared/host-package.mjs` 引用
- 无冗余 peer；devDependencies 为空。
