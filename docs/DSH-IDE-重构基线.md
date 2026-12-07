# DSH-IDE 重构基线

> 日期：2026-12-06  
> 地位：重构里程碑的版本与范围钉死文档。行为边界仍以控制面契约 / 架构分层 / 质量纲领为准。

## 1. 钉死的取舍

| 项 | 决定 |
|---|---|
| Electron | **只借用**本机 DSH Desktop；上限 = Desktop 的 Electron major |
| Code-OSS | 在该 Electron 可跑的树上演进；**不**追借不到的微软 tip |
| 后端 | **就是 DSH**（Host + Mux + Desktop）。IDE **无** harness |
| DSH 源钉 | 跟本地/发布线最新可构建主线（见下表 commit）；client 从 DSH `packages/client` 抄入；构建缓存 `.build/dsh-source` |
| Cursor 体感 | **本轮不做贴合**；差异见 [DSH-IDE-与Cursor体感差异.md](./DSH-IDE-与Cursor体感差异.md) |
| 明确不做（本轮） | shadow workspace、语义索引、第二 Electron、IDE 内 harness、第二套 Chat、Cursor 皮肤 |
| UI | 继续 DSH 组件 + CanvasHost；IDE 观感可与 Desktop 不同，优先流畅 |

## 2. 当前实测基线（本机）

| 组件 | 版本 / 标识 |
|---|---|
| DSH Desktop 安装根 | `%LOCALAPPDATA%\Programs\DeepSeek Harness` |
| Desktop | `0.2.3-alpha.4`（`runtime.json`） |
| 借用 Electron | **44.11.5**（`borrow-manifest.json` → `%LOCALAPPDATA%\dsh-ide\runtime\44.11.5`） |
| Desktop Node / pnpm / Python | 24.22.3 / 11.28.5 / 3.12.14 |
| DSH 源（client 上游） | `0.2.3-alpha.4` @ `da0d9842537f4ce472691d53ad9467eaa5a0b0a8`（2026-12-05） |
| DSH-IDE `package.json` | `1.148.0`（与 product 对齐，2026-12-06） |
| DSH-IDE `product.json` | `1.148.0` |
| `dsh/client` SOURCE | 同 DSH 源 commit；`LIB_SOURCE` 构建于 2026-12-06 |

## 3. 里程碑

| 里程碑 | 内容 | 退出标准 | 状态 |
|---|---|---|---|
| **M1 = R0+R1** | 基线文档 + 最新 DSH client 同步/构建 | `pnpm run dsh:quality` 绿；Mux 可对话 | **已完成**（2026-12-06；quality 绿） |
| **M2 = R2** | Electron 对齐下的 Code 树整理（版本漂移收口 + stock HOOK 复验；仅必要时 rebase） | 借用 Desktop 冷启；父进程退出无孤儿；`dsh:quality` 绿 | **版本已对齐 + HOOK 复验通过**；全量 rebase 非本轮必需 |
| **M3 = R3** | Cursor 体感 P0 | §1.1 四层可演示；Diff Accept/Reject | **代码已落地**；待真机演示 |
| **M4 = R4+R5** | P1 + 性能流畅 | ignore/spill/format；CDP audit/perf | **ignore/format/spill 代码已落地**；CDP perf 待做 |

## 4. R2 HOOK 复验账本

权威清单：[DSH-IDE-stock补丁清单.md](./DSH-IDE-stock补丁清单.md)。Rebase/升级后必须逐项复验：

| 类 | 动作 |
|---|---|
| ROOM | `platform/dsh`、`services/dsh*`、`contrib/dsh`、`dsh-ide-plugin` 整房保留 |
| HOOK | `app.ts` / `mainImpl` / argv / CSP / product 品牌 / AuxBar 宽 / CSS import map / `revealDshProductChat` 入口 |
| PEEL | Agents/Copilot CTA 保持关闭或改道，不搬整树 `contrib/chat` |

冲突原则：**产品行为优先于上游默认**（质量纲领）。

## 5. 能力缺口（相对 Cursor / 契约，供 R3–R4）

| 优先级 | 缺口 | 主落点 |
|---|---|---|
| P0 | ~~`@Folder` 命令缺失~~ → `dsh.sendFolder`（2026-12-06） | `contrib/dsh` commands + compose |
| P0 | ~~`@Diff` / `@Terminal` 偏薄~~ → scrollback + 截断 patch（2026-12-06） | capabilities + commands |
| P0 | ~~Diff Accept/Reject~~ → F1 `dsh.acceptProposedDiff` / `reject` / `list`（内存提案；重启不落盘） | `contrib/dsh` commands + `dshDiffProposals` |
| P0 | 未审 diff 重启不写盘 | 提案仅内存；重启即丢（符合不写盘） |
| P1 | ~~`.dshignore`~~ → IDE 能力层已读（见 `.dshignore.example`）；DSH `grep` 仍尊 gitignore | IDE `dshIgnore.ts` |
| P1 | ~~大诊断 spill~~ → `auto-context` 走 `ctx.spillStore`（有则 spill） | plugin `agent/auto-context.mjs` |
| P1 | ~~写后 format~~ → inbox `ide.format`（非模型工具） | handlers + `agent/auto-context` |
| 不做 | shadow / 语义索引 | — |

## 6. 单链路（不可拆）

```
Renderer → DshOrigin(127.0.0.1) → EditorPeer 控制面(/dsh-ide/*) → Host
数据面：Origin 直连 Host /api、/assets、mux
```

凭据不出主进程；产品 AI 面 = `IDshSurfaceService`；真实 Electron = Desktop borrow。
