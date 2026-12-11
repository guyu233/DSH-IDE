# 任务书 W3-FIX-1 · 生命周期实例隔离（写操作 · 第 1 批）

**前置裁决**：`docs/workbench/w3/ADJUDICATION-1.md` A7/A8/A9（已放行）。
**归属表**：③ RC-W3-04；② DEV-W3-03；① V3-10/V3-11；④ W3-P2/W3-P3。

## 任务

把 `launch/lifecycle.mjs` 的模块级可变状态改为工厂实例，`catalog/client.js` 的四项模块级状态增加卸载复位；双实例探针入库。

## 精确改动

### 1. `dsh-ide-plugin/launch/lifecycle.mjs`
- 保留 `export function isProcessAlive(pid)` 为**模块级纯函数**（无状态，CLI 依赖）。
- 新增 `export function createLifecycle()`，闭包内持有：`idePid / hooksInstalled / activeExitHandler / lastExitHandler / installedListeners`。
- 返回 `{ getIdePid, trackIde, killIdeTree, installHostExitHooks }`（`isProcessAlive` 不重复导出）。
- 逻辑逐字搬迁，不改变行为；`killIdeTree(pid = api.getIdePid(), reason)` 默认值改为闭包读。
- 删除模块级 `let idePid / hooksInstalled / activeExitHandler / lastExitHandler / installedListeners`。

### 2. `dsh-ide-plugin/launch/controller.mjs`
- `import { createLifecycle } from './lifecycle.mjs'`；`const lifecycle = createLifecycle()` 在 `createLaunchController` 内。
- 所有 `getIdePid/trackIde/killIdeTree/installHostExitHooks` 调用改 `lifecycle.*`。
- `launch({...})` 调用增加 `lifecycle`。
- 返回对象增加 `lifecycle`（供探针/诊断）。

### 3. `dsh-ide-plugin/launch/launch.mjs`
- `import { isProcessAlive } from './lifecycle.mjs'`（只留纯函数）。
- `launch({ ..., lifecycle })`；`trackIde(...)` → `lifecycle.trackIde(...)`。
- 若 `lifecycle` 缺失 → `throw new Error('launch requires a lifecycle instance')`（fail closed，不静默新建）。

### 4. `dsh-ide-plugin/scripts/dsh-ide-open.mjs`
- `import { createLifecycle, isProcessAlive } from '../launch/lifecycle.mjs'`；`const lifecycle = createLifecycle()`；`launch({..., lifecycle})`。

### 5. `dsh-ide-plugin/scripts/probe-host-exit-hooks.test.mjs`
- `import { createLifecycle } from '../launch/lifecycle.mjs'`；`const lifecycle = createLifecycle()`；用例改为 `lifecycle.installHostExitHooks`。

### 6. 新增 `dsh-ide-plugin/scripts/probe-lifecycle-double-instance.test.mjs`
- 用两个 `createLifecycle()` 实例，断言：
  1. A 安装后 B 安装 → 两套 handler 都在（`process.listenerCount` 各 +2）；
  2. A 的 disposer 只移除 A 的监听（B 的仍在，且计数回到 B 单独安装态）；
  3. A 的 `trackIde(111)` 不影响 B 的 `getIdePid()`（B 为 null）；
  4. 全部释放后每个信号计数回到基线。
- 成功输出 `OK lifecycle double-instance: isolated`，exit 0。

### 7. `dsh-ide-plugin/catalog/client.js`
- 新增模块级 `function resetBridgeState()`，复位：`launchBusy = false`、`launchRevision = 0`、`launchListeners.clear()`、`pendingControllers.clear()`。
- 在 `installBridge()` 的 disposer（当前 `return () => { disposeIdeMimeDrop(); ... }` 处）**先**调用 `resetBridgeState()`。
- `workspacePath` **不复位**，并在其声明处加注释：`// G16 window identity: the only module state allowed to survive dispose (see LAYERS.md)`。
- 不改其它逻辑。

### 8. `dsh-ide-plugin/scripts/probe-client-lifecycle.test.mjs`
- 在 unload 断言后追加：`launchBusy=false`、`launchListeners.size=0`、`pendingControllers.size=0`（若无法直接读模块内部，则通过再 `apply` 一次并断言「第二次 apply 不残留第一个 controller」的等价行为断言）。
- 保持原有用例不改。

### 9. `dsh-ide-plugin/LAYERS.md`
- 「Unload contract」末尾加一句：`唯一允许跨 dispose 保留的模块状态是 G16 workspacePath（窗口身份早绑定）；其余模块级状态必须由 installBridge() 的 disposer 复位。`

## 可执行验收命令及期望输出

```
node dsh-ide-plugin/scripts/probe-host-exit-hooks.test.mjs        → OK host exit hooks install and release cleanly (exit 0)
node dsh-ide-plugin/scripts/probe-lifecycle-double-instance.test.mjs → OK lifecycle double-instance: isolated (exit 0)
node dsh-ide-plugin/scripts/probe-plugin-lifecycle.test.mjs       → OK plugin lifecycle: ... (exit 0)
node dsh-ide-plugin/scripts/probe-client-lifecycle.test.mjs       → OK client lifecycle: ... (exit 0)
node dsh-ide-plugin/scripts/probe-lifecycle-regressions.test.mjs  → OK lifecycle regressions: ... (exit 0)
pnpm run dsh:probe-plugin                                          → 83 offline probes passed (exit 0)
pnpm run dsh:quality                                               → DSH quality gate passed (exit 0)
```

（探针数从 82 → 83，因为新增双实例探针。）

## 回执格式

见 `05-tasks-receipts.md`。必须附：
- `git diff --stat` 一行汇总
- 上述 7 条命令的 exit + 最后一行
- 结论（通过/失败/阻塞）

## 禁止项

- 禁止改 `catalog/client.js` 的 UI/渲染逻辑
- 禁止把 `isProcessAlive` 移入闭包（CLI 需要模块级）
- 禁止给 `launch()` 默认新建 lifecycle（必须显式传）
- 禁止顺手改其它文件
