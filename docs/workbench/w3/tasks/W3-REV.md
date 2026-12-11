# 任务书 W3-REV · 可逆性独立审计

**任务**：不依赖既有探针自述，独立审计插件的「裸注册 / 模块级状态 / dispose 残留」，并为双实例场景写 characterization 证据（**只写测试脚本到 `docs/workbench/w3/_probe/`，不改运行期代码**）。

**归属表与行号**：① V3-10, V3-11；② DEV-W3-03

**输入**：`dsh-ide-plugin/launch/lifecycle.mjs`、`launch/controller.mjs`、`agent/inbox.mjs`、`agent/auto-context.mjs`、`catalog/client.js`、`peer/attach.mjs`、`peer/install-editor-peer-contract.mjs`。

**命令级步骤**：

1. 静态扫描（输出 file:line 表）：
   - `rg -n "^(let|const) [A-Za-z_$]+ *=" dsh-ide-plugin/{launch,peer,agent,shared,catalog} --glob '!node_modules'`
   - `rg -n "setInterval|setTimeout|process\.(on|once)|addEventListener|\.watch\(" dsh-ide-plugin --glob '!node_modules' --glob '!scripts/**'`
   - `rg -n "ctx\.effect|ctx\.inject|inner\.effect|injected\.effect" dsh-ide-plugin --glob '!node_modules' --glob '!scripts/**'`
2. 对每个 `setTimeout/setInterval` 判定：是否被 `clear*` 覆盖、是否由 effect disposer 触发、是否 `.unref()`。
3. 对每个模块级 `let/const` 判定：生命周期是否跨 `apply` → `dispose` → 再次 `apply`；是否被多个实例共享。
4. 写一个**双实例** characterization 脚本 `docs/workbench/w3/_probe/w3-double-instance.test.mjs`：
   - 直接 `import` `launch/lifecycle.mjs`，用假的 `register/remove` 计数（或直接读 `process.listenerCount`）验证：实例 A `installHostExitHooks` → 实例 B `installHostExitHooks` → A 的 disposer 调用后，B 的 handler 是否仍存活。
   - 期望：A dispose 不应移除 B 的监听（当前实现会走 `removeProcessHooks()` 清零全部）。
   - 脚本 exit 0 = 通过（即「无串扰」），exit 1 = 发现串扰 bug；**把 exit 1 视为有效证据，不是任务失败**。
5. 跑既有三探针并记录 exit：
   - `node dsh-ide-plugin/scripts/probe-plugin-lifecycle.test.mjs`
   - `node dsh-ide-plugin/scripts/probe-client-lifecycle.test.mjs`
   - `node dsh-ide-plugin/scripts/probe-lifecycle-regressions.test.mjs`
6. 静态核对 `catalog/client.js` 的 `installBridge` 返回 disposer 是否复位 `launchBusy/launchRevision/launchListeners/pendingControllers/workspacePath`（读 1440–1520 行）。

**可执行验收命令及期望输出**：

| ID | 命令 | 期望 |
|---|---|---|
| V3-10 | 步骤 4 脚本 | 输出 `DOUBLE-INSTANCE: PASS` 或 `FAIL <原因>`；FAIL 即 DEV-W3-03 成立 |
| V3-11 | 步骤 5 三探针 + 步骤 6 | 三探针 exit 0；步骤 6 给出「复位/未复位」逐变量表 |

**回执格式**：见 `05-tasks-receipts.md`；静态表写 `_raw/W3-REV-static.md`，只回统计行与关键 file:line。

**禁止项**：
- 禁止修改运行期代码（本轮只写 `_probe/` 下脚本）
- 禁止用「探针绿」替代「双实例绿」结论
- 禁止贴整份 grep 输出
