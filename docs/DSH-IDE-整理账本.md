# DSH-IDE 整理账本

> 日期：2026-12-06  
> 目标：删垃圾、重写错误路径；**不做 Cursor 体感贴合**。差异见 [DSH-IDE-与Cursor体感差异.md](./DSH-IDE-与Cursor体感差异.md)。  
> **前提**：DSH-IDE **没有** harness；**DSH 就是后端**。

## 1. 已删

| 路径 | 原因 |
|---|---|
| `dsh/harness/` | 误导性「IDE 内 harness」；~2.5GB 构建垃圾；产品房间禁止 |
| `scripts/ensure-dsh-harness.mjs` | 改为 `ensure-dsh-source.mjs` → `.build/dsh-source` |
| `scripts/overlay-dsh-client-into-harness.mjs` | 改为 `overlay-dsh-client-into-source.mjs` |
| `scripts/_stock-quarantine/`（含 chat-simulation） | 非产品路径；直接删除不留 quarantine |
| `perf:chat*` npm scripts | 指向已删 stock 套件 |
| `dsh/client/**/*.map`、`voiceWsUrl` | 运行时无用 |
| `docs/archive/**`、plugin `dist-fallback` / `discover` / `runtime` | 过时档案与死路径（磁盘已删，待进提交） |
| `out/`、`.build/`（含一次性 CDP probe）、`dsh-size-report.json` | 本地编译/探测垃圾（`pnpm run dsh:clean`） |
| `.build-dsh-client.{log,err}`、根目录误放 `index.js`、示例 `lefthook.yml` | 构建日志 / Desktop 卷进根目录的 bundle / 未用钩子模板 |

## 2. 已重写

| 项 | 结果 |
|---|---|
| 构建脚本 | `DSH_SOURCE` / `.build/dsh-source`；文档与 stamp 不再写 `dsh/harness` |
| host-asar allowlist | **空**；settings/plugin 已 in-tree |
| `nativeBuild.target` | **44.11.5** |
| Surface boot | `decideDshSurfaceBootOutcome` 纯函数 |
| AGENTS / 架构分层 / 重构基线 / CLOSURE / LIB_SOURCE | 钉死「无 IDE harness」 |

## 3. 仍可选

| 项 | 说明 |
|---|---|
| `DSH_SOURCE=<checkout> node scripts/build-dsh-client.mjs` | 正式再编一遍 lib，避免漂移 |
| 真机 CDP audit/perf | 需 Door 已启 |

## 4. 质量门

```bash
pnpm run dsh:quality
pnpm run dsh:r5-check
```
