# 任务书 W3-FIX-8 · 删 in-tree connection 分叉（写操作 · 第 8 批）

**用户裁决（2026-12-11）**：「3 你自己去看看 github 上 deepseekharness 的源码来做判断全部解决掉」。

## 主智能体已查证的上游与本地事实

1. **上游 `dsh-v0.2.3-alpha.4` 的 `packages/client/connection/src` 无 `editor-peer.ts`**（`gh api` 目录列表 14 项；`contents/.../editor-peer.ts` 404）。
2. **本仓 `.build/dsh-source` 是 alpha.4 的 clone，但工作树被打上 185 个本地改动**（`git -C .build/dsh-source status` 显示 M/D/??），其中 `connection/src/editor-peer.ts` 等 6 个文件是 `e8fab210` 的分叉，**未提交**。
3. **`dsh/client/connection/lib/index.js` 的 `createEditorPeer`（460–496 行）与 `editor-peer` region（353–379 行）只被本仓库的两个探针读取**（`probe-editor-peer-lib`、`probe-contract-tear-gate`），**IDE 运行期 0 消费者**：
   - `src/**` 无 `createEditorPeer` 调用；
   - `out/**` 无命中；
   - `dsh/client/**` 非 connection 包全部只 `import type`；
   - `compose-shell/lib/client.js` 不含 `dsh-client-connection`。
4. **FIX-6 之后**：插件运行期只用官方 `createPeer` + `authentication.register`，**不再需要 in-tree `createEditorPeer`**。它的唯一存在理由（IDE 侧调用契约）已消失。

## 结论

**整段删除 in-tree connection 分叉，恢复 upstream alpha.4 原状**：
- 删除 `dsh/client/connection/src/editor-peer.ts` 及 `lib/types/editor-peer.{ts,d.ts}`；
- `lib/index.js` 删除 `editor-peer` region + `createEditorPeer` 方法 + 导出；
- `lib/types/{index.d.ts,rpc.d.ts,rpc-host.d.ts}` 删除 editor-peer 导出/方法；
- `src/{rpc.ts,rpc-host.ts,index.ts}` 删除 `createEditorPeer` 相关；
- **保留** `DSH_IDE_CONNECTION_PUBLISH`（`__DSH_CONNECTION__` 发布）——那是 IDE 侧 `dshHostConnectionBridge.ts` 的真实消费者，且不是 `editor-peer` 分叉的一部分（它在 `client/index.ts`，由 `_patch-connection-publish.mjs` 验证）。

**注意**：`editor-peer.ts` 里还有 `EDITOR_AUTH_SCHEME` / `admitsExactFetchPrincipal` —— 插件的 `peer/credential.mjs` 已自带 `EDITOR_AUTH_SCHEME`；`admitsExactFetchPrincipal` 只被已删的 `lib/index.js` 使用。删除后**确认**无生产引用。

## 精确改动

### A. 删除文件
- `dsh/client/connection/src/editor-peer.ts`
- `dsh/client/connection/lib/types/editor-peer.ts`
- `dsh/client/connection/lib/types/editor-peer.d.ts`

### B. `dsh/client/connection/lib/index.js`
- 删除 `//#region lib/types/editor-peer.js` 到 `//#endregion`（约 353–379 行）整段；
- 删除 `createEditorPeer(options) { … }` 方法（约 455–496 行，从 `/** Mount an EditorPeer session… */` 到方法结束）；
- 更新末尾 `export { … }`：删除 `EDITOR_AUTH_SCHEME, admitsExactFetchPrincipal, editorAuthorization, mintEditorCredential, presentedEditorCredential`；
- 检查 `randomBytes`/`timingSafeEqual` 是否仍有其它用（`randomUUID` 保留；若 `randomBytes`/`timingSafeEqual` 仅 editor-peer 用，改 import 为 `{ randomUUID }`）。

### C. `dsh/client/connection/lib/types/index.d.ts`
- 删除两行：
  - `export { EDITOR_AUTH_SCHEME, admitsExactFetchPrincipal, editorAuthorization, mintEditorCredential, presentedEditorCredential, } from './editor-peer.ts';`
  - `export type { CreateEditorPeerOptions, EditorPeerHandle } from './editor-peer.ts';`

### D. `dsh/client/connection/lib/types/rpc-host.d.ts` + `rpc.d.ts`
- 各删除一行 `createEditorPeer(...)` 声明。

### E. `dsh/client/connection/src/rpc.ts` + `rpc-host.ts` + `index.ts`
- 删除 `createEditorPeer` 方法/声明/import/导出（与 lib 对齐）。
- `rpc-host.ts` 删除 `admitsExactFetchPrincipal` / `mintEditorCredential` / `presentedEditorCredential` / `CreateEditorPeerOptions` / `EditorPeerHandle` 的 import 与 `credentialsEqual` helper（若仅 editor-peer 用）；**恢复** exact-route 门为 upstream 的 `peer.principal.kind !== 'owner'`。
- `index.ts` 删除 editor-peer 导出两行。

### F. `dsh/client/connection/lib/client.browser.js` / `client.node.js` / `lib/types/client/index.js`
- 这三个是 e8fab210 里因 **DSH_IDE_CONNECTION_PUBLISH** 与打包重构而变的；**保留** `__DSH_CONNECTION__` 发布，删除其它 editor-peer 痕迹（`client.browser.js` 的整行 diff 是 bundle 重排，无法逐行拆；**采取**：保留现状不动，只确认其中无 `createEditorPeer`/`editor-peer` 字符串）。

### G. 验证脚本
- `scripts/_patch-connection-publish.mjs` 保留（验证 `__DSH_CONNECTION__` 存在）。
- `scripts/apply-ide-client-overlays.mjs` 保留 fork 检查项？→ **改为不再要求 `editor-peer`**，只检查 `DSH_IDE_ORIGIN_FOLLOW_BROWSER_NETWORK` / `DSH_IDE_SINGLE_WORKSPACE` / `DSH_IDE_SHELL_CHROME` / `DSH_IDE_SETTINGS_HOST` / `DSH_IDE_CONNECTION_PUBLISH`。
- `scripts/sync-dsh-client.ps1`：无需改（它会从 GitHub 重抄，正好回到 upstream）。
- `dsh/client/README.md` §已登记分叉：**删除** `connection/src/editor-peer.ts` 行与 `connection/src/{rpc,rpc-host,index,client/index}.ts` 行；改为「`client/index.ts` 的 `DSH_IDE_CONNECTION_PUBLISH` 是唯一保留的 connection 覆盖，由 `_patch-connection-publish.mjs` 验证」。

### H. 探针
- `dsh-ide-plugin/scripts/probe-editor-peer-lib.test.mjs`：**已删除**（FIX-6 删了？没有——FIX-6 删的是 `probe-editor-peer-lib.test.mjs`。确认：FIX-6 删了它）。若无，跳过。
- `git grep -n "createEditorPeer\|editor-peer" -- dsh-ide-plugin` 应只剩 forbidden 列表（`probe-agent-boundary`）。
- `probe-contract-tear-gate` 已删（FIX-6）。

### I. 文档
- `dsh/client/README.md` §已登记分叉更新（见 G）。
- `docs/DSH-IDE-重构台账.md` C1b 行改为「**已删（Wave-3 FIX-8）**：in-tree `editor-peer` 分叉移除，恢复 upstream alpha.4」。
- `docs/workbench/w3/04-patch-ledger.md` C1b 行同步。

## 可执行验收命令及期望输出

```
Test-Path dsh/client/connection/src/editor-peer.ts                     → False
Test-Path dsh/client/connection/lib/types/editor-peer.ts               → False
git grep -n "createEditorPeer" -- dsh/client                          → 0 行
git grep -n "editor-peer" -- dsh/client                               → 0 行（除 README 历史说明）
git grep -n "admitsExactFetchPrincipal" -- dsh/client dsh-ide-plugin  → 0 行
node -e "import('./dsh/client/connection/lib/index.js').then(m=>console.log(Object.keys(m).filter(k=>/editor/i.test(k))))" → []
node dsh-ide-plugin/scripts/probe-plugin-lifecycle.test.mjs            → exit 0
pnpm run dsh:probe-plugin                                              → exit 0（探针数不变或 -1，视是否删探针）
pnpm run dsh:quality                                                   → DSH quality gate passed
pnpm run dsh:build-plugin                                              → exit 0
```

## 回执格式

见 `05-tasks-receipts.md`；必须附 `git diff --stat -- dsh/client`、上述 9 条 exit + 最后一行、`git grep createEditorPeer -- dsh/client` 完整命中。

## 禁止项

- 禁止删除 `DSH_IDE_CONNECTION_PUBLISH`（`__DSH_CONNECTION__` 发布是 IDE 真实消费者）
- 禁止改 `dsh/client/connection/lib/client.browser.js` / `client.node.js` 的 bundle 内容（保留打包结果）
- 禁止改 `src/**`（IDE 侧不依赖此分叉，已核实）
- 禁止 `git commit`
