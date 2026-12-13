# DSH-IDE

**DSH-IDE** is the editor product of [DSH](https://github.com/deepseek-ai/deepseek-harness): a Code-OSS–derived workbench that ships as a **DSH Host plugin** (`packages/host/`), not as a VS Code fork to merge upstream.

DSH owns sessions, models, tools, approvals, and conversation UI. This repository owns the editor shell, layout, IDE facts (`ide.*`), and the single EditorPeer client into DSH.

```
DSH (Host) ──packages/host EditorPeer──► DSH-IDE window
     ▲                                        │
     └──── Mux / RPC / compose / ide.* ───────┘
```

## Product rules

| Owns | Does not own |
|---|---|
| Editor, SCM, Debug, Tasks, layout, product chrome | Chat / agent runtime UI |
| `ide.*` capabilities + auto-context / `@` attach | Second ChatService or Copilot surface |
| Borrowed Desktop Electron / toolchain | A second Electron runtime |

Authoritative docs hub: [`docs/README.md`](docs/README.md). Issue/defect register: [`docs/known-issues.md`](docs/known-issues.md) (single source of problem status). Acceptance verdict: [`docs/判决书.md`](docs/判决书.md) · ledgers: [`可逆性`](docs/可逆性账本.md) · [`体积与启动`](docs/体积与启动账本.md) · [`补丁处置`](docs/补丁处置表.md) · [`ADR`](docs/adr/ADR-001-仓库边界.md).

- [`docs/DSH-IDE-控制面契约.md`](docs/DSH-IDE-控制面契约.md) — hard law
- [`docs/DSH-IDE-形态重构-Cursor对齐.md`](docs/DSH-IDE-形态重构-Cursor对齐.md) — refactor program
- [`docs/DSH-IDE-架构分层.md`](docs/DSH-IDE-架构分层.md) — disk rooms + CanvasHost
- [`docs/DSH-IDE-给DSH补充能力.md`](docs/DSH-IDE-给DSH补充能力.md) — capability / tools
- [`docs/DSH-IDE-质量纲领.md`](docs/DSH-IDE-质量纲领.md) — quality bars
- [`packages/host/README.md`](packages/host/README.md) — Host plugin L1–L4

Upstream VS Code merge conflicts are **out of scope**. Change the tree for DSH-IDE product quality.

## Layout

| Path | Role |
|---|---|
| `packages/host/` | DSH Host plugin: catalog, launch/borrow, EditorPeer, `ide.*` |
| `src/vs/platform/dsh/` | L0 control plane (Link, Origin, boot, main IPC) |
| `src/vs/workbench/services/dsh{Connection,Shell,Surface,Account}/` | connection / shell / runtime / account |
| `src/vs/workbench/contrib/dsh/` | thin ViewPane hosts, commands, capabilities |
| `dsh/client/` | in-tree DSH client packages（`ui-layout` 的 `AppFrame` 负责 portal 挂载） |
| `src/`, `extensions/`, `build/` | editor engine (MIT Code-OSS lineage) |

## Develop

Requires pnpm (see `packageManager` in `package.json`).

```powershell
pnpm install
pnpm run compile
# Prefer launching through DSH so EditorPeer + borrow + parent lifecycle stay wired.
# Standalone Code-OSS scripts remain for engine work only.
```

Quality gates (offline plugin probes need no Host; CDP audits need IDE with `--remote-debugging-port=9229`):

```powershell
pnpm run dsh:probe-plugin
pnpm run dsh:audit-adaptive -- --port 9229
pnpm run dsh:audit-settings -- --port 9229
pnpm run dsh:perf-resize -- --port 9229
```

## License

Editor engine code retains the MIT license and Microsoft copyright headers from the Code-OSS lineage (`LICENSE.txt`). Product identity, packaging, and the DSH plugin surface are DSH-IDE.
