# DSH client（in-tree，抄自 GitHub）

零件来源是官方仓库，**不是**从本机 asar / 现有 DSH-IDE 运行时反拆：

- Upstream: https://github.com/deepseek-ai/deepseek-harness  
- 路径: `packages/client/<name>`  
- 见 [SOURCE.md](./SOURCE.md)（含 commit）

## 原则

- **零件组合**：Chat / Sidebar ViewPane 提供 CanvasHost；`compose-shell` 经 `createPortal` 把 `main` / `sidebar` 渲进画布，并替换 Host AppFrame。
- **资产**：ModuleLoader 单包优先走本仓 `dsh/client/*/lib`（`scripts/build-dsh-client.mjs`）；未抄入且 allowlist 的包可走 Desktop host-asar（见 `dshClientHostAsarPolicy.ts`）。
- **数据直连**：官方 connection → Door / Mux / RPC；不开 ChatService 会话真相源。
- **断连仍显示**：IDE 壳/骨架始终可挂。
- **升级**：用 `scripts/sync-dsh-client.ps1` 从 GitHub 再抄一轮，勿手改上游源当长期分叉。

## 目录

每个子目录对应 `packages/client/<name>`（例如 `ui-conversation`、`modules`、`ui-slots`）。  
清单与取舍见 [CLOSURE.md](./CLOSURE.md)。构建与 `lib/` 见 [LIB_SOURCE.md](./LIB_SOURCE.md)。
