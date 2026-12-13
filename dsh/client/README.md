# DSH client（in-tree，抄自 GitHub）

零件来源是官方仓库，**不是**从本机 asar / 现有 DSH-IDE 运行时反拆：

- Upstream: https://github.com/deepseek-ai/deepseek-harness  
- 路径: `packages/client/<name>`  
- 见 [SOURCE.md](./SOURCE.md)（含 commit）

## 原则

- **零件组合**：Chat / Sidebar ViewPane 提供 CanvasHost；`ui-layout` 的 `AppFrame`（R-16 整文件 fork）经 `createPortal` 把 `main` / `sidebar` / `rightbar` 渲进 IDE 画布。
- **资产**：ModuleLoader 单包只走本仓 `dsh/client/*/lib`（`scripts/build-dsh-client.mjs`）；缺失则 Host HTTP。
- **数据直连**：官方 connection → Host Mux / RPC（经 EditorPeer / Origin）；不开 ChatService 会话真相源。
- **断连仍显示**：IDE 壳/骨架始终可挂。
- **升级**：用 `scripts/sync-dsh-client.ps1` 从 GitHub 再抄一轮。**唯一登记的本地分叉**见下方「已登记分叉」；除此表所列文件外，不得手改上游源。

## 目录

每个子目录对应 `packages/client/<name>`（例如 `ui-conversation`、`modules`、`ui-slots`）。  
清单与取舍见 [CLOSURE.md](./CLOSURE.md)。构建与 `lib/` 见 [LIB_SOURCE.md](./LIB_SOURCE.md)。

## 已登记分叉（有意偏离上游）

唯一清单：[`docs/前端分叉登记.md`](../../docs/前端分叉登记.md)；机器可读版 `dsh/ide-overlays/client-overlays.json`。
2026-12-13 实测：**13 包 / 45 个 src 文件**（39 改 + 6 增），基线 tag `dsh-v0.3.0-alpha.1` / commit `741a7ae1`，
口径为逐文件 sha256 对 pristine clone（不是标记串 grep，也不能拿 `.build/dsh-source` 当上游）。
复测：`node scripts/fetch-dsh-upstream.mjs && node scripts/seal-client-baseline.mjs --diff`。

**升级规则**：`scripts/sync-dsh-client.ps1` 会整体覆盖 `dsh/client/*`；升级后按上述清单重放分叉（`--diff` 应复现 39 M + 6 A）。
Former EditorPeer fork landed as upstream alpha.4 and was removed locally in Wave-3 FIX-8.
