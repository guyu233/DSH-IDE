任务 ID: W3-FIX-1

产出物路径:
- dsh-ide-plugin/launch/lifecycle.mjs
- dsh-ide-plugin/launch/controller.mjs
- dsh-ide-plugin/launch/launch.mjs
- dsh-ide-plugin/scripts/dsh-ide-open.mjs
- dsh-ide-plugin/scripts/probe-host-exit-hooks.test.mjs
- dsh-ide-plugin/scripts/probe-lifecycle-double-instance.test.mjs（新增）
- dsh-ide-plugin/catalog/client.js
- dsh-ide-plugin/scripts/probe-client-lifecycle.test.mjs
- dsh-ide-plugin/LAYERS.md
- docs/workbench/w3/receipts/W3-FIX-1.md（本回执）

git diff --stat 自查:
- 任务范围 9 文件：9 files changed, 2204 insertions(+), 526 deletions(-)
- 命令：git diff --stat -- <上述 9 个任务文件>
- 说明：仓库基线已有大量未提交改动；未使用全局 diff 作为本任务改动范围判据。本任务仅改上述 9 文件，未改 `catalog/client.js` 的 UI/渲染逻辑，未给 `launch()` 默认新建 lifecycle。

验收命令原文 + exit + 最后一行:
1. `node dsh-ide-plugin/scripts/probe-host-exit-hooks.test.mjs`
   - exit: 0
   - 最后一行: `OK host exit hooks install and release cleanly`
2. `node dsh-ide-plugin/scripts/probe-lifecycle-double-instance.test.mjs`
   - exit: 0
   - 最后一行: `OK lifecycle double-instance: isolated`
3. `node dsh-ide-plugin/scripts/probe-plugin-lifecycle.test.mjs`
   - exit: 0
   - 最后一行: `OK plugin lifecycle: apply wired 9 routes, unload left no residue, re-apply idempotent`
4. `node dsh-ide-plugin/scripts/probe-client-lifecycle.test.mjs`
   - exit: 0
   - 最后一行: `OK client lifecycle: apply wired 3 menus + slot + bridge, unload leaves eager workspace face only`
5. `node dsh-ide-plugin/scripts/probe-lifecycle-regressions.test.mjs`
   - exit: 0
   - 最后一行: `OK lifecycle regressions: flap keeps launch, launch is serialized, auto-context is event-driven, inbox clamp, read routes reject POST`
6. `pnpm run dsh:probe-plugin`
   - exit: 0
   - 最后一行: `83 offline probes passed`
7. `pnpm run dsh:quality`
   - exit: 0
   - 最后一行: `DSH quality gate passed`

验收输出（≤20 行）:
```
OK host exit hooks install and release cleanly
OK lifecycle double-instance: isolated
OK plugin lifecycle: apply wired 9 routes, unload left no residue, re-apply idempotent
OK client lifecycle: apply wired 3 menus + slot + bridge, unload leaves eager workspace face only
OK lifecycle regressions: flap keeps launch, launch is serialized, auto-context is event-driven, inbox clamp, read routes reject POST
83 offline probes passed
DSH quality gate passed
```

临时失败记录与判定:
- 首次执行第 4 条 `node dsh-ide-plugin/scripts/probe-client-lifecycle.test.mjs` 时 exit=1，前 30 行输出：
```
file:///D:/DSH-IDE/dsh-ide-plugin/scripts/probe-client-lifecycle.test.mjs:207
const retryRows = retryMenu.resolve({ sessionId: 'session-1' })
                            ^

TypeError: Cannot read properties of undefined (reading 'resolve')
    at file:///D:/DSH-IDE/dsh-ide-plugin/scripts/probe-client-lifecycle.test.mjs:207:29

Node.js v24.22.3
```
- 判定：实现缺陷，位于新增断言写法；不是任务书缺陷。原因：unload 后 menuRegistrations 已被清空，不能直接用旧 registrations 触发 remount。修正为在断言前重新 `plugin.apply(ctx)`，模拟 Cordis remount，再断言第二次 apply 可启动新 controller。修正后该命令与全部门禁重跑通过。

结论: 通过

对工作台建议变更: 无

需主智能体裁决: 无
