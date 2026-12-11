# W4-REV 回执 — 可逆性审计

- 任务 ID：W4-REV
- 审计范围：只读 `index.js`、`agent/{attach,inbox,auto-context}`、`peer/{attach,session,endpoint,editor-session,when-port,bridge,open-routes}`、`launch/{controller,lifecycle}`、`catalog/client.js`；对照 `dsh-ide-plugin/LAYERS.md` Unload contract 与 `docs/workbench/w3/W3-FINAL-JUDGMENT.md` §5 基线。
- 写入范围：仅 `docs/workbench/w4/receipts/W4-REV.md` 与 `docs/workbench/w4/_probe/w4-rev-*.mjs`。未改插件/DSH/src；未执行 git 写操作。
- 隔离：所有 Node 探针均设置独立 `DSH_HOME=$env:TEMP\w4-rev-home-<guid>`；`w4-rev-lifecycle.mjs` 另建独立 `LOCALAPPDATA/USERPROFILE/HOME/DSH_DESKTOP_*` fixture 并在结束时删除。Node `v24.22.3`，PowerShell `7.7.1`。

## 产出物 / 探针路径

- `docs/workbench/w4/_probe/w4-rev-inbox.mjs` — C1/C2/C3/C4/C5：inbox 状态、循环、presence/notify disposer、双实例、快速 dispose。
- `docs/workbench/w4/_probe/w4-rev-exit.mjs` — C1：子进程自然退出观测（25 s 看门狗）。
- `docs/workbench/w4/_probe/w4-rev-presence-inner.mjs` — C3：真实 `attachAgent` / `installIdeAutoContext` 订阅 disposer 行为法。
- `docs/workbench/w4/_probe/w4-rev-lifecycle.mjs` — C6：合成 Host 上 `apply→dispose→apply→dispose` 全量生命周期。
- `docs/workbench/w4/_probe/w4-rev-inventory.mjs` — C6：资源 API 与模块级状态全量 grep（14 文件，含嵌套层级误报，供逐项人工判定）。
- `docs/workbench/w4/_probe/w4-rev-module-scope.mjs` — C6：仅模块顶层brace-depth 状态/资源清单（去除函数内局部变量噪声）。

## 验收命令原文 + 输出（实测）

### 命令 1 — inbox 资源/隔离/竞态

```powershell
$h=Join-Path $env:TEMP ('w4-rev-home-'+[guid]::NewGuid().ToString('N')); New-Item -ItemType Directory -Path $h -Force | Out-Null; $env:DSH_HOME=$h; node 'D:\DSH-IDE\docs\workbench\w4\_probe\w4-rev-inbox.mjs'; "EXIT=$LASTEXITCODE"
```

输出（exit 0）：

```text
C1.DATA beforeDispose={"pending":1,"waiters":1,"pollers":0,"disposed":false,"live":false} afterDispose={"pending":0,"waiters":0,"pollers":0,"disposed":true,"live":false} ask=rejected:dsh-ide inbox disposed TimeoutHandles=0
C1 PASS
C2.DATA [{"cycle":1,"presenceCalls":1,"snapshot":{"pending":0,"waiters":0,"pollers":0,"disposed":true,"live":false}},{"cycle":2,"presenceCalls":1,"snapshot":{"pending":0,"waiters":0,"pollers":0,"disposed":true,"live":false}}] timers=0
C2 PASS
C3.DATA presenceCalls=1 notifyCalls=1 (no internal listener-count API)
C3 PASS
C4.DATA b.take=null; a.take=1 job; args=marker:A-only; complete=A-done
C4 PASS
C5.DATA doubleDispose=no-throw; unhandledRejections=0
C5 PASS
INBOX_PROBES_DONE
EXIT=0
```

### 命令 2 — 无主 timer 子进程自然退出

```powershell
node 'D:\DSH-IDE\docs\workbench\w4\_probe\w4-rev-exit.mjs'; "EXIT_EXIT=$LASTEXITCODE"
```

输出（exit 0）：

```text
C1.SUBPROCESS code=0 elapsedMs=53 stdout="ASK_DISPOSED" stderr=""
C1 PASS natural process exit with no orphan timer
EXIT_EXIT=0
```

### 命令 3 — presence / notify disposer 行为法

```powershell
$h=Join-Path $env:TEMP ('w4-rev-home-'+[guid]::NewGuid().ToString('N')); New-Item -ItemType Directory -Path $h -Force | Out-Null; $env:DSH_HOME=$h; node 'D:\DSH-IDE\docs\workbench\w4\_probe\w4-rev-presence-inner.mjs'; "EXIT=$LASTEXITCODE"
```

输出（exit 0）：

```text
C3A.DATA presenceSubscribers=1 disposerCalls=1
C3A PASS
C3B.DATA subscribers=presence,notify calls=1,1
C3B PASS
PRESENCE_PROBES_DONE
EXIT=0
```

### 命令 4 — 全插件 load→dispose→load→dispose

```powershell
$h=Join-Path $env:TEMP ('w4-rev-home-'+[guid]::NewGuid().ToString('N')); New-Item -ItemType Directory -Path $h -Force | Out-Null; $env:DSH_HOME=$h; node 'D:\DSH-IDE\docs\workbench\w4\_probe\w4-rev-lifecycle.mjs'; "EXIT=$LASTEXITCODE"
```

输出（exit 0，节选关键数字）：

```text
C6.DATA [{"round":1,"routes":10,"policies":1,"contexts":1,"auth":1,"signals":{"exit":1,"SIGINT":1,"SIGTERM":1},"tools":0,"endpoint":true,"credential":true,"after":{"routes":0,"policies":0,"contexts":0,"authWithdrawals":1,"signals":{"exit":0,"SIGINT":0,"SIGTERM":0},"tools":0,"timers":0,"endpoint":false,"credential":false}},{"round":2,"routes":10,"policies":1,"contexts":1,"auth":2,"signals":{"exit":1,"SIGINT":1,"SIGTERM":1},"tools":0,"endpoint":true,"credential":true,"after":{"routes":0,"policies":0,"contexts":0,"authWithdrawals":2,"signals":{"exit":0,"SIGINT":0,"SIGTERM":0},"tools":0,"timers":0,"endpoint":false,"credential":false}}]
C6 PASS apply/dispose/apply/dispose: no route/policy/context/tool/timer/signal/discovery residue
FIXTURE_REMOVED C:\Users\xiaow\AppData\Local\Temp\w4-rev-life-2oy1Df
EXIT=0
```

### 命令 5 — 资源 API / 模块级状态 grep

```powershell
node 'D:\DSH-IDE\docs\workbench\w4\_probe\w4-rev-module-scope.mjs'
node 'D:\DSH-IDE\docs\workbench\w4\_probe\w4-rev-inventory.mjs'
```

输出（exit 0，关键行）：

```text
STATE agent/auto-context.mjs:12 MUTATING_TOOLS :: const MUTATING_TOOLS = new Set(['write', 'edit', 'apply_patch'])
STATE peer/editor-session.mjs:15 OWNER_PRINCIPAL :: const OWNER_PRINCIPAL = Object.freeze({ kind: 'owner' })
MODULE_SCOPE_INVENTORY_DONE
...
INVENTORY_DONE files=14 resources=28 states=80
```

补充人工只读核对（`Get-ChildItem ... -Include *.js,*.mjs,*.cjs | Select-String` 排除 `scripts/`）得到 20 条非测试资源行：

```text
agent\inbox.mjs:92,131,192,228 setTimeout；:157 addEventListener
catalog\client.js:246,928 setTimeout；:1600,1601,1947 addEventListener；:1720 setInterval
launch\controller.mjs:63 setInterval
launch\launch.mjs:86 setTimeout
launch\lifecycle.mjs:97 setTimeout；:148 process.once
peer\editor-session.mjs:45 createPeer；:67 addEventListener
```

`peer/session.mjs` 与 `peer/endpoint.mjs`：grep 0 条 `setInterval|setTimeout|createServer|listen|addEventListener|fs.watch|createPeer|process.once`；`session.mjs` 只有 `webServer.register(...)` 返回的 disposables（`:60` 数组、`:166` push、`:380-388` splice+dispose），`endpoint.mjs` 仅 fs 同步读写与 `clearEndpoint/clearCredential`（`:60-98`）。

## 结论（逐项）

1. **无主 timer：通过（实测）**。`ask({ noTakerGraceMs:30000, askTimeoutMs:30000 })` 不接 poller 后 `pending=1,waiters=1`；`dispose()` 后 `pending=0,waiters=0,pollers=0,disposed=true`，ask 被拒为 `dsh-ide inbox disposed`；子进程 `code=0 elapsedMs=53`（25 s 看门狗未触发），自然退出。`process._getActiveHandles()` 在该 Node 版本不暴露所有内部 `Timeout`，故不用其计数作唯一证据，改以状态归零 + 子进程退出联合判定。`auto-context.mjs` 中 `setTimeout` 实测 0 条。

2. **load→dispose→load→dispose：通过（实测）**。两轮 `apply` 各注册 `routes=10,policies=1,contexts=1,auth=1,signals=3×1,tools=0,endpoint=true,credential=true`；各轮 dispose 后 `routes=0,policies=0,contexts=0,tools=0,timers=0,signals=3×0,endpoint=false,credential=false`；累计 `authWithdrawals=2`。`inbox.snapshot()` 在 C1/C2 均归零且 `disposed=true`；内部监听器集合无 getter，以 dispose 后 `notify()` 不再触发 + C3 行为法替代。

3. **presence 订阅泄漏：未发现泄漏（实测）**。`attach.mjs:97-108` 的 `stopPresence?.()` 行为法：1 个 presence subscriber，`disposerCalls=1`，dispose 后再触发 listener 不再进入业务闭包；`auto-context.mjs:93,109,211-219` 的 disposers 数组：presence+notify 共 2 个 subscriber，calls=`1,1`。`inbox.dispose()` 还清空 `presenceListeners/notifyListeners`（源码 `:336-337`）。

4. **双实例串扰：通过（实测）**。A.ask 后 B.take(50)=`null`，A.take(50)=1 job（`capability=check-isolation`，`args={"marker":"A-only"}`），A.complete 后 ask=`A-done`；dispose 双实例无残留。

5. **快速连续 dispose / in-flight ask：通过（实测）**。double dispose 无同步抛错；in-flight ask 以 `rejected:dsh-ide inbox disposed` 结束；`unhandledRejections=0`。

6. **模块级可变状态：合规（已测部分）**。`catalog/client.js:18-39` 的 `lastEditorAiRoutes/launchBusy/launchRevision/launchListeners/pendingControllers` 均在 `resetBridgeState()` 复位，且 `installBridge()` disposer `:1877-1882` 调用它；`launch/lifecycle.mjs:39-44` 的 `idePid/hooksInstalled/activeExitHandler/lastExitHandler/installedListeners` 属 `createLifecycle()` 闭包内 per-controller 状态，非模块级跨实例；`peer/session.mjs` 与 `peer/endpoint.mjs` 未发现模块级 `let/const` 对象；`peer/editor-session.mjs:15 OWNER_PRINCIPAL` 与 `agent/auto-context.mjs:12 MUTATING_TOOLS` 是冻结/不可变常量。`LAYERS.md:11` 允许的跨-dispose 保留仅 G16 `workspacePath`；本轮未登记其违规。

   **资源逐个判定（20 行非测试命中）**：inbox 5 个 timer/abort 点均由 `ask/take` 回调与 `dispose()`（`:318-337`）清理；`catalog/client.js:246` abort timeout 在 launch 请求 finally 清理、`:928` 是 bounded sleep、`:1600/1601` 有 `:1603/1604` remove、`:1720` interval 在 `:1880-1882` clear、`:1947` 有 `:1949` remove；`launch/controller.mjs:63` interval 由 `stopIdeExitWatch()`（`:84-88`）在 `teardown()`（`:118`）清理且 `unref()`；`launch/launch.mjs:86` 是 bounded poll；`launch/lifecycle.mjs:97` 是 kill 后 reaping timeout、`:148` process hook 由 disposer 移除（C6 signals 归零）；`peer/editor-session.mjs:45` peer 与 `:67` abort listener 均属 `mountEditorSession` 闭包，`dispose()`（`:57-66`）withdraw auth + peer.dispose。未发现 `createServer`/`.listen(`/`fs.watch` 命中。`peer/session.mjs` 的 10 个 webServer.register disposables 在 C6 中从 10 归 0。

## 建议变更（含拟登记问题全字段）

本轮 **0 条拟登记缺陷**。未改插件代码。

## 需裁决问题

1. **观测方法裁决**：`process._getActiveHandles()` 在 Node v24.22.3 的 `ask` 期间只返回 `["Socket"]`（Timeout=0），无法直接计数 `presenceIdleTimer / poller.timer / waiter.timer / noTakerTimer`。本回执采用「snapshot 状态归零 + 25 s 子进程自然退出」联合断言替代，请裁决是否接受为 W4-REV 验收证据。
2. **脚本自身清理裁决**：`w4-rev-lifecycle.mjs` 的 fixture 已在脚本 finally 删除；`w4-rev-home-*` 隔离目录保留在 `%TEMP%` 供复核，未执行批量删除（禁止项含 `rm`）。是否要求在任务外统一清理？
3. **C6 注入 scope 模型裁决**：真实 Cordis `ctx.inject()` 的 disposer 归属由运行时管理；探针按 `effect` + `inject` 作用域手动 reverse-dispose 才能覆盖 inject-scope 资源。C6 结果据此判定，请裁决是否需补充真机 Host 的 `ctx.inject` 生命周期实测。
