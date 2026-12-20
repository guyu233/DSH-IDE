# DSH client（in-tree 分叉区，抄自 GitHub）

> 2026-12-20 波 2 核对：本区 82 包 / **14 个 in-tree 修改包（54 文件：44 patch + 6 fork + 4 delete；2026-12-20 删除 Preview Notice 后）**；未改动包运行时借用 Host 前端（WB-Q3 / WB-Q20 / WB-Q21）。WB-Q7 已同步到 `0.3.0-rc.4` 并重封基线；历史快照（14 包 / 48 文件、旧 13/45）不再代表现状。存量路线与后续优化见 [`docs/archive/workbench-rewrite/20-Workbench模块全量重写方案.md`](../../docs/archive/workbench-rewrite/20-Workbench模块全量重写方案.md) §5；在办优化见 [`docs/方案/23-整体优化方案.md`](../../docs/方案/23-整体优化方案.md)。

零件来源是官方仓库，**不是**从本机 asar / 现有 DSH-IDE 运行时反拆：

- Upstream: https://github.com/deepseek-ai/deepseek-harness  
- 路径: `packages/client/<name>`  
- 见 [SOURCE.md](./SOURCE.md)（含 commit）

## 原则

- **零件组合**：AuxBar ViewPane 只承载单一 DSH 宿主盒（`mountSurfaceHost`）；`ui-layout` 的 `AppFrame` 恢复上游 grid（波 2），在宿主盒内用自身 ResizeObserver 量真实宽度，仅把 `rightbar` portal 到 IDE 编辑器页签画布。`ui-sidebar` 整壳 fork 与 `ConversationHeader` fork 已撤回（波 2）。
- **资产（混合借用）**：被改动包（当前 14 包）走本仓 `dsh/client/*/lib` 并随 `app/dsh/client` staged；未改动包（当前 sources 清单 38 包）运行时借用 Host HTTP 包；R-19 已落地基础切换，WB-Q20 自动检测与不打包门禁、WB-Q21 版本门禁（D1 acceptedReleaseBuildIds）已实施。
- **数据直连**：官方 connection → Host Mux / RPC（经 EditorPeer / Origin）；不开 ChatService 会话真相源。
- **断连仍显示**：IDE 壳/骨架始终可挂。
- **升级**：用 `scripts/sync-dsh-client.ps1` 从 GitHub 再抄一轮。**唯一登记的本地分叉**见下方「已登记分叉」；除此表所列文件外，不得手改上游源。

## 目录

每个子目录对应 `packages/client/<name>`（例如 `ui-conversation`、`modules`、`ui-slots`）。  
清单与取舍见 [CLOSURE.md](./CLOSURE.md)。构建与 `lib/` 见 [LIB_SOURCE.md](./LIB_SOURCE.md)。

## 已登记分叉（有意偏离上游）

唯一清单：[`docs/前端分叉登记.md`](../../docs/前端分叉登记.md)；机器可读版 `dsh/ide-overlays/client-overlays.json`。
2026-12-20 波 2 核对现状：**14 包 / 54 个 src 文件（44 改 + 6 增 + 4 删；2026-12-20 删除 Preview Notice 后）**，基线 tag `dsh-v0.3.0-rc.4` / commit `22a53e17`，
口径为逐文件 sha256 对 pristine clone（不是标记串 grep，也不能拿 `.build/dsh-source` 当上游）。
复测：`node scripts/fetch-dsh-upstream.mjs && node scripts/seal-client-baseline.mjs --diff`。历史数字「14 包 / 48 文件」（波 1 及之前）、「13 包 / 45 文件」（2026-12-13，R-16 前）与「13 包 / 47 文件」（波 2 后）为快照，不再有效。

**升级规则**：`scripts/sync-dsh-client.ps1` 会整体覆盖 `dsh/client/*`；升级后按上述清单重放分叉（`--diff` 应复现当前 44 M + 6 A + 4 D）。WB-Q7 已同步到 `0.3.0-rc.4`（tag commit `22a53e17…`）并重封基线；波 2 撤回 `ui-sidebar` 整壳 fork、`ConversationHeader` fork 与 `AppFrame.module.css`，新增 `ui-sidebar-right/SidebarRight.tsx`、`ui-dockkit/TabPanel.tsx` 两个 patch（波 2 时 47 个分叉文件 = 41 M + 6 A；2026-12-20 删除 Preview Notice 后为 54 个 = 44 M + 6 A + 4 D）。
Former EditorPeer fork landed as upstream alpha.4 and was removed locally in Wave-3 FIX-8.
