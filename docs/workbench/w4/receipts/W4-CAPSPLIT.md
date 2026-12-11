# 任务书 W4-CAPSPLIT 回执

任务 ID: W4-CAPSPLIT

T1 结论: A（建议）。证据：`src/vs/workbench/contrib/dsh/browser/capabilities/dshCapabilityHandlers.ts:21` 只注入 `ISCMService`；`:540-561` 的 `private scmStatus(...)` 只读 `this.scmService.repositories`、`provider.rootUri`、`provider.groups[].resources.length` 与 `repositoryCount`，无编辑器焦点/窗口/UI 依赖。影响面：`ide_scm_status` 改名为 `scm_status`，旧七项仅保留这一项为 HOST-TOOL；注册/契约/README/背压/共存探针需同步。

T2 删除演练:
- 改前（`git grep -n -E 'ide_diagnostics|ide_buffers|ide_open_diff|ide_test_failures|ide_search_view|ide_terminal_tail|ide_scm_status' -- dsh-ide-plugin`）：README `:296,:318`（文档：七项旧 tool 集合，随改）；`agent/tools.js:7-13,:26-32,:37-43,:47,:89-207`（生产：六项 IDE-CAP + 旧 scm 名，删）；`probe-ide-tools-registration.test.mjs:26-32,:56,:73,:126,:130`（探针：APPROVED/shared/diagnostics/scm 断言，按新集合改）。
- 改后：仅 `probe-ide-tools-contract.test.mjs:18` 与 `probe-ide-tools-registration.test.mjs:20-25` 保留旧名作为负向集合，判定为探针守卫（确认不再进注册面）；生产代码与文档 0 命中。
- `git grep -n -E 'askShared|SHARED_TOOLS|isSharedIdeTool|isLive' -- dsh-ide-plugin`：生产仅 `agent/inbox.mjs:69,:83,:361` 仍有 `isLive`（供 inbox presence；当前零消费者，登记观察项）；探针 `probe-ide-tools-registration.test.mjs:46` 反向断言 tools.js 不含 presence/inbox gate；`askShared`/`SHARED_TOOLS` 随 R8 消失。
- `git grep -n 'dsh-tools' -- dsh-ide-plugin`：`agent/tools.js:28,:37` 注释/参数契约（生产，defineTool 经 api 参数注入，无运行期 import）；`launch/host-peers.mjs:32` 示例（生产注释）；`package.json:39` 声明；其余为探针 fixture/断言。结论：保留 peer（未来 HOST-TOOL 挂载仍由 api 参数提供 defineTool，当前无运行期 import，观察项由主智能体裁决是否删）。

T2 diff（git diff --numstat）:
- `agent/tools.js` +55/-169：删六项 IDE-CAP + SHARED/askShared；只留 `scm_status`（Host git；`rev-parse --is-inside-work-tree` 使干净仓库也报 1 repo；无未用的 `maxRepositories`）。
- `agent/attach.mjs` +17/-95：删 tools import/inject/registerIdeTools 引用；保留 installIdeAutoContext；无 presence 挂卸。
- `scripts/probe-ide-tools-registration.test.mjs` +36/-51；`probe-ide-tools-contract.test.mjs` +17/-9；`probe-l4-inject-crash.test.mjs` +1/-3；`probe-host-peers.test.mjs` +1/-1；`README.md` +30/-15；`probe-inbox-backpressure.test.mjs` 删除 Shared fallback 段（仅背压/dispose/timeout）；`probe-desktop-ide-coexistence.test.mjs` 加强静态禁止 tools.register/registerIdeTools 并保留 hook 非 await 守卫。

T3 验收:
1. `node scripts/dsh-probe-plugin.mjs` → exit 0；`87 offline probes passed`（失败 0）。
2. `node dsh-ide-plugin/scripts/probe-ide-tools-registration.test.mjs` → exit 0；`OK ide tools registration: 1 HOST-TOOL, deferLoading, host git, reversible`。
3. `node dsh-ide-plugin/scripts/probe-ide-tools-contract.test.mjs` → exit 0；`OK ide tools contract: scm_status HOST-TOOL; IDE-CAP/auto-context hooks stay off tools.register`。
4. `node dsh-ide-plugin/scripts/probe-desktop-ide-coexistence.test.mjs` → exit 0；`OK desktop⊥ide coexistence: no shared ide_* mount; tool hooks non-blocking`。
5. `git grep -n 'tools.register' -- dsh-ide-plugin/agent` → exit 0；命中 `agent/tools.js:32,:33,:42`（仅 HOST-TOOL registrar 用），`agent/attach.mjs:11` 为注释禁止语。

结论: 通过（离线门禁）；T1 归属建议 A 待主智能体最终裁决；真机共存仍按质量纲领留人手验收。

对工作台建议变更: 可关 R6「能力通道收敛」代码项；IDE-DEF-34 代码层无 presence 挂载/无 IDE-CAP 注册得到探针证据，但「IDE 开着 Desktop 仍须可用」保持人手验收。M4 文档既是 HISTORICAL 记录也是 SSOT，已由指定允许文件同步，不触碰 SSOT 本身。

需裁决问题:
1. T1 归属按 A 采纳（建议）；若改 B 需删除 `scm_status` 并把其 Host git 实现移出本插件。
2. `@deepseek-ai/dsh-tools` peer 当前无运行期 import；按主智能体裁决保留为未来 HOST-TOOL api 参数契约或另行删 `package.json:39`（本回执未改 package.json）。
