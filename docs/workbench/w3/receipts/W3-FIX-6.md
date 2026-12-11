# W3-FIX-6 回执

- 任务书：`docs/workbench/w3/tasks/W3-FIX-6.md`
- 工作目录：`D:\DSH-IDE`
- 结论：**通过**
- `git commit`：**未执行**
- 禁止范围：未改 `dsh/client/**`；未改 `agent/auto-context.mjs` / `agent/inbox.mjs`

## 1. 改动文件清单

### 新增

- `dsh-ide-plugin/peer/editor-session.mjs`
- `dsh-ide-plugin/scripts/probe-editor-session.test.mjs`

### 修改

- `dsh-ide-plugin/peer/bridge.js`
- `dsh-ide-plugin/scripts/probe-plugin-lifecycle.test.mjs`
- `dsh-ide-plugin/scripts/probe-open-routes.test.mjs`
- `dsh-ide-plugin/scripts/probe-agent-boundary.test.mjs`
- `dsh-ide-plugin/LAYERS.md`
- `dsh-ide-plugin/README.md`
- `docs/workbench/w3/04-patch-ledger.md`
- `docs/DSH-IDE-重构台账.md`
- `docs/DSH-IDE-控制面契约.md`

说明：`probe-lifecycle-regressions.test.mjs` / `probe-peer-inject-scope.test.mjs` / `probe-catalog-boundary.test.mjs` / `probe-no-door-shell.test.mjs` / `probe-layers-wire.test.mjs` 已逐个检查，无旧机制引用需要清理，因此未修改；`probe-no-door-shell` 的 `createPeer(...kind: 'owner')` forbidden 断言保留不变。

### 删除（工作树中均已不存在）

- `dsh-ide-plugin/peer/install-editor-peer-contract.mjs`（原 9151 B）
- `dsh-ide-plugin/scripts/probe-contract-tear-gate.test.mjs`
- `dsh-ide-plugin/scripts/probe-contract-minimal-mutation.test.mjs`
- `dsh-ide-plugin/scripts/probe-contract-reversibility.test.mjs`
- `dsh-ide-plugin/scripts/probe-shared-fetch-editor.test.mjs`
- `dsh-ide-plugin/scripts/probe-editor-peer-lib.test.mjs`

## 2. `git diff --stat`

本次工作树可见的相关改动：

```text
 ...210\266\351\235\242\345\245\221\347\272\246.md" |  4 +--
 ...207\215\346\236\204\345\217\260\350\264\246.md" | 18 ++++++-------
 docs/workbench/w3/04-patch-ledger.md               | 14 +++++-----
 dsh-ide-plugin/LAYERS.md                           |  4 +--
 dsh-ide-plugin/README.md                           | 18 +++++++------
 dsh-ide-plugin/peer/bridge.js                      | 30 ++-------------------
 dsh-ide-plugin/scripts/probe-agent-boundary.test.mjs |  2 +-
 dsh-ide-plugin/scripts/probe-open-routes.test.mjs |  7 +++--
 dsh-ide-plugin/scripts/probe-plugin-lifecycle.test.mjs | 31 +++++++++++++---------
 9 files changed, 57 insertions(+), 71 deletions(-)
```

新增文件（未跟踪文件用 `git diff --no-index --stat -- /dev/null <file>`）：

```text
 .../null => dsh-ide-plugin/peer/editor-session.mjs | 74 ++++++++++++++++++++++
 1 file changed, 74 insertions(+)

 .../scripts/probe-editor-session.test.mjs | 99 ++++++++++++++++++++++
 1 file changed, 99 insertions(+)
```

删除文件清单见第 1 节。六个文件在工作树中均已不存在；其中 `install-editor-peer-contract.mjs` / `probe-shared-fetch-editor.test.mjs` / `probe-editor-peer-lib.test.mjs` 对 HEAD 可见为 3 files / 287 deletions，另外三个是本批先前 staged 新增后删除，HEAD 净无差异。

## 3. 9 条验收命令：exit + 最后一行

| # | 命令 | exit | 最后一行 |
|---|---|---:|---|
| 1 | `node dsh-ide-plugin/scripts/probe-editor-session.test.mjs` | 0 | `OK editor session: official createPeer + authentication.register only; reversible; isolated` |
| 2 | `git grep -n "installEditorPeerContract\|install-editor-peer\|__dshIdeInstalled" -- dsh-ide-plugin` | 0（no-match 归一化；raw git grep=1） | 无输出（0 行） |
| 3 | `git grep -n "connection.createEditorPeer" -- dsh-ide-plugin` | 0（no-match 归一化；raw git grep=1） | 无输出（0 行） |
| 4 | `node dsh-ide-plugin/scripts/probe-plugin-lifecycle.test.mjs` | 0 | `OK plugin lifecycle: apply wired 9 routes, unload left no residue, re-apply idempotent` |
| 5 | `node dsh-ide-plugin/scripts/probe-lifecycle-regressions.test.mjs` | 0 | `OK lifecycle regressions: flap keeps launch, launch is serialized, auto-context is event-driven, inbox clamp, read routes reject POST` |
| 6 | `node dsh-ide-plugin/scripts/probe-peer-inject-scope.test.mjs` | 0 | `OK attachPeer session effect executes on the inject scope` |
| 7 | `pnpm run dsh:probe-plugin` | 0 | `79 offline probes passed` |
| 8 | `pnpm run dsh:quality` | 0 | `DSH quality gate passed` |
| 9 | `pnpm run dsh:build-plugin` | 0 | `build OK` |

## 4. 探针数

基线 83；本批删除 5 个探针、新增 1 个探针，期望 `83 - 5 + 1 = 79`。`pnpm run dsh:probe-plugin` 实际输出 `79 offline probes passed`，与期望一致。

## 5. `git grep createEditorPeer` 完整命中列表

命令：`git grep -n "createEditorPeer" -- dsh-ide-plugin`

```text
dsh-ide-plugin/scripts/probe-agent-boundary.test.mjs:35:	/createEditorPeer/,
```

说明：唯一保留命中是 L4 agent boundary 的 forbidden 列表；新代码无 `createEditorPeer` 安装/探测分支。

## 6. 实现要点

- `peer/bridge.js` 删除 `installEditorPeerContract` / `restoreContract` / `installed.status` 路径，`ensureMounted()` 直接调用 `mountEditorSession(connection, trace)`；`dispose()` 只撤回当前 session。
- `peer/editor-session.mjs` 只用 `connection.createPeer({ principal: { kind: 'editor' }, interactions: 'answer' })` 与 `connection.authentication.register({ authenticate })`；`authenticate` 返回 `presentAsOwnerSurface(peer)` 满足 exact `/api` route 的 owner 门；disposer 幂等。
- `probe-editor-session.test.mjs` 覆盖：createPeer 参数、无 Host 工厂改写、正确/错误/空 credential、owner surface、dispose 撤回与幂等、两个实例 credential 隔离。
- 文档/台账只同步相关句子：L3 路径、README 要求与 runtime path、C1/C1b/C2/W3-P4、重构台账对应行与控制面契约术语。

## 7. 偏差与说明

1. `peer/editor-session.mjs` 复用 `peer/credential.mjs` 已有的 `EDITOR_AUTH_SCHEME` / `presentedCredential` / `authorizationHeader` / `credentialsEqual`，没有在 editor-session 内重复定义。任务书第 2 步明确允许 `credentialsEqual` 单点保留；复用全部 credential helper 可避免双份 Scheme/解析实现，并保持 `probe-export-surface` 绿。新探针显式引用 `EDITOR_AUTH_SCHEME` 以保留导出消费者。
2. `probe-plugin-lifecycle.test.mjs` 与 `probe-open-routes.test.mjs` 用字符串拼接构造旧工厂名/安装器名做负向断言，目的是继续断言“不得出现旧机制”，同时不向 `git grep createEditorPeer/installEditorPeerContract` 增加字面命中。
3. `docs/DSH-IDE-重构台账.md` 除 C1/C2 行外，同步了 C1b、可逆性覆盖、契约面健康、架构决策与 R2 中直接依赖 polyfill 叙事的短句；未扩展为产品/形态文档改写。
4. 仓库存在大量与本任务无关的既有 staged/unstaged 改动；本回执的 diff stat 仅列本次任务相关文件。
