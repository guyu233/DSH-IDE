任务 ID: W3-REV

产出物路径:
- 回执: `docs/workbench/w3/receipts/W3-REV.md`
- 双实例脚本: `docs/workbench/w3/_probe/w3-double-instance.test.mjs`
- 静态扫描表与日志: `docs/workbench/w3/receipts/_raw/W3-REV-static.md`

验收命令原文:
```
node docs/workbench/w3/_probe/w3-double-instance.test.mjs
node dsh-ide-plugin/scripts/probe-plugin-lifecycle.test.mjs
node dsh-ide-plugin/scripts/probe-client-lifecycle.test.mjs
node dsh-ide-plugin/scripts/probe-lifecycle-regressions.test.mjs
```

验收输出（关键行）:
```
DOUBLE-INSTANCE: FAIL A handler lost when B installed (lifecycle.mjs:119) | A's disposer removed B's shared listener | D's disposer removed C's listener (lifecycle.mjs:165-174)
ROOT-CAUSE: dsh-ide-plugin/launch/lifecycle.mjs:21-26, :119-126, :155-158, :165-174
double-instance exit=1; plugin exit=0; client exit=0; regressions exit=0
静态: 模块级声明55 / 裸注册候选13 / 未包裹0 / 双实例串扰1
catalog/client.js disposer(1496-1509): launchBusy=未复位, launchRevision=未复位, launchListeners=未复位, pendingControllers=未复位(兄弟effect:1529-1532清理), workspacePath=未复位(有意保留G16)
```

判据与结论:
| ID | 判据 | 结论 |
|---|---|---|
| V3-10 | 双实例脚本无串扰 exit 0 + 单实例探针 exit 0 | **失败**：双实例 exit 1；单实例绿灯不能替代双实例 |
| V3-11 | 三探针 exit 0 + installBridge disposer 逐变量复位表 | **失败**：三探针 exit 0，但 5 个模块级变量在 installBridge disposer 中均未复位（3 个无清理，1 个仅兄弟 effect 清理，1 个有意保留） |

结论: 失败（V3-10/V3-11 均未达成；证据有效，exit 1 不是执行失败）

对工作台建议变更:
- DEV-W3-03 **成立**：双实例失败是可执行命令级证据，根因是模块级状态非实例隔离；`RC-W3-04` **需根治**：按根因表改为 `createLifecycle()` 由 controller 持有，client 五变量进入 `installBridge()` 闭包并在 disposer 复位（workspacePath 需主智能体确认是否例外保留）。
- 建议把双实例脚本纳入门禁；三探针只作单实例基线，不得单独判 V3-10 通过。
- 建议补一条扫描判据：`installBridge` disposer 复位 5 个模块变量，或把它们下沉到闭包。

需主智能体裁决:
1. `workspacePath` 是否允许作为 G16 窗口身份例外继续跨 apply/dispose 保留（当前 `client.js:1505-1507` 明确说保留），还是必须实例隔离。
2. `pendingControllers` 由兄弟 effect（`:1529-1532`）abort+clear 是否满足 V3-11，还是必须在 installBridge disposer 自身复位。
3. 根治范围是否包含 agent/tools 注册链（当前静态未见裸注册，3 探针绿，仅 lifecycle 与 client 模块状态有失败证据）。
