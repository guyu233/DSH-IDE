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
| Editor, SCM, Debug, Tasks, layout, product chrome | Agent runtime / second harness (DSH is sole runtime) |
| `ide.*` capabilities + auto-context / `@` attach | A second Electron runtime |
| Workbench composition of IDE-native and DSH surfaces | Stock VS Code Chat / AI surfaces (stripped in Workbench rewrite plan) |

**Documentation hub:** [`docs/README.md`](docs/README.md). Decision ledger: [`docs/笔记/重写决策台账.md`](docs/笔记/重写决策台账.md) (old Q1–Q58 + Workbench WB-Q1–WB-Q31). Historical docs: [`docs/archive/README.md`](docs/archive/README.md).

- [`docs/architecture/01-现状架构.md`](docs/architecture/01-现状架构.md) — current architecture baseline
- [`docs/architecture/02-目标架构范式.md`](docs/architecture/02-目标架构范式.md) — target architecture & N1–N7 naming
- [`docs/architecture/03-骨架与触点.md`](docs/architecture/03-骨架与触点.md) — skeleton layers & wiring points
- [`docs/方案/18-Host模块全量重写优化方案.md`](docs/方案/18-Host模块全量重写优化方案.md) / [`19-Host模块全量重写记录.md`](docs/方案/19-Host模块全量重写记录.md) — Host module full rewrite (done, wave 0–4 gates passed, baseline commit fe6422ac)
- [`docs/方案/20-Workbench模块全量重写方案.md`](docs/方案/20-Workbench模块全量重写方案.md) — Workbench module rewrite plan (WB-Q1–WB-Q31; stage 0/wave 0/1/2 green; wave 3 pre-closeout done, baseline commit fe6422ac; waiting for wave 3 release)
- [`docs/前端分叉登记.md`](docs/前端分叉登记.md) — DSH client forks (13 packages / 47 files)
- [`packages/host/README.md`](packages/host/README.md) — Host plugin overview & route map; [`packages/host/LAYERS.md`](packages/host/LAYERS.md) — disk layer map

Upstream VS Code merge conflicts are **out of scope**. Change the tree for DSH-IDE product quality.

## Layout

| Path | Role |
|---|---|
| `packages/host/` | DSH Host plugin: catalog, launch/borrow, EditorPeer, `ide.*`, native sidecar |
| `packages/workbench/src/vs/` | Workbench module: Code-OSS shell + DSH rooms (`platform/dsh`, `services/dsh*`, `contrib/dsh`; target product layer `vs/dsh`) |
| `dsh/client/` | DSH client forks (82 packages; only 14 modified packages in-tree/staged, the rest borrow Host; see `docs/前端分叉登记.md`) |
| `packages/workbench/src/vs/` (stock paths), `extensions/`, `build/` | editor engine (MIT Code-OSS lineage) |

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
pnpm run dsh:quality
pnpm run dsh:audit-adaptive -- --port 9229
pnpm run dsh:audit-settings -- --port 9229
pnpm run dsh:perf-resize -- --port 9229
```

## License

Editor engine code retains the MIT license and Microsoft copyright headers from the Code-OSS lineage (`LICENSE.txt`). Product identity, packaging, and the DSH plugin surface are DSH-IDE.