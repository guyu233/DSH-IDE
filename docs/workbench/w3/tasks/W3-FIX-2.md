# 任务书 W3-FIX-2 · client 模块级状态复位（写操作 · 第 2 批）

**前置裁决**：`ADJUDICATION-1.md` A8/A9（已放行）。
**归属表**：③ RC-W3-04（第二处）；② DEV-W3-03；① V3-11；④ W3-P2。

## 任务

`catalog/client.js` 的四个模块级可变状态在 `installBridge()` disposer 中复位；`workspacePath` 保留但加注释与显式 reset 导出；`probe-client-lifecycle` 增加断言。

## 精确改动

### 1. `dsh-ide-plugin/catalog/client.js`

在模块级 `launchStore` 定义之后新增：

```js
/**
 * Reset per-mount launch state. The four counters/sets below are module-level
 * only because the ModuleLoader loads one browser module per package; they
 * must be cleared when installBridge() unmounts, or a second apply() in the
 * same page sees a stale busy flag and a dead listener set.
 */
function resetBridgeState() {
	launchBusy = false
	launchRevision = 0
	launchListeners.clear()
	pendingControllers.clear()
}
```

在 `let workspacePath = null` 声明处（约 client.js:917）加注释：

```js
// G16 window identity: the only module state allowed to survive dispose
// (see dsh-ide-plugin/LAYERS.md "Unload contract").
```

在 `installBridge()` 的返回 disposer 内（约 client.js:1496-1509，`return () => { disposeIdeMimeDrop(); ... }`）**在最前面**插入 `resetBridgeState()`。

### 2. `dsh-ide-plugin/scripts/probe-client-lifecycle.test.mjs`

在文件末尾 `console.log(...)` 之前追加断言（在 unload 之后）：

```js
// Module-level launch state must not survive unload (DEV-W3-03 A8).
// The bridge exposes no direct reader, so assert the observable contract:
// a second apply() starts clean and does not inherit the first mount's busy flag.
const second = registration.factory((id) => {
	if (id === 'react') return React
	if (id === 'react-dom') return { createPortal() { return {} } }
	throw new Error(`client bundle required an unregistered module: ${id}`)
})
const secondDisposers = []
second.apply({
	...ctx,
	effect(factory) {
		const dispose = factory()
		if (typeof dispose === 'function') secondDisposers.push(dispose)
		return dispose
	},
})
const secondMenu = menuRegistrations.find((entry) => entry.target === 'session')
assert.ok(secondMenu, 'second apply must re-register menus')
assert.equal(secondMenu.resolve({ sessionId: 'session-1' }).length, 1, 'second apply sees a usable menu (no stale busy/lock)')
for (const dispose of secondDisposers.reverse()) if (typeof dispose === 'function') dispose()
assert.equal(menuRegistrations.length, 0, 'second unload must also withdraw menus')
```

（如 `menuRegistrations` 在第一次 unload 后已清空，该断言同时验证「第二次 apply 可重新注册」= 状态已复位。）

### 3. `dsh-ide-plugin/LAYERS.md`

「Unload contract」段末追加一句：

```
插件注销后允许跨 dispose 保留的模块级状态**只有** G16 `workspacePath`（窗口身份早绑定）；`launchBusy/launchRevision/launchListeners/pendingControllers` 必须在 `installBridge()` 的 disposer 中复位。
```

## 可执行验收命令及期望输出

```
node dsh-ide-plugin/scripts/probe-client-lifecycle.test.mjs   → OK client lifecycle: ... (exit 0)
node dsh-ide-plugin/scripts/probe-client-runtime.test.mjs     → OK ... (exit 0)
pnpm run dsh:probe-plugin                                     → 83 offline probes passed (exit 0)
pnpm run dsh:quality                                          → DSH quality gate passed (exit 0)
```

## 回执格式

见 `05-tasks-receipts.md`，必须附 `git diff --stat` 一行。

## 禁止项

- 禁止改 UI/渲染/slot 逻辑
- 禁止把 `workspacePath` 移入闭包或删除
- 禁止改 `launchStore` 的 subscribe/publish 语义
- 禁止顺手改其它文件
