# W3-REV 静态扫描原始表

工作目录：`D:\DSH-IDE`。扫描范围按任务书：模块级 `let/const` 为 `{launch,peer,agent,shared,catalog}`（排除 `node_modules`）；timer/listener/effect 为整个 `dsh-ide-plugin`（排除 `node_modules`、`scripts/**`）。本机无 `rg`，用 PowerShell `Select-String` 同正则等价扫描；下列行均为命令原样命中。

## 1. 统计

| 扫描 | 命中数 |
|---|---:|
| `^(let\|const) [A-Za-z_$]+ *=` | 55 |
| `setInterval\|setTimeout\|process.(on\|once)\|addEventListener\|\.watch\(` | 18 |
| `ctx.effect\|ctx.inject\|inner.effect\|injected.effect` | 26 |
| 裸注册候选（timer/process hook/DOM listener，排除类型注释、工具函数 `sleep`、限时等待） | 13 |
| 未包裹：无 clear/remove/effect disposer 覆盖 | 0 |
| 未 unref 的长生命周期 interval | 1（`catalog/client.js:1339`） |
| 双实例串扰 | 1（`launch/lifecycle.mjs`，见 double-instance 脚本） |

判定口径：
- “被 clear 覆盖”含正确路径上的 `clearTimeout/clearInterval/removeListener/removeEventListener` 或显式 disposer 回调。
- “effect disposer”指注册发生在 `ctx.effect/injected.effect` 工厂返回值内、由 Cordis 作用域释放。
- “裸注册候选数”只数实际注册点；注释、`sleep(ms)` 通用工具、`waitForCodeLockPid` 的限时等待不计。`signal.addEventListener('abort', {once:true})` 算实际注册，因有显式 remove 覆盖所以“未包裹”仍为 0。

## 2. 模块级 `let/const`（55 条，file:line）

```
dsh-ide-plugin/launch/controller.mjs:28:const IDE_EXIT_POLL_MS = 2_000
dsh-ide-plugin/launch/launch.mjs:22:const CODE_LOCK = 'code.lock'
dsh-ide-plugin/launch/launch.mjs:24:const CODE_LOCK_WAIT_MS = 15_000
dsh-ide-plugin/launch/launch.mjs:25:const CODE_LOCK_POLL_MS = 50
dsh-ide-plugin/launch/lifecycle.mjs:21:let idePid = null
dsh-ide-plugin/launch/lifecycle.mjs:22:let hooksInstalled = false
dsh-ide-plugin/launch/lifecycle.mjs:23:let activeExitHandler = null
dsh-ide-plugin/launch/lifecycle.mjs:24:let lastExitHandler = null
dsh-ide-plugin/launch/lifecycle.mjs:26:let installedListeners = []
dsh-ide-plugin/launch/scrub-env.mjs:13:const ELECTRON_IDENTITY = new Set([
dsh-ide-plugin/launch/scrub-env.mjs:24:const PARENT_EDITOR_IDENTITY = new Set([
dsh-ide-plugin/launch/startup-window.mjs:26:const STARTUP_TARGET_IDE = 'ide'
dsh-ide-plugin/launch/startup-window.mjs:27:const STARTUP_TARGET_DESKTOP = 'desktop'
dsh-ide-plugin/launch/startup-window.mjs:28:const STARTUP_TARGET_LAST = 'last'
dsh-ide-plugin/launch/startup-window.mjs:43:const STATE_FILE = 'startup-window.json'
dsh-ide-plugin/launch/startup-window.mjs:44:const STATE_VERSION = 2
dsh-ide-plugin/launch/borrow/discover.mjs:9:const VERSION_FILE = 'version'
dsh-ide-plugin/launch/borrow/shims.mjs:16:const pluginRoot = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
dsh-ide-plugin/launch/borrow/shims.mjs:17:const openScript = join(pluginRoot, 'scripts', 'dsh-ide-open.mjs')
dsh-ide-plugin/peer/body.mjs:10:const MAX_OPEN_BODY_BYTES = 64 * 1024
dsh-ide-plugin/peer/credential.mjs:8:const SCHEME_PREFIX = `${EDITOR_AUTH_SCHEME} `
dsh-ide-plugin/peer/endpoint.mjs:14:const ENDPOINT_VERSION = 2
dsh-ide-plugin/peer/http.mjs:6:const HOP_BY_HOP = new Set([
dsh-ide-plugin/peer/install-editor-peer-contract.mjs:31:const OWNER_PRINCIPAL = Object.freeze({ kind: 'owner' })
dsh-ide-plugin/peer/startup-routes.mjs:14:const MAX_TARGET_LENGTH = 32
dsh-ide-plugin/agent/auto-context.mjs:12:const MUTATING_TOOLS = new Set(['write', 'edit', 'apply_patch'])
dsh-ide-plugin/agent/auto-context.mjs:19:const CONTEXT_DIRTY_MIN_MS = 400
dsh-ide-plugin/agent/auto-context.mjs:21:const CONTEXT_STALE_BEFORE_TOOL_MS = 1_500
dsh-ide-plugin/agent/auto-context.mjs:23:const CONTEXT_RETRY_MAX_MS = 5 * 60_000
dsh-ide-plugin/agent/auto-context.mjs:25:const DIAG_SPILL_CHARS = 6_000
dsh-ide-plugin/agent/inbox.mjs:8:const DEFAULT_ASK_TIMEOUT_MS = 30_000
dsh-ide-plugin/agent/inbox.mjs:9:const DEFAULT_POLL_TIMEOUT_MS = 25_000
dsh-ide-plugin/agent/inbox.mjs:11:const DEFAULT_NO_TAKER_GRACE_MS = 2_000
dsh-ide-plugin/agent/inbox.mjs:17:const PRESENCE_GRACE_MS = 35_000
dsh-ide-plugin/agent/inbox.mjs:23:const NO_TAKER_STALE_MS = 5_000
dsh-ide-plugin/shared/host-package.mjs:17:const HOST_PACKAGE_ROOTS = [
dsh-ide-plugin/shared/trace.mjs:12:const TRACE_FILE = join(dshHome(), 'dsh-ide-trace.log')
dsh-ide-plugin/shared/trace.mjs:13:const TRACE_MAX_BYTES = 2 * 1024 * 1024
dsh-ide-plugin/catalog/client.js:10:const NS = 'dsh-ide'
dsh-ide-plugin/catalog/client.js:11:const APP_ID = 'dsh-ide'
dsh-ide-plugin/catalog/client.js:12:const LAUNCH_ROUTE = '/dsh-ide/launch'
dsh-ide-plugin/catalog/client.js:13:const STARTUP_ROUTE = '/dsh-ide/startup'
dsh-ide-plugin/catalog/client.js:14:const LAUNCH_TIMEOUT_MS = 20_000
dsh-ide-plugin/catalog/client.js:16:let launchBusy = false
dsh-ide-plugin/catalog/client.js:17:let launchRevision = 0
dsh-ide-plugin/catalog/client.js:19:const launchListeners = new Set()
dsh-ide-plugin/catalog/client.js:20:const pendingControllers = new Set()
dsh-ide-plugin/catalog/client.js:21:const launchStore = {
dsh-ide-plugin/catalog/client.js:34:const DICT = {
dsh-ide-plugin/catalog/client.js:346:const COMPOSER_SELECTOR = '[data-composer-input][contenteditable="true"]'
dsh-ide-plugin/catalog/client.js:429:const STARTUP_TARGETS = ['ide', 'desktop', 'last']
dsh-ide-plugin/catalog/client.js:432:const STARTUP_LABEL_KEYS = {
dsh-ide-plugin/catalog/client.js:437:const STARTUP_HINT_KEYS = {
dsh-ide-plugin/catalog/client.js:917:let workspacePath = null
dsh-ide-plugin/catalog/client.js:973:const IDE_DND_MIME = {
```

跨实例共享的可变模块状态只剩 10 个：

| file:line | 变量 | apply→dispose→apply 后是否复位 | 多实例共享 |
|---|---|---|---|
| `launch/lifecycle.mjs:21` | `idePid` | 是：`trackIde(null)`（controller teardown：`:129`）/`killIdeTree`（`:58,64,109`） | 是（模块级） |
| `launch/lifecycle.mjs:22` | `hooksInstalled` | 条件复位：`removeProcessHooks():173`；A disposer 仅在 `activeExitHandler===null` 时调用（`:157`），串扰下 A 不会清 B、D disposer 会清 C | 是 |
| `launch/lifecycle.mjs:23` | `activeExitHandler` | 条件复位：`:122,156` 仅在“自己的 handler 仍为 active”时清空；B install 覆盖 A 后 A 的 disposer 无法清 B | 是 |
| `launch/lifecycle.mjs:24` | `lastExitHandler` | 是：`removeProcessHooks():174`；但重置作用范围为模块全部实例 | 是 |
| `launch/lifecycle.mjs:26` | `installedListeners` | 是：`removeProcessHooks():166` splice 全部；无实例所有权 | 是 |
| `catalog/client.js:16` | `launchBusy` | 否（`installBridge()` disposer `:1496-1509` 无复位；正常 fetch `finally:254` 复位） | 是 |
| `catalog/client.js:17` | `launchRevision` | 否（同上；正常 fetch `finally:255` 自增） | 是 |
| `catalog/client.js:19` | `launchListeners` | 否（`launchStore.subscribe` `:24-25` 的退订由调用方持有，installBridge disposer 不清） | 是 |
| `catalog/client.js:20` | `pendingControllers` | 否（仅在调用方 effect `catalog/client.js:1529-1532` abort+clear；installBridge disposer 不明） | 是 |
| `catalog/client.js:917` | `workspacePath` | 否（故意保留 G16 身份，见 `:1505-1507`；仅 `setWorkspace` `:936-944/:1468-1476` 改写） | 是 |

其余 45 条均为不可变常量/配置（顶层 `const` 的字面量、Set/Map/对象引用不再赋值），不随 apply/dispose 变化，也不构成串扰。

## 3. timer / listener / process hook（18 条原始命中 + 判定）

裸注册候选（13 条）：

| file:line | 注册 | clear/remove/effect disposer | unref | 结论 |
|---|---|---|---|---|
| `agent/inbox.mjs:92` | `setTimeout` presenceIdle | `clearTimeout` `:91,219,322` + `dispose()` `:322` | 否（短时 50ms） | 覆盖 |
| `agent/inbox.mjs:131` | `setTimeout` ask timeout | `clearTimeout` `:144,153,163,170,196`（完成/取消/超时/no-taker/abort 路径） | 否（有界请求） | 覆盖 |
| `agent/inbox.mjs:157` | `signal.addEventListener('abort', {once:true})` | `removeEventListener` `:135,162,169,197` | 不适用 | 覆盖 |
| `agent/inbox.mjs:192` | `setTimeout` no-taker | `clearTimeout` `:106,134,145,165,172,196,307,332`（take/complete/ask timeout/abort/dispose） | 否（短时） | 覆盖 |
| `agent/inbox.mjs:228` | `setTimeout` poller timeout | `clearTimeout` `:103,326`（wakePoller / dispose 清理 pollers） | 否（25s 长轮询，显式 dispose） | 覆盖 |
| `catalog/client.js:206` | `setTimeout` launch timeout | `clearTimeout` `:252`；AbortController 在 `:1530-1532` 被 effect abort | 否（20s 有界） | 覆盖 |
| `catalog/client.js:1219-1220` | `document.addEventListener` dragover/drop | `removeEventListener` `:1222-1223`（installIdeMimeDropAdapter disposer） | 不适用 | 覆盖 |
| `catalog/client.js:1339` | `setInterval` queuedAttach | `clearInterval` `:1341,1347,1354,1499` | **否** | 覆盖但未 unref，250ms 轮询最长 120s；unload 清掉，非裸注册 |
| `catalog/client.js:1546` | `window.addEventListener('dsh-ide:workspace')` | `removeEventListener` `:1548`（effect disposer） | 不适用 | 覆盖 |
| `launch/controller.mjs:72` | `setInterval` IDE exit watch | `clearInterval` `:95` + teardown `:127` | **是** `:89` | 覆盖 |
| `launch/lifecycle.mjs:91` | `setTimeout` SIGKILL fallback | 2s 一次性，无 clear，但 `.unref()` `:102` | **是** | 覆盖（unref 一次性） |
| `launch/lifecycle.mjs:142` | `process.once(signal)` exit hooks | `process.removeListener` `:168`（`removeProcessHooks`） | 不适用 | **实例语义未覆盖**：见双实例 FAIL；单实例 unload 覆盖 |

| `peer/install-editor-peer-contract.mjs:122` | `peer.signal.addEventListener('abort', {once:true})` | `peer.signal` 一次性、`:112-126` 的 `dispose()` 撤销 admit；peer 对象随 dispose 结束 | 不适用（一次性） | 覆盖 |

非注册命中（5 条，不计裸候选）：`agent/inbox.mjs:52` 类型注释、`catalog/client.js:697` 通用 `sleep(ms)` 工具、`launch/launch.mjs:86` `waitForCodeLockPid` 的有界间隔，以及 `catalog/client.js:1237`（`setInterval` 类型注释）、`agent/inbox.mjs:41`（`NodeJS.Timeout` 类型注释）。严格按任务书的 18 命中已全部列出，其中 13 注册点、5 非注册/注释。

## 4. effect / inject（26 条）

```
dsh-ide-plugin/index.js:57:ctx.effect(() => () => {
dsh-ide-plugin/index.js:68:ctx.effect(() => inbox.subscribeNotify((event) => {
dsh-ide-plugin/index.js:73:ctx.effect(() => {
dsh-ide-plugin/agent/attach.mjs:34:ctx.inject(['tools'], (injected) => {
dsh-ide-plugin/agent/attach.mjs:47:injected.effect(() => {
dsh-ide-plugin/agent/attach.mjs:115:ctx.effect(
dsh-ide-plugin/agent/auto-context.mjs:115:ctx.inject(['systemPrompt'], (injected) => {
dsh-ide-plugin/agent/auto-context.mjs:123:injected.effect(() => systemPrompt.context({
dsh-ide-plugin/agent/auto-context.mjs:133:ctx.inject(['tools'], (injected) => {
dsh-ide-plugin/agent/auto-context.mjs:135:const ownHook = (event, listener) => injected.effect(
dsh-ide-plugin/agent/tools.js:12:* `ctx.inject(['tools'], …)` — never read the inject accessor after an async gap.
dsh-ide-plugin/catalog/client.js:1523:pluginCtx.effect(() => installBridge(pluginCtx), 'dsh-ide: bridge')
dsh-ide-plugin/catalog/client.js:1524:pluginCtx.effect(() => registerDictionaries(pluginCtx.locale), 'dsh-ide: locale')
dsh-ide-plugin/catalog/client.js:1529:pluginCtx.effect(() => () => {
dsh-ide-plugin/catalog/client.js:1535:pluginCtx.effect(() => {
dsh-ide-plugin/catalog/client.js:1568:pluginCtx.effect(() => pluginCtx.slots.inject('contextMenu.icon', () => pluginCtx.slots.register({
dsh-ide-plugin/catalog/client.js:1573:pluginCtx.effect(() => pluginCtx.slots.inject('conversation.hero.options', () => pluginCtx.slots.register({
dsh-ide-plugin/catalog/client.js:1578:pluginCtx.effect(() => pluginCtx.slots.inject('settings.section', () => pluginCtx.slots.register({
dsh-ide-plugin/catalog/client.js:1581:pluginCtx.effect(() => pluginCtx.slots.inject('settings.section.icon', () => pluginCtx.slots.register({
dsh-ide-plugin/catalog/client.js:1588:pluginCtx.effect(() => pluginCtx.contextMenus.register({
dsh-ide-plugin/catalog/client.js:1613:pluginCtx.effect(() => pluginCtx.contextMenus.register({
dsh-ide-plugin/peer/attach.mjs:109:ctx.effect(() => launch.installHostExitHooks(() => shutdown('host-exit')), 'dsh-ide: peer host exit')
dsh-ide-plugin/peer/attach.mjs:114:ctx.effect(() => () => shutdown('plugin-unload'), 'dsh-ide: peer teardown')
dsh-ide-plugin/peer/attach.mjs:116:ctx.inject(['webServer', 'connection', 'connection.authentication'], (inner) => {
dsh-ide-plugin/peer/attach.mjs:161:inner.effect(() => {
dsh-ide-plugin/peer/editor-access.mjs:11:ctx.inject(['remoteAccess', 'typert', 'sessions', 'workspaceRegistry'], (scope) => {
```

其中 `agent/tools.js:12` 为注释，其余 25 条注册点均在 ctx/inner/injected 作用域内；未发现裸 `ctx.on`+外层无 disposer 的组合。关键风险点：`peer/attach.mjs:109` 的 effect 把模块级 hook 当作实例资源，触发双实例 FAIL。

## 5. `catalog/client.js#installBridge` disposer 逐变量静态核对（1440–1520）

读取范围：`client.js:1440-1520` disposer 实际为 `:1496-1509`；上游变量定义 `:16-20`、`:917`，业务复位 `:197-257`、`:1529-1532`。

| 变量 | 定义 | installBridge disposer 是否复位 | 证据与影响 |
|---|---|---|---|
| `launchBusy` | `:16` | **未复位** | disposer `:1496-1509` 无赋值；请求 `finally:254` 才复位；unload 中断 fetch 后模块仍 `true`，下次 apply 首个 launch 被 `launchWithBody:198` 误判 busy |
| `launchRevision` | `:17` | **未复位** | disposer 无赋值；仅 `finally:255` 自增；busy 状态可跨实例漂移，但 revision 本身只驱动 UI 刷新 |
| `launchListeners` | `:19` | **未复位** | `launchStore.subscribe():24-25` 返回退订，但 installBridge disposer 不调用；订阅者若由 bridge 生命周期持有会泄漏 |
| `pendingControllers` | `:20` | **未复位（installBridge disposer）** | 实际由另一 effect `catalog/client.js:1529-1532` abort+clear；若只调用 installBridge disposer（如手工调用而非 Cordis 全量 dispose）则残留 |
| `workspacePath` | `:917` | **未复位（有意）** | disposer 明确保留 G16 workspace 身份（`:1505-1507`）；`setWorkspace` `:1468-1476` 可显式清空；双实例共享同一窗口身份，属设计取舍而非泄漏 |

## 6. 关键 5 条（回执只引用此节）

1. `docs/workbench/w3/_probe/w3-double-instance.test.mjs` exit 1：`DOUBLE-INSTANCE: FAIL`；A/B、C/D 两种顺序均证实串扰。
2. `dsh-ide-plugin/launch/lifecycle.mjs:21-26`：5 个模块级可变状态跨实例共享；`:119` 第二次 install 覆盖 `activeExitHandler`，`:157+165-174` 任一 disposer 都经 `removeProcessHooks()` 清除全部监听。
3. `dsh-ide-plugin/catalog/client.js:1496-1509`：`installBridge` disposer 未复位 `launchBusy/launchRevision/launchListeners/pendingControllers/workspacePath`；`pendingControllers` 仅由 `:1529-1532` 的兄弟 effect 清理，`workspacePath` 有意保留（`:1505-1507`）。
4. 静态命中数：模块级声明 55，timer/listener 18（裸注册候选 13、未包裹 0），effect/inject 26；唯一未 unref 的长生命周期 interval 为 `client.js:1339`，但 dispose 覆盖。
5. 三探针 exit：plugin 0、client 0、regressions 0；它们只覆盖单实例/顺序 apply-dispose-apply，不能替代双实例结论。

## 7. 验收命令原文

```
node docs/workbench/w3/_probe/w3-double-instance.test.mjs
node dsh-ide-plugin/scripts/probe-plugin-lifecycle.test.mjs
node dsh-ide-plugin/scripts/probe-client-lifecycle.test.mjs
node dsh-ide-plugin/scripts/probe-lifecycle-regressions.test.mjs
```
