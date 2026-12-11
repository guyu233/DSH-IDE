# W3-FIX-8 回执

- 任务书：`docs/workbench/w3/tasks/W3-FIX-8.md`（A–I 九步已执行）
- 工作目录：`D:\DSH-IDE`
- 结论：**通过（1 条环境性偏差）**
- 禁止项确认：未 `git commit`；未改 `src/**`（IDE 侧）；未改 `image`；未手改 `lib/client.browser.js` / `lib/client.node.js` / `lib/types/client/index.js`；`scripts/apply-ide-client-overlays.mjs` 未改；`DSH_IDE_CONNECTION_PUBLISH` / `__DSH_CONNECTION__` 保留。

## 1. 改动文件（含删除）

### 删除（3）

- `dsh/client/connection/src/editor-peer.ts`
- `dsh/client/connection/lib/types/editor-peer.ts`
- `dsh/client/connection/lib/types/editor-peer.d.ts`

### 修改（12）

- `dsh/client/connection/lib/index.js`
  - import 从 `randomUUID`、`randomBytes`、`timingSafeEqual` 收敛为仅 `randomUUID`。
  - 删除 `//#region lib/types/editor-peer.js` 到 `//#endregion` 整段。
  - 删除 `createEditorPeer(options) { ... }` 方法。
  - exact-route 门恢复为 `peer.principal.kind !== "owner"`。
  - 末尾 export 删除 `EDITOR_AUTH_SCHEME`、`admitsExactFetchPrincipal`、`editorAuthorization`、`mintEditorCredential`、`presentedEditorCredential`。
- `dsh/client/connection/lib/types/index.d.ts`：删除 editor-peer 值导出与类型导出行。
- `dsh/client/connection/lib/types/rpc-host.d.ts`：删除 `createEditorPeer(...)` 声明。
- `dsh/client/connection/lib/types/rpc.d.ts`：删除 `createEditorPeer(...)` 声明。
- `dsh/client/connection/src/index.ts`：删除 editor-peer 值导出与类型导出行。
- `dsh/client/connection/src/rpc-host.ts`：删除 editor-peer import、`credentialsEqual` helper、`createEditorPeer` 方法；exact-route 门恢复为 `peer.principal.kind !== 'owner'`，注释恢复 upstream 原样。
- `dsh/client/connection/src/rpc.ts`：删除 `createEditorPeer` 声明，恢复 upstream 注释/空行。
- `dsh/client/connection/tests/fetch-routes.host.spec.ts`：恢复 upstream 的 non-owner exact-route 测试（删除 editor 断言）。该文件是 e8fab210 的 15 文件分叉之一；任务书虽未单列，但为恢复 upstream alpha.4 原状、消除 `createEditorPeer` 生产/测试引用而同步回退。
- `dsh/client/README.md`：§已登记分叉只保留 `DSH_IDE_CONNECTION_PUBLISH` 一行 + 升级规则。
- `dsh/client/SOURCE.md`：Local divergence 改为只保留 `DSH_IDE_CONNECTION_PUBLISH`，注明 former in-tree connection EditorPeer fork 已于 FIX-8 删除。
- `docs/DSH-IDE-重构台账.md`：in-tree 分叉行改为「已删（Wave-3 FIX-8）：in-tree `editor-peer` 分叉移除，恢复 upstream alpha.4」。
- `docs/workbench/w3/04-patch-ledger.md`：C1b 行改为「已删（Wave-3 FIX-8）」，W3-P4 与汇总计数同步。

`git diff --stat -- dsh/client/connection dsh/client/README.md dsh/client/SOURCE.md`：

```text
 dsh/client/README.md                               |  5 +-
 dsh/client/SOURCE.md                               |  2 +-
 dsh/client/connection/lib/index.js                 | 76 ++--------------------
 dsh/client/connection/lib/types/editor-peer.d.ts   | 69 --------------------
 dsh/client/connection/lib/types/editor-peer.ts     | 69 --------------------
 dsh/client/connection/lib/types/index.d.ts         |  4 +-
 dsh/client/connection/lib/types/rpc-host.d.ts      |  3 +-
 dsh/client/connection/lib/types/rpc.d.ts           |  4 --
 dsh/client/connection/src/editor-peer.ts           | 69 --------------------
 dsh/client/connection/src/index.ts                 |  8 ---
 dsh/client/connection/src/rpc-host.ts              | 68 ++-----------------
 dsh/client/connection/src/rpc.ts                   |  9 +--
 dsh/client/connection/tests/fetch-routes.host.spec.ts |  7 +-
 13 files changed, 16 insertions(+), 377 deletions(-)
```

## 2. 上游一致性核对

用 `.build/dsh-source` 的 alpha.4 HEAD 对本地恢复后的文件做 `git diff --no-index`：

```text
### src/rpc-host.ts    EXIT=0
### src/rpc.ts         EXIT=0
### src/index.ts       EXIT=0
### tests/fetch-routes.host.spec.ts EXIT=0
```

`lib/index.js` 的静态 export 列表检查：编辑相关的 key 数量 = `0`。

压缩/打包产物未改；仅确认：

```powershell
git grep -n -E "createEditorPeer|editor-peer" -- dsh/client/connection/lib/client.browser.js dsh/client/connection/lib/client.node.js dsh/client/connection/lib/types/client/index.js
# EXIT=1（无命中）
```

`DSH_IDE_CONNECTION_PUBLISH` / `__DSH_CONNECTION__` 仍存在于：

- `dsh/client/connection/src/client/index.ts`
- `dsh/client/connection/lib/client.node.js`
- `dsh/client/connection/lib/client.browser.js`
- `dsh/client/connection/lib/types/client/index.js`

`scripts/apply-ide-client-overlays.mjs` 与 `scripts/_patch-connection-publish.mjs` 未改。

## 3. 验收命令（任务书 9 条）

记录格式：`exit` + 最后一行（无输出记为 `(no output)`）。

| # | 命令 | exit | 最后一行 |
|---|---|---:|---|
| 1 | `Test-Path dsh/client/connection/src/editor-peer.ts` | 0 | `False` |
| 2 | `Test-Path dsh/client/connection/lib/types/editor-peer.ts` | 0 | `False` |
| 3 | `git grep -n "createEditorPeer" -- dsh/client` | 1 | `(no output)` |
| 4 | `git grep -n "editor-peer" -- dsh/client` | 1 | `(no output)` |
| 5 | `git grep -n "admitsExactFetchPrincipal" -- dsh/client dsh-ide-plugin` | 1 | `(no output)` |
| 6 | `node -e "import('./dsh/client/connection/lib/index.js').then(m=>console.log(Object.keys(m).filter(k=>/editor/i.test(k))))"` | 1 | `Node.js v24.22.3`（见偏差） |
| 7 | `node dsh-ide-plugin/scripts/probe-plugin-lifecycle.test.mjs` | 0 | `OK plugin lifecycle: apply wired 9 routes, unload left no residue, re-apply idempotent` |
| 8 | `pnpm run dsh:probe-plugin` | 0 | `80 offline probes passed` |
| 9 | `pnpm run dsh:quality` | 0 | `DSH quality gate passed` |
| 10 | `pnpm run dsh:build-plugin` | 0 | `build OK` |

附加：

```powershell
node dsh-ide-plugin/scripts/probe-import-timing.test.mjs
# exit 0
# OK import timing: index.js cold import 22.5 ms (ceiling 2000 ms)
```

## 4. `git grep createEditorPeer -- dsh/client` 完整命中

无命中（exit 1，输出为空）。

## 5. 额外 grep

```powershell
git grep -n -E "createEditorPeer|editor-peer|EDITOR_AUTH_SCHEME|admitsExactFetchPrincipal|mintEditorCredential|presentedEditorCredential|credentialsEqual|randomBytes|timingSafeEqual" -- dsh/client/connection dsh/client/README.md dsh/client/SOURCE.md
# no output（EXIT=1）；connection 包、README、SOURCE 均无这些字符串
```

`git diff --check -- dsh/client/connection dsh/client/README.md dsh/client/SOURCE.md docs/DSH-IDE-重构台账.md docs/workbench/w3/04-patch-ledger.md` → exit 0。

## 6. 结论 / 偏差

结论：W3-FIX-8 A–I 完成。in-tree `editor-peer` 分叉（3 删除 + 5 改源码/声明 + lib/index + 测试回退）已移除；upstream alpha.4 源码形状已恢复；IDE 侧真实消费者 `DSH_IDE_CONNECTION_PUBLISH` 保留。离线探针保持 80 passed，quality / build 绿。未 commit，未改 IDE `src/**`，未改压缩 bundle 内容。

偏差：

1. 验收第 6 条按原文裸跑 `node -e "import(...)"` 在本仓根目录失败（`ERR_MODULE_NOT_FOUND: @deepseek-ai/schemastery`），exit 1，最后一行 `Node.js v24.22.3`。这是既有依赖解析环境限制，不是本次改动引入：该 import 原本就依赖 `@deepseek-ai/schemastery`，仓库根目录没有该包；`.build/dsh-source/node_modules` 有该包但不是 Node 从 `dsh/client/connection/lib/index.js` 出发的解析路径。替代静态检查确认 `lib/index.js` 的 export 列表中 editor 相关 key 数量 = 0。
2. 除任务书 A–E 所列文件，额外回退了 `dsh/client/connection/tests/fetch-routes.host.spec.ts`（e8fab210 分叉 15 文件之一），否则测试仍会调用已删除的 `createEditorPeer`，且与 upstream alpha.4 不一致。
3. `docs/DSH-IDE-重构台账.md` 顶部表格没有字面 C1b 行；按要求更新了等价的「in-tree 分叉」行。`dsh/client/SOURCE.md` 为保持 Local divergence 记录真实，也同步改写了该句。
4. 工作树中 `dsh/client/connection/lib/tsconfig.*.tsbuildinfo` 与 `dsh-ide-plugin/dist/*.tgz` 为构建产生的未跟踪/忽略文件；本任务没有手工编辑这些文件。
