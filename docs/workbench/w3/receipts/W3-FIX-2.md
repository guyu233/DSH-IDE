# W3-FIX-2 回执

## 任务与现状差异（必须先说明）

任务书要求的 3 项精确改动中，**第 2 项（probe-client-lifecycle 断言）与 `resetBridgeState()` 主体已由 W3-FIX-1 完成**，本批未重复添加：

- `catalog/client.js:21-27` 已有 `resetBridgeState()`（函数体复位 `launchBusy/launchRevision/launchListeners/pendingControllers`），`:1504` 的 disposer 已调用；**未重复添加**。
- `probe-client-lifecycle.test.mjs:203-215` 已有 remount 断言：unload 后第二次 `plugin.apply(ctx)` 并再次启动 launch，断言 `controllers.length === 2`、`controllers[1].signal.aborted === false`、timeout 重新 arm。该断言覆盖「第二次 apply 不继承 busy 标志」的可观察契约（若 `launchBusy` 未复位，第二次 launch 会走 busy 分支而不创建新 controller），**未重复添加**。
- 本批仅补齐任务书要求但 FIX-1 尚缺的 2 处文字/注释：
  1. `resetBridgeState()` 上方补充任务书指定的块注释（client.js:21-26）。
  2. `let workspacePath = null` 注释补全为任务书原文两行（client.js:923-924 区域）。
  3. `LAYERS.md` "Unload contract" 段末句子替换为任务书指定的精确措辞（LAYERS.md:11）。

未改 UI/渲染/slot；未动 `workspacePath` 语义；未改 `launchStore` subscribe/publish；未改其它文件。

## 实际改动文件列表

- `dsh-ide-plugin/catalog/client.js`（仅补注释，共 +7/-1 行）
- `dsh-ide-plugin/LAYERS.md`（替换一句为任务书原句，+1/-1）

未改 `dsh-ide-plugin/scripts/probe-client-lifecycle.test.mjs`（FIX-1 已覆盖断言）。

## git diff --stat（实际改动文件，累计基线 diff）

```
 dsh-ide-plugin/LAYERS.md         |   14 +-
 dsh-ide-plugin/catalog/client.js | 1926 +++++++++++++++++++++++++++++++-------
 2 files changed, 1573 insertions(+), 367 deletions(-)
```

## 验收命令与结果

| # | 命令 | exit | 最后一行 |
|---|---|---|---|
| 1 | `node dsh-ide-plugin/scripts/probe-client-lifecycle.test.mjs` | 0 | `OK client lifecycle: apply wired 3 menus + slot + bridge, unload leaves eager workspace face only` |
| 2 | `node dsh-ide-plugin/scripts/probe-client-runtime.test.mjs` | 0 | `OK client bundle factory/application (baseline requires only)` |
| 3 | `pnpm run dsh:probe-plugin` | 0 | `83 offline probes passed` |
| 4 | `pnpm run dsh:quality` | 0 | `DSH quality gate passed` |

## 结论

W3-FIX-2 通过。3 条精确改动中，2 条（resetBridgeState 主体+disposer 调用、remount 断言）已由 W3-FIX-1 完成，本批只补齐 3 处文字/注释以满足任务书原文；4 条验收命令全部 exit 0，quality 绿，探针基线保持 83 条。
