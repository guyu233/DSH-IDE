# DSH-IDE

**DSH-IDE** is the editor product of [DSH](https://github.com/deepseek-ai/deepseek-harness): a Code-OSS–derived workbench that ships as a **DSH Host plugin** (`dsh-ide-plugin/`), not as a VS Code fork to merge upstream.

DSH owns sessions, models, tools, approvals, and conversation UI. This repository owns the editor shell, layout, IDE facts (`ide.*`), and the single EditorPeer client into DSH.

```
DSH (Host) ──dsh-ide-plugin EditorPeer──► DSH-IDE window
     ▲                                        │
     └──── Mux / RPC / compose / ide.* ───────┘
```

## Product rules

| Owns | Does not own |
|---|---|
| Editor, SCM, Debug, Tasks, layout, product chrome | Chat / agent runtime UI |
| `ide.*` capabilities + auto-context / `@` attach | Second ChatService or Copilot surface |
| Borrowed Desktop Electron / toolchain | A second Electron runtime |

Authoritative docs:

- [`docs/DSH-IDE-控制面契约.md`](docs/DSH-IDE-控制面契约.md) — control plane
- [`docs/DSH-IDE-架构分层.md`](docs/DSH-IDE-架构分层.md) — disk rooms
- [`docs/DSH-前端-Chat容器-原生Shell分层.md`](docs/DSH-前端-Chat容器-原生Shell分层.md) — runtime / CanvasHost
- [`docs/DSH-IDE-质量纲领.md`](docs/DSH-IDE-质量纲领.md) — quality bars
- [`docs/DSH-快捷键恢复与重叠清单.md`](docs/DSH-快捷键恢复与重叠清单.md) — keyboard ownership
- [`dsh-ide-plugin/README.md`](dsh-ide-plugin/README.md) — Host plugin L1–L4 (catalog / launch / peer / agent)

Upstream VS Code merge conflicts are **out of scope**. Change the tree for DSH-IDE product quality.

## Layout

| Path | Role |
|---|---|
| `dsh-ide-plugin/` | DSH Host plugin: catalog, launch/borrow, EditorPeer, `ide.*` |
| `src/vs/platform/dsh/` | L0 control plane (Link, Origin, boot, main IPC) |
| `src/vs/workbench/services/dsh{Connection,Shell,Surface,Account}/` | connection / shell / runtime / account |
| `src/vs/workbench/contrib/dsh/` | thin ViewPane hosts, commands, capabilities |
| `dsh/client/` | in-tree DSH client packages + `compose-shell` portals |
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
