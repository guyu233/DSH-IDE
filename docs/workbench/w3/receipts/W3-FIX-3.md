任务 ID: W3-FIX-3

产出物路径: `D:\DSH-IDE\docs\workbench\w3\receipts\W3-FIX-3.md`

结论: 通过

前置: W3-FIX-1 / W3-FIX-2 已放行；基线 `pnpm run dsh:probe-plugin` = 83 offline probes passed，quality 绿。

## 实际改动文件列表（含删除）

| 文件 | 状态 | 说明 |
|---|---|---|
| `dsh-ide-plugin/agent/tools.js` | 删除 | 已删除空壳工具模块；`git status --short dsh-ide-plugin/agent` 显示 `D dsh-ide-plugin/agent/tools.js` |
| `dsh-ide-plugin/agent/attach.mjs` | 修改 | 按任务书替换文件头；整段删除 `ctx.inject(['tools'], ...)`；删除 `reportPluginFault` import；仅保留 `installIdeAutoContext(ctx, inbox, trace)` effect |
| `dsh-ide-plugin/package.json` | 修改 | 从 `peerDependencies` 删除 `@deepseek-ai/dsh-tools`；`files` 未改 |
| `dsh-ide-plugin/node_modules/@deepseek-ai/dsh-tools/` | 删除（未跟踪 stub） | 已删除；`Test-Path` = False |
| `dsh-ide-plugin/scripts/probe-ide-tools-contract.test.mjs` | 修改 | 不再读 `tools.js`；断言 `agent/tools.js` 不存在、`attach.mjs` 不含 `tools.register` / `inject(['tools'])`；保留 auto-context/capability 断言；日志改为要求文本 |
| `dsh-ide-plugin/scripts/probe-l4-inject-crash.test.mjs` | 修改 | broken/fixed 抽象用例完整保留；仅把末尾对 `source` 的 `registerIdeTools` 等断言改为断言 `attach.mjs` 不含 `inject(['tools'])`；`installedNote` 逻辑保留 |
| `dsh-ide-plugin/scripts/probe-layers-wire.test.mjs` | 修改 | 删除 `registerIdeTools` 断言；保留 `installIdeAutoContext` / `createInbox` 相关断言 |
| `dsh-ide-plugin/scripts/probe-agent-boundary.test.mjs` | 修改 | 删除 `tools.js required`、`registerIdeTools`、tools 注入/动态 import/report/scope 断言及 tools 源码段；保留 auto-context/inbox 断言 |
| `dsh-ide-plugin/scripts/probe-host-peers.test.mjs` | 修改 | 删除 4 条 attach/tools 断言；peer 断言改为 `!pkg.peerDependencies['@deepseek-ai/dsh-tools']`；`ensureHostPeers` 与 fixture 行为断言保留 |
| `dsh-ide-plugin/scripts/probe-host-isolation.test.mjs` | 修改（额外修复） | 原宿主隔离探针仍要求 `attach.mjs` 含 `reportPluginFault`/`scope.dispose`，与本任务删除 tools 注入路径冲突；改为断言 `installIdeAutoContext`，保留 microtask-throw 禁止规则。未放宽其它断言 |
| `dsh-ide-plugin/LAYERS.md` | 修改 | L4 改为“只装 auto-context；§2 未落地前不保留任何 tool 挂载路径” |
| `dsh-ide-plugin/README.md` | 修改 | 删除/改写 `agent/tools.js loads only after that wiring` 与空实现保留措辞；peer 示例改用剩余 peer；更新 L4/能力表描述 |
| `docs/DSH-IDE-给DSH补充能力.md` | 修改 | §5 代码地图改为 `agent/attach.mjs`（auto-context；§2 落地前无 tool 模块）。该文件在仓库中为未跟踪文档，已就地更新 |
| `dsh-ide-plugin/index.js` | 修改（额外一致性修复） | 删除 apply 注释中对 `@deepseek-ai/dsh-tools` / `tools.js` 的过期说明；生产代码无行为变更 |

## peer 去留证据与结论

命令原文:

```powershell
git grep -n "@deepseek-ai/dsh-tools" -- dsh-ide-plugin
```

执行结果（17 行，均为探针 fixture/断言；生产代码命中数 0）:

```text
dsh-ide-plugin/scripts/probe-host-peers.test.mjs:38:assert.ok(!pkg.peerDependencies?.['@deepseek-ai/dsh-tools'], 'dsh-tools must not remain a peerDependency')
dsh-ide-plugin/scripts/probe-host-peers.test.mjs:46:assert.ok(rels.some((row) => row.join('/') === 'resources/app.asar/dsh/node_modules/@deepseek-ai/dsh-tools'))
dsh-ide-plugin/scripts/probe-host-peers.test.mjs:47:assert.ok(rels.some((row) => row.join('/') === 'resources/app.asar.unpacked/dsh/node_modules/@deepseek-ai/dsh-tools'))
dsh-ide-plugin/scripts/probe-host-peers.test.mjs:57:		name: '@deepseek-ai/dsh-tools',
dsh-ide-plugin/scripts/probe-host-peers.test.mjs:77:		peerDependencies: { '@deepseek-ai/dsh-tools': '^0.2.3-alpha.4' },
dsh-ide-plugin/scripts/probe-host-peers.test.mjs:80:	assert.equal(peerAlreadyResolvable(pluginRoot, '@deepseek-ai/dsh-tools'), false)
dsh-ide-plugin/scripts/probe-host-peers.test.mjs:81:	assert.equal(peerLocallyWired(pluginRoot, '@deepseek-ai/dsh-tools'), false)
dsh-ide-plugin/scripts/probe-host-peers.test.mjs:82:	const dest = peerLinkPath(pluginRoot, '@deepseek-ai/dsh-tools')
dsh-ide-plugin/scripts/probe-host-peers.test.mjs:86:	assert.equal(peerLocallyWired(pluginRoot, '@deepseek-ai/dsh-tools'), true)
dsh-ide-plugin/scripts/probe-host-peers.test.mjs:87:	assert.equal(peerAlreadyResolvable(pluginRoot, '@deepseek-ai/dsh-tools'), true)
dsh-ide-plugin/scripts/probe-host-peers.test.mjs:90:	assert.equal(peerLocallyWired(pluginRoot, '@deepseek-ai/dsh-tools'), false)
dsh-ide-plugin/scripts/probe-host-peers.test.mjs:96:		name: '@deepseek-ai/dsh-tools',
dsh-ide-plugin/scripts/probe-host-peers.test.mjs:125:		peers: { '@deepseek-ai/dsh-tools': '^0.2.3-alpha.4' },
dsh-ide-plugin/scripts/probe-host-peers.test.mjs:128:	assert.ok(ensured.linked.some((row) => row.name === '@deepseek-ai/dsh-tools'))
dsh-ide-plugin/scripts/probe-host-peers.test.mjs:129:	assert.ok(peerLocallyWired(pluginRoot, '@deepseek-ai/dsh-tools'), 'ensureHostPeers must materialize under plugin node_modules')
dsh-ide-plugin/scripts/probe-host-peers.test.mjs:137:		peers: { '@deepseek-ai/dsh-tools': '^0.2.3-alpha.4' },
dsh-ide-plugin/scripts/probe-host-peers.test.mjs:141:		row.name === '@deepseek-ai/dsh-tools' && ['present', 'symlink-rel', 'junction', 'copy', 'asar-reexport'].includes(row.action),
```

分类核对:

```text
git grep ... | where { $_ -notmatch '^dsh-ide-plugin/(README\.md|package\.json|scripts/|node_modules/)' }
PRODCOUNT 0
```

结论: 生产代码无命中 → 从 `peerDependencies` 删除 `@deepseek-ai/dsh-tools`，并删除本地未跟踪 stub 目录 `dsh-ide-plugin/node_modules/@deepseek-ai/dsh-tools/`。

## 验收命令原文、exit 与最后一行

```text
node dsh-ide-plugin/scripts/probe-ide-tools-contract.test.mjs
node dsh-ide-plugin/scripts/probe-l4-inject-crash.test.mjs
node dsh-ide-plugin/scripts/probe-layers-wire.test.mjs
node dsh-ide-plugin/scripts/probe-agent-boundary.test.mjs
node dsh-ide-plugin/scripts/probe-host-peers.test.mjs
Test-Path dsh-ide-plugin/agent/tools.js
pnpm run dsh:probe-plugin
pnpm run dsh:quality
```

| # | 命令 | exit | 最后一行 |
|---|---|---:|---|
| 1 | `node dsh-ide-plugin/scripts/probe-ide-tools-contract.test.mjs` | 0 | `OK ide tools contract: model tools absent; auto-context/capability hooks present` |
| 2 | `node dsh-ide-plugin/scripts/probe-l4-inject-crash.test.mjs` | 0 | `OK L4 inject crash repro: broken→uncaught Host kill; fixed→scope.dispose only; installed profile matches sync-capture fix` |
| 3 | `node dsh-ide-plugin/scripts/probe-layers-wire.test.mjs` | 0 | `OK L1↔L2↔L3↔L4 assembly wire (catalog → peer → launch; agent asks inbox)` |
| 4 | `node dsh-ide-plugin/scripts/probe-agent-boundary.test.mjs` | 0 | `OK L4 agent boundary (↛ launch/peer/catalog; ask-only; auto-context only)` |
| 5 | `node dsh-ide-plugin/scripts/probe-host-peers.test.mjs` | 0 | `OK host peers: relative probe + connect into plugin node_modules` |
| 6 | `Test-Path dsh-ide-plugin/agent/tools.js` | 0 | `False` |
| 7 | `pnpm run dsh:probe-plugin` | 0 | `83 offline probes passed` |
| 8 | `pnpm run dsh:quality` | 0 | `DSH quality gate passed` |

## git diff --stat（任务书范围内，一行）

```text
12 files changed, 244 insertions(+), 300 deletions(-)
```

详细 stat 包含删除文件:

```text
 dsh-ide-plugin/LAYERS.md                           |  14 +-
 dsh-ide-plugin/README.md                           | 178 ++++++++++++++++++---
 dsh-ide-plugin/agent/attach.mjs                    |  97 +----------
 dsh-ide-plugin/agent/tools.js                      | 110 -------------
 dsh-ide-plugin/index.js                            |  20 ++-
 dsh-ide-plugin/package.json                        |   5 +-
 .../scripts/probe-agent-boundary.test.mjs          |  28 ++--
 .../scripts/probe-host-isolation.test.mjs          |   3 +-
 dsh-ide-plugin/scripts/probe-host-peers.test.mjs   |   8 +-
 dsh-ide-plugin/scripts/probe-ide-tools-contract.test.mjs   |  68 ++++----
 .../scripts/probe-l4-inject-crash.test.mjs         |  12 +-
 dsh-ide-plugin/scripts/probe-layers-wire.test.mjs |   1 -
 12 files changed, 244 insertions(+), 300 deletions(-)
```

说明: `dsh-ide-plugin/node_modules/@deepseek-ai/dsh-tools/`、`dsh-ide-plugin/scripts/probe-host-isolation.test.mjs`、`docs/DSH-IDE-给DSH补充能力.md` 分别因未跟踪/额外修复/未跟踪而不计入上述 tracked diff stat；已在改动列表中逐项列出。

## 自查

```text
git status --short dsh-ide-plugin/agent
 M dsh-ide-plugin/agent/attach.mjs
 M dsh-ide-plugin/agent/auto-context.mjs
 M dsh-ide-plugin/agent/inbox.mjs
 D dsh-ide-plugin/agent/tools.js
```

`auto-context.mjs` / `inbox.mjs` 的 M 状态为本任务开始时工作区既有改动，本任务未修改这两个文件。满足任务书要求的 `D dsh-ide-plugin/agent/tools.js` 删除状态。

## 与任务书的差异

1. 任务书列明 3 处文档；实际更新了 3 处指定文档，并额外更新 `dsh-ide-plugin/index.js` 的过期注释，以消除生产代码中的 `@deepseek-ai/dsh-tools` / `tools.js` 文本残留（无行为变更）。
2. 额外修改 `dsh-ide-plugin/scripts/probe-host-isolation.test.mjs`：该探针原断言 `attach.mjs` 含 `reportPluginFault` / `scope.dispose`，与任务书要求删除 tools 注入路径直接冲突；按“只允许删除对已删机制的断言”改为 `installIdeAutoContext` 断言，未放宽 microtask/宿主隔离约束。
3. `docs/DSH-IDE-给DSH补充能力.md` 在仓库中为未跟踪文档；已按任务书就地更新，因此不会出现在 `git diff --stat` 中。
4. `Test-Path` 是 PowerShell cmdlet；在 `cmd /c` 包装下不可直接执行，验收记录改用 PowerShell/pwsh 直接执行，输出 `False`、exit 0。
5. `probe-l4-inject-crash.test.mjs` 的 `installed profile matches sync-capture fix` 来自本机已安装 profile 的现有状态；abstract broken/fixed 用例与源码断言按要求保留/改写。

对工作台建议变更: 无。

需主智能体裁决: 无。
