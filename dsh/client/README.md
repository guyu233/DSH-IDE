# DSH client（in-tree，抄自 GitHub）

零件来源是官方仓库，**不是**从本机 asar / 现有 DSH-IDE 运行时反拆：

- Upstream: https://github.com/deepseek-ai/deepseek-harness  
- 路径: `packages/client/<name>`  
- 见 [SOURCE.md](./SOURCE.md)（含 commit）

## 原则

- **零件组合**：Chat / Sidebar ViewPane 提供 CanvasHost；`compose-shell` 经 `createPortal` 把 `main` / `sidebar` 渲进画布，并替换 Host AppFrame。
- **资产**：ModuleLoader 单包只走本仓 `dsh/client/*/lib`（`scripts/build-dsh-client.mjs`）；缺失则 Host HTTP。
- **数据直连**：官方 connection → Host Mux / RPC（经 EditorPeer / Origin）；不开 ChatService 会话真相源。
- **断连仍显示**：IDE 壳/骨架始终可挂。
- **升级**：用 `scripts/sync-dsh-client.ps1` 从 GitHub 再抄一轮。**唯一登记的本地分叉**见下方「已登记分叉」；除此表所列文件外，不得手改上游源。

## 目录

每个子目录对应 `packages/client/<name>`（例如 `ui-conversation`、`modules`、`ui-slots`）。  
清单与取舍见 [CLOSURE.md](./CLOSURE.md)。构建与 `lib/` 见 [LIB_SOURCE.md](./LIB_SOURCE.md)。

## 已登记分叉（有意偏离上游）

| 路径 | 引入 commit | 原因 | 上游状态（tag `dsh-v0.2.3-alpha.4`） |
|---|---|---|---|
| `connection/src/client/index.ts` | `e8fab210` | `DSH_IDE_CONNECTION_PUBLISH`：把 Connection handle 发布为 `__DSH_CONNECTION__`，供 IDE 侧真实消费者绑定状态 | 上游无此标志；由 `scripts/_patch-connection-publish.mjs` 验证 |

**升级规则**：`scripts/sync-dsh-client.ps1` 会整体覆盖 `dsh/client/*`；升级后只需重放上表所列覆盖。Former EditorPeer fork landed as upstream alpha.4 and was removed locally in Wave-3 FIX-8.
