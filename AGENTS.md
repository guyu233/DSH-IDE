# DSH-IDE Agents Instructions

This repository is **DSH-IDE**: DSH’s editor product, delivered as the Host plugin in `dsh-ide-plugin/` plus an editor shell derived from Code-OSS. It is **not** an upstream VS Code merge target. Do not spend effort resolving conflicts with microsoft/vscode.

## Authority (read these first)

| Doc | Role |
|---|---|
| [`docs/DSH-IDE-控制面契约.md`](docs/DSH-IDE-控制面契约.md) | Control plane + IDE↔DSH capability layers |
| [`docs/DSH-IDE-架构分层.md`](docs/DSH-IDE-架构分层.md) | Disk rooms (where code must live) |
| [`docs/DSH-前端-Chat容器-原生Shell分层.md`](docs/DSH-前端-Chat容器-原生Shell分层.md) | CanvasHost / compose-shell runtime |
| [`docs/DSH-IDE-质量纲领.md`](docs/DSH-IDE-质量纲领.md) | Stability / fluency / perf / frontend bars |
| [`docs/DSH-IDE-重构基线.md`](docs/DSH-IDE-重构基线.md) | Version pin: borrowed Desktop Electron + P0–P1 scope (not an IDE harness) |
| [`docs/DSH-快捷键恢复与重叠清单.md`](docs/DSH-快捷键恢复与重叠清单.md) | Keyboard ownership (VS Code product layer + Host dispatch pass) |
| [`docs/DSH-IDE-stock补丁清单.md`](docs/DSH-IDE-stock补丁清单.md) | Rebase HOOK / ROOM / PEEL inventory |
| [`dsh-ide-plugin/README.md`](dsh-ide-plugin/README.md) / [`LAYERS.md`](dsh-ide-plugin/LAYERS.md) | Host 插件四层：catalog / launch / peer / agent |

Editor-engine coding conventions (tabs, DI, cancellation, disposables, layers) remain in [`.github/copilot-instructions.md`](.github/copilot-instructions.md). Prefer `CancellationToken` / `CancellationTokenSource` internally; adapt `AbortSignal` only at native or third-party boundaries.

## Product facts

- **DSH** owns sessions, models, tools, approvals, conversation UI — and **is** DSH-IDE’s backend / Agent runtime. There is **no** IDE-side harness.
- **DSH-IDE** owns editor facts, layout chrome, ViewPane hosts, and the single EditorPeer client (`DshLink` / `DshOrigin`). It connects to DSH; it does not embed a second Agent runtime.
- Client lib builds may use a gitignored cache at `.build/dsh-source` (or `DSH_SOURCE`); never a product path under `dsh/`.
- Product AI surface is `IDshSurfaceService` + CanvasHost portals — never a second ChatService.
- **Spine vs product chat:** keep `vscode.chat` / `vscode.lm` DI spine; product Conversation opens only via `dsh.toggleChat` → `revealDshProductChat` → `DshChatViewPane`. Do not revive stock Chat open/F1 bridges.
- Editor credentials stay in the main process. Renderer talks only to `127.0.0.1` Origin.
- One room per concern under `platform/dsh`, `services/dsh*`, `contrib/dsh`. Stock hooks stay thin.

## Single path (no ambiguity)

- **One product path.** DSH Host plugin + borrowed Desktop Electron + EditorPeer. No second Electron (`.build/electron` Code-OSS download is not a product or quality path).
- **Fix at the root.** Do not add observers, chrome “guard” sheets, dual write (body *and* canvas), or silent fallbacks that paper over wrong ownership.
- **No degradation lane.** Missing Host / missing roots → explicit offline/error UX, not a second implementation that still paints workbench chrome.
- Theme writes only via `__DSH_IDE_THEME__` roots; shell CSS is installed already rewritten onto those hosts.

## Quality before “done”

- Offline: `pnpm run dsh:probe-plugin` (validates EditorPeer/borrow — the real Electron is DSH’s)
- With CDP on a DSH-launched IDE: `dsh:audit-adaptive`, `dsh:audit-settings`
- Prefer targeted tests under `platform/dsh/test`, `services/dsh*/test`, plugin `probe-*.test.mjs`
- Install with **pnpm** only (`packageManager` in root `package.json`)
