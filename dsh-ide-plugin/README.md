# dsh-ide

**DSH-IDE** is DSH's editor product, delivered as this Host plugin. It adds **Editor / 编辑器** to a Session's Session, Session-header, and Workspace menus: open or focus the DSH-IDE window for the selected folder. No workspace directory means the menu item stays hidden; a second click reuses the existing window. The plugin mounts a Host **EditorPeer** session, exposes four `ide.*` model tools, and cleans up the IDE process tree when DSH exits.

**DSH-IDE** 是 DSH 的编辑器产品，以本 Host 插件交付。它在会话、会话标题和 Workspace 菜单加入 **Editor / 编辑器**：按所选目录打开或聚焦 DSH-IDE 窗口。没有工作目录时不显示入口，再次点击复用已有窗口。插件挂载 Host **EditorPeer** 会话，提供四个 `ide.*` 模型工具，并在 DSH 退出时清理 IDE 进程树。

## What you get

| Surface | Behavior |
|---|---|
| Session / Session header / Workspace menus | **Editor / 编辑器** opens the selected directory (Desktop only; hidden inside DSH-IDE); focus-only when the folder is already live |
| Host side | `EditorPeer` session, editor remote-access policy, ticketless discovery, launch/repair, process-tree teardown |
| Model tools | `ide.diagnostics` / `ide.openFile` / `ide.showDiff` / `ide.buffers` |
| Automatic context | Active file, cursor, open editors, and folders in `systemPrompt.context`; post-edit format + Problems |
| Explicit attach | `__DSH_IDE__.compose(text)` from F1 / IDE commands |

## Coexistence (other DSH plugins)

dsh-ide is an **additive** Host plugin. Installing it must not break or rewrite siblings (better-sidebar, context, market, …):

| Rule | Behavior |
|---|---|
| Bundle patch | `cordis.patch.yml` only **inserts** `dsh-ide` — never remove/disable other rows |
| Disk | Never rewrite other packages under the profile `node_modules` tree |
| Host peers | Wire `@deepseek-ai/dsh-tools` (etc.) only under **this** plugin's `node_modules` |
| Client surface | Menus / icons / locale stay namespaced `dsh-ide.*` |
| Faults | Plugin errors dispose **this** scope (`reportPluginFault`); they must not crash Host and take other plugins down |

Other plugins stay independently versioned against the Desktop Host line (e.g. better-sidebar must match Host `0.2.3-alpha.4` → `0.34.0-alpha.4`). dsh-ide does not patch them to “make them work.”

Probe: `node dsh-ide-plugin/scripts/probe-plugin-coexistence.test.mjs`.

## Requirements and install

- DeepSeek Harness Desktop with the same `EditorPeer` connection contract (`createEditorPeer`). Missing contract → fail closed; there is no owner-borrow fallback.
- A compiled DSH-IDE application: `package.json` + `out/main.js` (+ `out/cli.js`). The plugin borrows the Desktop Electron runtime; it does not ship a second Electron.
- Install the bundle from **Plugins → Add plugin** (local directory or packed tarball), or with `plugin_manager` in a Creator session.

```powershell
# Repository quality gate and installable artifact
pnpm run dsh:probe-plugin
pnpm run dsh:build-plugin
```

`dsh:build-plugin` validates the DSH manifest/exports/locales/detail/icon/publish list, runs the offline probes, then writes `dsh-ide-plugin/dist/dsh-ide-<version>.tgz` with `SHA256SUMS.txt`.

On plugin apply / install-prepare, `launch/host-peers.mjs` reads `peerDependencies` (e.g. `@deepseek-ai/dsh-tools`), probes them under the live Desktop install using **relative** segments (`resources/app.asar[/unpacked]/dsh/node_modules/...` via `discoverDsh` / `process.resourcesPath`), then connects each package into this plugin's `node_modules/`: real dirs get a relative symlink/junction; asar packages get a tiny ESM re-export shim (relative import when same volume; probed `file://` when cross-drive) so transitive Host deps keep resolving inside `dsh/node_modules`. No hardcoded Desktop install path. `agent/tools.js` loads only after that wiring so the bare import can resolve.

## Configuration

The bundle row exposes two validated fields (`config.mjs`, rendered by the Plugins page and stored in the profile patch):

| Field | Default | Meaning |
|---|---|---|
| `appDir` | auto | Absolute compiled app directory. Omit to use `DSH_IDE_APP_DIR`, `dsh-ide-plugin/app`, or the checkout parent. Must contain `package.json` and `out/main.js`. |
| `autoLaunch` | `false` | When the EditorPeer discovery is published and the ready stamp is valid, start DSH-IDE without a menu click. |

Readiness is stamped at plugin apply/install time: `%LOCALAPPDATA%/dsh-ide/ready-stamp.json`. Changing the Desktop version/root or losing `out/cli.js` invalidates the stamp; `start` fails with reload/repair guidance instead of materializing on the click path.

## Architecture

`index.js` is **assembly only**: it creates the inbox and wires L2 → L3 → L4. L1 is loaded by DSH's client module loader from `catalog/client.js`.

```
index.js          thin assembly (inbox owner; Peer + Agent wiring)
catalog/          L1 product entry: client module + locale + __DSH_IDE__ bridge
launch/           L2 γ: install-time borrow + runtime stamp-only CLI start
peer/             L3 EditorPeer: mount, ticketless discovery, control routes, credential
  editor-access.mjs  editor principal policy for Host Remote methods/resources
agent/            L4 ide.* tools + auto-context (inbox ask only)
shared/           non-business trace helper
config.mjs        validated row Config
docs/             plugin detail document + single feature image
```

| Layer | Allowed | Forbidden |
|---|---|---|
| L1 Catalog | Menus, compose bridge, workspace projection, `POST /dsh-ide/launch` | Holding credentials, borrow, `tools.register` |
| L2 Launch | Install-time borrow, scrub, CLI spawn/focus, process-tree kill, `appDir` | Hot-path materialize, Mux/RPC, `tools.register` |
| L3 Peer | EditorPeer mount, ticketless discovery, control methods, credential file | Spawning Electron, composing system prompts |
| L4 Agent | `ide.*`, auto-context, post-edit format/diagnostics | Deciding cold/focus, writing borrow manifests |

Dependency direction: `L1 → EditorPeer control → L3 → L2 start`; `L4 → L3` via inbox semantics; `L4 ↛ L2`. See [LAYERS.md](LAYERS.md) for the hard map.

## Runtime path

```
plugin apply
  → launch.install → discoverDsh + materializeBorrow(full) + ready-stamp.json
  → connection.createEditorPeer → endpoint.json + editor-credential.json

menu / IDE launch
  → POST /dsh-ide/launch  { app: "dsh-ide", path?, focus? }
  → EditorPeer control surface (auth required; editor credential or page owner)
  → launch.start → await installInFlight → assertReadyStamp → stamp-only CLI

IDE main process (DshLink / DshOrigin)
  → discovery + credential (main process only)
  → control: /dsh-ide/{hello,render,routes,apps,launch,ide/inbox,ide/result}
  → data: Origin → Host /api, /assets, mux (no /dsh-ide/web loopback)
```

<details>
<summary>Control route → EditorPeer method map</summary>

| Former Door route | Final | Transport |
|---|---|---|
| `/dsh-ide/hello` | EditorPeer **hello** | control HTTP (editor auth) |
| `/dsh-ide/render` | EditorPeer **render** (`readResource`) | control HTTP |
| `/dsh-ide/routes` | EditorPeer **routes** | control HTTP |
| `/dsh-ide/apps` | EditorPeer **apps** | control HTTP |
| `/dsh-ide/launch` | EditorPeer **launch** → L2 `start` | control HTTP |
| `/dsh-ide/ide/inbox` | EditorPeer **inbox.take** | control HTTP |
| `/dsh-ide/ide/result` | EditorPeer **inbox.complete** | control HTTP |
| `/dsh-ide/api/*` | Retired → Host `/api/*` | Origin direct + editor credential |
| `/dsh-ide/asset/*` | Retired → Host `/assets` | Origin direct |
| `/dsh-ide/web/*` | Retired (no loopback double-forward) | Origin direct |
| `/dsh-ide/ws` | Retired → `/api/remote.mux` | Origin direct upgrade |

</details>

## Discovery and credentials

Ticketless product endpoint at `$DSH_HOME/dsh-ide-endpoint.json`:

```json
{
  "version": 2,
  "host": "127.0.0.1",
  "port": 63982,
  "peerId": "…",
  "authScheme": "DshEditor",
  "renderPath": "/dsh-ide/render",
  "apiBase": "/api",
  "assetBase": "/assets",
  "wsPath": "/api/remote.mux",
  "pid": 12345,
  "idePid": 67890
}
```

Editor credential at `$DSH_HOME/dsh-ide-editor-credential.json` (`{ credential, peerId }`) is read only by the IDE main process; the renderer never sees it. Plugin unload / host exit kills the IDE process tree and removes both files.

The EditorPeer is a trusted local surface: `peer/editor-access.mjs` registers the `editor` remote-access policy from the live Typert endpoints and current Session/Workspace identities, so the IDE main process can use the same `/api` Remote surface as the owner without borrowing an owner peer or exposing the credential to the renderer.

## Process lifecycle

L2 starts the IDE with `DSH_PARENT_PID=<HarnessPid>`, `VSCODE_DEV=1` (source `out/` tree), and `--dsh-parent-pid=<HarnessPid>`. Two independent guards: the Host kills the tracked IDE tree on exit (`launch/lifecycle.mjs`), and `src/vs/platform/dsh/electron-main/dshParentLifecycle.ts` exits when the parent is gone.

## Borrowing

All Desktop-borrowed resources live under `launch/borrow/`. `installPrepare` runs during plugin apply and writes the manifest to `%LOCALAPPDATA%/dsh-ide/borrow-manifest.json`; the click path never materializes. A failed hardlink is an explicit error — there is no copy downgrade.

## Quality gates

```powershell
pnpm run dsh:probe-plugin   # 31 offline probes
pnpm run dsh:build-plugin   # manifest + probes + packed artifact
pnpm run dsh:quality        # plugin probes + compose-shell contract/resize
```

Live probes need an active Host / IDE: `node scripts/probe-bridge.mjs`, `node scripts/probe-apps.test.mjs`, `node scripts/probe-launch-focus.test.mjs`.

## Boundaries and limitations

- No code-level `import 'electron'` replacement: the plugin owns **launch time**, not the IDE runtime.
- Never edits DSH's `resources/app.asar`.
- A second menu click focuses via the IDE single-instance lock; no second instance.
- L3 is EditorPeer only (Scheme D/δ). Door reverse proxy, owner-borrow bridge, endpoint tickets, and `/web` loopback are retired.
- The IDE must be compiled already (`out/main.js`, `out/cli.js`); running an uncompiled checkout is an explicit install error.
