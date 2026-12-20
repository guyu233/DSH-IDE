# dsh-ide

> **状态（2026-12-20）**：Host 模块已完成 H1–H27 全量重写（方案 [`docs/archive/host-rewrite/18-Host模块全量重写优化方案.md`](../../docs/archive/host-rewrite/18-Host模块全量重写优化方案.md)，记录 [`19-Host模块全量重写记录.md`](../../docs/archive/host-rewrite/19-Host模块全量重写记录.md)，波 0–波 4 全过闸）。Workbench 重写阶段 0 与波 0–波 5 已完成并全绿（记录见 [`22-Workbench模块全量重写记录.md`](../../docs/archive/workbench-rewrite/22-Workbench模块全量重写记录.md)；波 3/4 已提交 `e3947393`；长期契约见 [`docs/architecture/04-Workbench契约基线.md`](../../docs/architecture/04-Workbench契约基线.md)；真机手动验收 open）。当前进入**整体优化**：[`docs/方案/23-整体优化方案.md`](../../docs/方案/23-整体优化方案.md) / [`24-整体优化记录.md`](../../docs/方案/24-整体优化记录.md)。当前磁盘分层与门禁矩阵以 [`LAYERS.md`](./LAYERS.md) 和 `src/` 实际目录为准；下方历史段落中旧路径/旧分层图（如有）仅作沿革参考。

**DSH-IDE** is DSH's editor product, delivered as this Host plugin. It adds **Editor / 编辑器** to a Session's Session, Session-header, and Workspace menus: open or focus the DSH-IDE window for the selected folder. No workspace directory means the menu item stays hidden; a second click reuses the existing window. The plugin mounts a Host **EditorPeer** session, supplies IDE capabilities to DSH (**one HOST-TOOL `scm_status` via Host git; the fixed 11-name IDE-CAP set stays in inbox/capability handlers and never enters the shared tools registry — R8 / IDE-DEF-34 coexistence**), and cleans up the IDE process tree when DSH exits.

**DSH-IDE** 是 DSH 的编辑器产品，以本 Host 插件交付。它在会话、会话标题和 Workspace 菜单加入 **Editor / 编辑器**：按所选目录打开或聚焦 DSH-IDE 窗口。没有工作目录时不显示入口，再次点击复用已有窗口。插件挂载 Host **EditorPeer**，向 DSH 补给编辑器能力（**一个 HOST-TOOL `scm_status` 由 Host git 提供；固定闭集 11 项 IDE-CAP 名称只留在 inbox/能力处理器，不进入共享 tools 注册表——R8 / IDE-DEF-34 共存**），并在 DSH 退出时清理 IDE 进程树。

## What you get

| Surface | Behavior |
|---|---|
| Session / Session header / Workspace menus | **Editor / 编辑器** opens the selected directory (Desktop only; hidden inside DSH-IDE); focus-only when the folder is already live |
| Host side | `EditorPeer` session, editor remote-access policy, ticketless discovery, apply-time install, process-tree teardown |
| Model tools | `scm_status` only (`deferLoading: true`) is a HOST-TOOL from Host git; no IDE presence gate. The fixed 11-name IDE-CAP set is on-demand inbox/capability handlers, never registered as Host tools (R8 / IDE-DEF-34) |
| Automatic context | Active file, cursor, open editors, and folders in `systemPrompt.context`; post-edit format + Problems (inbox, not tools) |
| Explicit attach | Reference Chip + Quote via `addReferences` / `addFileReference` / `attachSelection` / `insertQuote` (+ `ensureAttachReady`, Surface Ready warm); `#L` in mention + label lines; plain `compose` only as text fallback |
| Editor AI | `__DSH_IDE__.complete` (`ctx.llm`; `kind` = `tab` \| `inlineEdit` settings slots; accumulated `onDelta`) for Tab (early settle) / Inline+Fix PeekDiff / terminal NL — **code landed · Host sync + CU open** |
| Human handoff (IDE shell) | `__DSH_IDE__.runCommand` → `dsh.ide.openFile` / `showDiff` / `newTerminal`; chip/blue links open stock Editor (`#L` / label lines) — **not** Rightbar Files / Terminal / documentpreview / changes-review |

Docs hub: [`docs/README.md`](../../docs/README.md). Capability ledger (historical archive; reconciliation into current docs pending): [`DSH-IDE-给DSH补充能力.md`](../../docs/archive/workbench-pre-rewrite/DSH-IDE-给DSH补充能力.md) §2. Host rewrite plan/record (archived): [`18`](../../docs/archive/host-rewrite/18-Host模块全量重写优化方案.md) / [`19`](../../docs/archive/host-rewrite/19-Host模块全量重写记录.md). Layers: [`LAYERS.md`](./LAYERS.md).

## Coexistence / product baseline (§0.0)

**产品底线与产品秉持（原控制面契约 §0.0 口径；现行索引见 [`docs/README.md`](../../docs/README.md)）：** DSH-IDE 与 Desktop **共用同一 Host / Agent 后端**（无第二 harness）。装载本插件后，下列三条**必须同时成立**：

| # | 面 | 必须 |
|---|---|---|
| **B1** | Desktop DSH | 独立 Desktop 窗口正常（含 IDE 已打开时发消息 / 跑工具） |
| **B2** | 同 profile 第三方插件 | better-sidebar / archive 等 sibling 正常；不改其 patch / 磁盘树 |
| **B3** | IDE 内嵌 DSH | CanvasHost Sessions / Conversation / Settings 用同一后端正常 |

**产品秉持（与底线同级）：** 对 DSH 本体与其他插件**无伤**；高性能；低占用；体积小；操作舒适；**token / 上下文占用小**（短事实自动上下文；Problems 按需；禁默认灌全文/全量诊断；IDE-CAP 不进共享 Host tools）。质量/真机验收口径见 [`docs/方案/23-整体优化方案.md`](../../docs/方案/23-整体优化方案.md) §5 与 [`docs/README.md`](../../docs/README.md)。

**安装可移植（契约 §0.0 P1–P4 · 硬约束）：** 本插件**不得**耦合开发者本机工作树。他人在干净机器上仅用 `dsh-ide-*.tgz`（或 Plugins → Add plugin）安装后须能正常启用与主路径使用；**禁止**把「profile `node_modules/dsh-ide` → 本仓 SymbolicLink」或「`cordis.patch.yml` 手写开发机 `appDir`（如 `<repo-root>`）」当作产品安装前提。

**WI-042 包内携带（已落地）：** **开箱即用**——干净机只需：①安装 DeepSeek Harness；②在 Harness 里装本插件编译产物 `dsh-ide-*.tgz`。不必再下 IDE、不必 clone、不必手写 `appDir`。tgz **内含** IDE app（包内 `app/`）。压体积：**Harness 借用优先**——凡 Harness 已自带且借用仍满足 §0.0 隔离的运行时/资源，**优先借、禁止再打一份**；**不限于 Electron**（Electron / ripgrep / node-pty / primary-runtime 等见 `launch/borrow/`）。另须持续精简 `out/` / PEEL / `dsh:size` 回归。**WI-012 已关（2026-12-12）**：profile 用 tgz 实装 + `config: {}`（无手写 checkout `appDir`）。详见契约 §0.0 · [`known-issues` 归档 WI-042 / WI-012](../../docs/archive/workbench-pre-rewrite/known-issues.md)（均已关；历史归档）。

实施前对照 **DSH 官方源码与文档** + 本仓权威链。本插件是加性面：

| Rule | Behavior |
|---|---|
| Bundle patch | `cordis.patch.yml` only **inserts** `dsh-ide` — never remove/disable other rows |
| Disk | Never rewrite other packages under the profile `node_modules` tree |
| Install portability | Ship/install from packed tgz (or Plugins equivalent); no required checkout symlink; no developer-machine absolute `appDir` in default config |
| Host peers | Wire remaining Host peers (e.g. `@deepseek-ai/dsh-subprocess`) only under **this** plugin's `node_modules` |
| Client surface | Menus / icons / locale stay namespaced `dsh-ide.*` |
| Lifecycle | Instance-isolated apply/dispose; reversible unload; scrub Host env before spawning IDE |
| Faults | Plugin errors dispose **this** scope (`reportPluginFault`); they must not crash Host and take other plugins down |
| Shared Agent | 不得因 IDE presence 把 `ide_*` 挂进共享 tools 注册表；工具回合不得 await IDE inbox 阻塞 Desktop（**IDE-DEF-34**） |
| Desktop path | Without `__DSH_IDE__`, Desktop multi-workspace / Files / Terminal / AppFrame stay unchanged |

Other plugins stay independently versioned against the Desktop Host line. dsh-ide does not patch them to “make them work.”

Probes: `probe-plugin-coexistence` · `probe-host-isolation` · `probe-desktop-ide-coexistence`（均纳入 `pnpm run dsh:probe-plugin`）。

## Versioning

`dsh-ide` uses its own version line (`1.0.0-dev.N`), independent of the DSH runtime
(`0.3.0-rc.4`). The compatible DSH range is declared only in `engines.dsh`
(`^0.3.0-rc.4`) and `peerDependencies`; a plugin version never implies a DSH
release. In-tree client is pinned to tag `dsh-v0.3.0-rc.4` (see
[`dsh/client/SOURCE.md`](../../dsh/client/SOURCE.md)).

## Requirements and install

- DeepSeek Harness Desktop with the official `connection.createPeer` and `authentication.register` APIs. The plugin mounts an editor Peer through those APIs; no Host factory is mutated, no owner peer is borrowed, and no fallback is silent. The provider registration is withdrawn on unload.
- A compiled DSH-IDE application shipped **inside** the plugin tgz as `app/` (`package.json` + `out/main.js` + `out/cli.js`; WI-042 包内携带). Prefer borrowing what DeepSeek Harness already ships (**not only Electron**); do not duplicate Harness-provided runtimes/resources in the tgz.
- Install the bundle from **Plugins → Add plugin** (local directory or packed tarball), or with `plugin_manager` in a Creator session.

```powershell
# Repository quality gate and installable artifact
pnpm run dsh:probe-plugin
pnpm run dsh:build-plugin
```

`dsh:build-plugin` validates the DSH manifest/exports/locales/detail/icon/publish list, runs the offline probes, then writes `packages/host/dist/dsh-ide-<version>.tgz` with `SHA256SUMS.txt`.

Current packed/unpacked bytes and file count: run `pnpm run dsh:size`; the single authoritative line is the emitted `packed … (… B) / unpacked … (… B) / … files`. This README does not hardcode a historical artifact size.

### `dsh.client.inject` semantics

`dsh.client.inject` is **informational package-name dependency metadata**（官方 `DshClientManifest`：*Informational package-name dependencies, not Cordis service injection*），不是 Cordis service 注入。列出的 10 项均为 `@deepseek-ai/dsh-*` 源码包名；它们不需要出现在 profile 的 `pnpm-lock.yaml`/`node_modules`——IDE 侧的 `dsh/client/*/lib` 是 in-tree 构建产物。

On plugin apply / install-prepare, `launch/host-peers.mjs` reads `peerDependencies` (e.g. `@deepseek-ai/dsh-subprocess`), probes them under the live Desktop install using **relative** segments (`resources/app.asar[/unpacked]/dsh/node_modules/...` via `discoverDsh` / `process.resourcesPath`), then connects each package into this plugin's `node_modules/`: real dirs get a relative symlink/junction; asar packages get a tiny ESM re-export shim (relative import when same volume; probed `file://` when cross-drive) so transitive Host deps keep resolving inside `dsh/node_modules`. No hardcoded Desktop install path. `agent/tools.js` now contains only the `scm_status` HOST-TOOL (Host git, no IDE presence); IDE-CAP names stay in inbox/capability handlers and `attach.mjs` does not mount Host tools.

`config.mjs` is imported by the Host **before** `apply()` can wire peers. It therefore resolves `@deepseek-ai/schemastery` through `shared/host-package.mjs`: bare specifier first, then the Desktop install’s own package (`DSH_DESKTOP_DSH_DIR` / `process.resourcesPath` / `process.execPath` / `LOCALAPPDATA`). This is the same bootstrap fallback the installed `dsh-update-checker` plugin uses; `probe-config-cold-start` pins a profile that has the plugin but no hoisted peer. Resolution order: bare specifier → Desktop install (asar/unpacked) → installed profile (real directory); the profile step is what makes a plain-Node import measurable.

## Configuration

The bundle row exposes one validated field (`config.mjs`, rendered by the Plugins page and stored in the profile patch):

| Field | Default | Meaning |
|---|---|---|
| `appDir` | auto | Absolute compiled app directory. **Product default: omit**（**WI-042 包内携带**：解析到已安装插件包内的 IDE app；运行时 **Harness 借用优先**）。`DSH_IDE_APP_DIR` / checkout 仅开发或应急旁路，**不得**作为可分发默认（契约 §0.0 P2）。Must contain `package.json` and `out/main.js`. |

Readiness is stamped at plugin apply time: `%LOCALAPPDATA%/dsh-ide/ready-stamp.json`. Changing the Desktop version/root or losing `out/cli.js` invalidates the stamp; `start` fails with reload guidance instead of materializing on the click path, and re-enabling the plugin runs the install again.

### Startup window (`Settings → DSH-IDE`)

The DSH-IDE settings section carries the user-facing startup policy. It is the
only place a user chooses it; `launch/startup-window.mjs` is the only place it is
decided, so `GET/POST /dsh-ide/startup` plus `resolveStartupLaunch()` stay one wire.

| Target | Startup behavior |
|---|---|
| `ide` | Always open DSH-IDE, restoring the window you last used (not every window from the previous session). |
| `desktop` | Open the DeepSeek Harness window only; never auto-open the IDE. **Shipped default.** |
| `last` | Cursor's *Last Used Windows*: re-open the IDE only when you were in it when Harness exited. |

State lives in `%LOCALAPPDATA%/dsh-ide/startup-window.json` (`target`, `lastSurface`).
`lastSurface` is the surface left in use, not "the window that closed last":
closing the editor mid-session leaves the Harness window, so it records `desktop`;
quitting with the editor open records `ide`. Two reporters, one fact — the IDE
itself posts `ide.surface.closed` (macOS keeps the app alive after its last
window), and the Host's process-exit watcher covers platforms where the IDE quits
with its last window.

### Editor restore intent (`--dsh-restore-windows`)

The launcher never picks windows; it speaks an intent to the editor's window
layer (`getRestoreWindowsSetting` in `windowsMainService.ts`, validated by
`platform/dsh/electron-main/dshWindowRestore.ts`). Precedence there:

1. an explicit `window.restoreWindows` in editor settings — user intent, never overridden
2. the launcher intent (`--dsh-restore-windows=one` for `ide` / `last`)
3. stock default (`all`)

## Architecture

Host 重写（H1–H27）后的当前磁盘布局与禁止矩阵以 [`LAYERS.md`](./LAYERS.md) 为唯一真源（与 `probe-kernel-boundary` 同源）：

```text
src/index.ts, src/config.ts     assembly / validated plugin Config
src/adapters/
  runtime/                      OS leaves, launch/borrow/ready-stamp, process registry/sampler/control, install
  dsh-channel/                  EditorPeer control, inbox, process report, editor-ai store, agent tools, auto-context, attach
  bridge/                       C2 IDE command-bus adapter
  native/                       Rust NAPI loader + native gate + vendored windows-process-tree adapter
src/kernel/
  ports.ts                      typed port contracts (single source)
  lifecycle/ process/ config/ capability/ bridge/   kernel modules
src/shared/                     trace, host-safe faults, Host-package fallback, dsh-home
catalog/src/ + scripts/build-catalog-client.mjs   L1 product entry -> generated catalog/client.js (not in Git)
native/                         Rust crate + vendored prebuilt (windows-process-tree); .node not in Git
scripts/                        offline probes + catalog build/verify + package prepack checks
```

Governance for decisions is in [`docs/笔记/重写决策台账.md`](../../docs/笔记/重写决策台账.md); Host rewrite plan/record (archived) are [`18`](../../docs/archive/host-rewrite/18-Host模块全量重写优化方案.md) / [`19`](../../docs/archive/host-rewrite/19-Host模块全量重写记录.md); current optimization plan is [`23`](../../docs/方案/23-整体优化方案.md). Historical L1–L4 naming (`Catalog → Launch → Peer → Agent`) is superseded by the disk-layer matrix in `LAYERS.md`; do not infer current file paths from the old tree.

## Runtime path

```
plugin apply
  → ensureHostPeers (peerDependencies → plugin node_modules) + launch.install → discoverDsh + materializeBorrow(full) + ready-stamp.json
  → connection.createPeer + authentication.register → endpoint.json + editor-credential.json

menu / IDE launch
  → POST /dsh-ide/launch  { app: "dsh-ide", path?, focus? }
  → EditorPeer control surface (auth required; editor credential or page owner)
  → launch.start → await installInFlight → assertReadyStamp → stamp-only CLI
  → POST /dsh-ide/startup { target } ← Settings → DSH-IDE (single policy writer)

IDE main process (DshLink / DshOrigin)
  → discovery + credential (main process only)
  → control: /dsh-ide/{hello,render,routes,apps,launch,startup,ide/inbox,ide/result,ide/notify}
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
| `/dsh-ide/startup` | EditorPeer **startup** policy read/write | control HTTP |
| `/dsh-ide/ide/inbox` | EditorPeer **inbox.take** | control HTTP |
| `/dsh-ide/ide/result` | EditorPeer **inbox.complete** | control HTTP |
| `/dsh-ide/ide/notify` | EditorPeer **inbox.notify** (fire-and-forget) | control HTTP |
| `/dsh-ide/api/*` | Retired → Host `/api/*` | Origin direct + editor credential |
| `/dsh-ide/asset/*` | Retired → Host `/assets` | Origin direct |
| `/dsh-ide/web/*` | Retired (no loopback double-forward) | Origin direct |
| `/dsh-ide/ws` | Retired → `/api/remote.mux` | Origin direct upgrade |

</details>

Control-surface error vocabulary (all routes, stable codes):

| Status | When |
|---|---|
| `401` | Missing/invalid `Authorization: DshEditor <credential>` (no query credentials) |
| `403` | Authenticated but not editor/owner for launch/startup; `code: "forbidden"` |
| `405` | Wrong method (launch/apps POST/GET only; hello/render/routes GET/HEAD only; inbox/result/notify method gates) |
| `409` | Concurrent `/dsh-ide/launch`; `code: "launch-busy"` |
| `415` | Non-JSON `Content-Type` on launch/startup/result/notify; `code: "unsupported-media-type"` |
| `413` | Body over the route ceiling (4 MiB control JSON, 64 KiB open); `code: "payload-too-large"` |
| `400` / `404` | Bad body / unknown app / relative or missing directory; `code: "bad-request"` / `"not-found"` |

`GET /dsh-ide/ide/inbox?timeoutMs=<ms>` accepts `1000..55000`; out-of-range values fall back to the 25 s default. The route is `GET` only.

`GET /dsh-ide/hello` returns
`{ ok, version, appDir, autoLaunch, startup: { target, launchIde, source }, state: { phase, at, reason, pid, error, installOk }, port, renderPath, apiBase, wsPath }`.
`autoLaunch` is a wire alias of `startup.launchIde`, .

Post-edit diagnostics above 6,000 characters spill through the Host `spillStore`; when unavailable the text is truncated with an explicit marker.

## Discovery and credentials

Ticketless product endpoint at `$DSH_HOME/dsh-ide-endpoint.json`:

```json
{
  "version": 2,
  "host": "127.0.0.1",
  "port": 63982,
  "peerId": "…",
  "instanceId": "…",
  "authScheme": "DshEditor",
  "renderPath": "/dsh-ide/render",
  "apiBase": "/api",
  "assetBase": "/assets",
  "wsPath": "/api/remote.mux",
  "borrowManifest": "…\\borrow-manifest.json",
  "updatedAt": "2026-12-10T06:22:50.249Z",
  "pid": 12345,
  "idePid": 67890
}
```

Editor credential at `$DSH_HOME/dsh-ide-editor-credential.json`
(`{ version, authScheme, credential, peerId, instanceId, updatedAt }`) is read
only by the IDE main process; the renderer never sees it. Plugin unload / host
exit kills the IDE process tree and removes both files. Both files carry
`instanceId`: an unloading instance only clears a file whose generation
matches, so an overlapping HMR instance cannot delete a newer one (probe:
`probe-discovery-instance`).

The EditorPeer is a trusted local surface: `peer/editor-access.mjs` registers the `editor` remote-access policy from the live Typert endpoints and current Session/Workspace identities, so the IDE main process can use the same `/api` Remote surface as the owner without borrowing an owner peer or exposing the credential to the renderer.

## Process lifecycle

L2 starts the IDE with `DSH_PARENT_PID=<HarnessPid>`, `VSCODE_DEV=1` (source `out/` tree), and `--dsh-parent-pid=<HarnessPid>`. Two independent guards: the Host kills the tracked IDE tree on exit (`launch/lifecycle.mjs`), and `src/vs/platform/dsh/electron-main/dshParentLifecycle.ts` exits when the parent is gone.

A `webServer`/`connection` flap re-runs the L3 inject scope: that generation’s routes, discovery files and EditorPeer are withdrawn and re-registered, while the Launch controller (install, IDE process, exit hooks) stays owned by the outer plugin scope. Plugin unload tears both down.

## Borrowing

All Desktop-borrowed resources live under `launch/borrow/`. `installPrepare` runs during plugin apply and writes the manifest to `%LOCALAPPDATA%/dsh-ide/borrow-manifest.json`; the click path never materializes.

Linking policy, by filesystem capability rather than by hope:

| Source → target | Action | Notes |
|---|---|---|
| same volume | `hardlink` | zero extra disk, updates follow the Desktop install |
| different volume (`EXDEV`) | `copy` | Windows cannot hardlink across volumes; the copy inherits the source mtime and is recorded as `action: "copy"` in the manifest/adapter state. A later run reuses it while size **and** mtime still match the source |
| any other link error (permissions, missing source, IO) | explicit failure | never silently copied |

The cross-volume fallback is deliberate: Host on `C:` with the checkout on `D:` is an ordinary layout, and refusing it made `installPrepare` fail on every apply. It is covered by `scripts/probe-borrow-cross-volume.test.mjs` against two real volumes.

## Quality gates

```powershell
pnpm run dsh:probe-plugin   # offline probes (skips 4 live/CDP opt-ins)
pnpm run dsh:build-plugin   # manifest + probes + packed artifact
pnpm run dsh:quality        # plugin probes + shell contract/regression (R-18)
```

Live probes need Host / IDE: `node packages/host/scripts/probe-bridge.mjs`, `node packages/host/scripts/probe-apps.test.mjs`, `node packages/host/scripts/probe-launch-focus.test.mjs`, `node packages/host/scripts/probe-ide-cdp-blank.mjs`.

## Boundaries and limitations

- No code-level `import 'electron'` replacement: the plugin owns **launch time**, not the IDE runtime.
- Never edits DSH's `resources/app.asar`.
- A second menu click focuses via the IDE single-instance lock; no second instance.
- L3 is EditorPeer only (Scheme D/δ). Door reverse proxy, owner-borrow bridge, endpoint tickets, and `/web` loopback are retired.
- The IDE must be compiled already (`out/main.js`, `out/cli.js`); running an uncompiled checkout is an explicit install error.
- Human `runCommand` / stock Editor·Terminal·Diff ownership is the **IDE shell** (control-plane §0), not L4 Agent. Do not revive Rightbar file surfaces inside DSH-IDE.

## Product shape and change map (moved from docs/DETAIL.md)

# DSH-IDE (Editor)
DSH’s editor product, shipped as this Host plugin.
## Shape
- **Editor** in Session / Session-header / Workspace menus opens or focuses the DSH-IDE window for the selected folder.
- The IDE shell owns Explorer, Editor, Terminal, Diff, and Integrated Browser. DSH owns sessions, models, tools, approvals, and conversation UI.
- **One window = one opened folder** (Cursor IDE shape): the sessions sidebar shows only that folder’s sessions; change roots via IDE Open Folder, not Add workspace.
- Chat blue links / `@file` / turn change cards open the IDE editor or Diff — **not** a Rightbar Files / Terminal / document-preview surface.
## How each part works
| Surface | Path |
|---|---|
| Connection | Host `EditorPeer` + ticketless endpoint; credentials stay in the IDE main process |
| Workspace identity | `folders[0]` → `setWorkspace` / `getWorkspace`; sidebar projection per contract §0.1 |
| Inbox capabilities | `ide.context` / `ide.diagnostics` / `ide.openFile` / `ide.showDiff` / `ide.buffers` / `ide.format` / `ide.testFailures` / `ide.searchView` / `ide.scmStatus` / `ide.terminalTail` — thin capability handlers |
| Human open | `__DSH_IDE__.runCommand` → `dsh.ide.openFile` / `showDiff` / `newTerminal` |
| Explicit attach | Chip + Quote (`addReferences` / `attachSelection` / `insertQuote` / `ensureAttachReady` + `#L`); `compose` text fallback |
| Model tools (M4) | `scm_status` only — `deferLoading: true`; registered as a HOST-TOOL from Host `git` with no IDE presence gate. The fixed 11-name IDE-CAP set (`ide.context` / `ide.diagnostics` / `ide.openFile` / `ide.showDiff` / `ide.buffers` / `ide.format` / `ide.testFailures` / `ide.searchView` / `ide.scmStatus` / `ide.terminalTail` / `ide.bus`) stays inbox/capability handlers and never enters `tools.register` (R8) |
| Editor AI | `complete` + `/dsh-ide/editor-ai` slots → Tab / Inline PeekDiff / Fix / terminal NL |
| Plugin layers | catalog → launch → peer → agent (see [LAYERS.md](./LAYERS.md)) |
Authoritative shape: [`docs/README.md`](../../docs/README.md) / [`docs/architecture/04-Workbench契约基线.md`](../../docs/architecture/04-Workbench契约基线.md)（原 21 号）; Workbench rewrite plan/record archived: [`20`](../../docs/archive/workbench-rewrite/20-Workbench模块全量重写方案.md) / [`22`](../../docs/archive/workbench-rewrite/22-Workbench模块全量重写记录.md); historical pre-rewrite truths are archived: [`形态重构`](../../docs/archive/workbench-pre-rewrite/DSH-IDE-形态重构-Cursor对齐.md) (M0–M6), [`编辑器耦合`](../../docs/archive/workbench-pre-rewrite/DSH-IDE-编辑器耦合.md) (§8 G table; G13 closed).

## 产品形态与改动地图（自 docs/DETAIL.zh.md 迁入）

# DSH-IDE（编辑器）
DSH 的编辑器产品，以本 Host 插件交付。
## 做成什么样
- 从会话 / 会话标题 / Workspace 菜单打开 **编辑器**，按所选目录冷启或聚焦已有窗口。
- IDE 壳拥有 Explorer、编辑器、终端、Diff、内置 Browser；DSH 拥有会话、模型、工具、审批与对话 UI。
- **一窗一个打开的文件夹**（对齐 Cursor IDE）：会话侧栏只显示该文件夹下的 Sessions；换根靠 IDE Open Folder，不靠侧栏 Add workspace。
- 对话里点蓝字 / `@file` / 回合变更 → 打开 IDE 编辑器或 Diff，**不**再往 Rightbar 塞文件树、终端或文档预览。
## 每一处怎么做
| 面 | 做法 |
|---|---|
| 连接 | Host `EditorPeer` + 无票 endpoint；凭据只在 IDE 主进程 |
| 工作区身份 | `folders[0]` → `setWorkspace` / `getWorkspace`；侧栏投影见契约 §0.1 |
| 收件箱能力 | `ide.context` / `ide.diagnostics` / `ide.openFile` / `ide.showDiff` / `ide.buffers` / `ide.format` / `ide.testFailures` / `ide.searchView` / `ide.scmStatus` / `ide.terminalTail` — 薄能力处理器 |
| 人机打开 | `__DSH_IDE__.runCommand` → `dsh.ide.openFile` / `showDiff` / `newTerminal` |
| 显式附加 | Chip + Quote（`addReferences` / `attachSelection` / `insertQuote` / `ensureAttachReady` + `#L`）；`compose` 仅文本兜底 |
| 模型 tool（M4） | 仅 `scm_status` — `deferLoading: true`；由 Host `git` 提供，作为 HOST-TOOL 注册且无 IDE presence 闸。六项 IDE-CAP 名称仍走 inbox/能力处理器（`ide.diagnostics` / `ide.buffers` / `ide.showDiff` / `ide.testFailures` / `ide.searchView` / `ide.terminalTail`），不进入 `tools.register`（R8） |
| 编辑器 AI | `complete` + `/dsh-ide/editor-ai` 两槽 → Tab / Inline PeekDiff / Fix / 终端 NL（代码已落 · CU 未关） |
| 插件分层 | catalog → launch → peer → agent（见 [LAYERS.md](./LAYERS.md)） |
权威边界见 [`docs/README.md`](../../docs/README.md)；形态/耦合历史真源见归档 [`形态重构`](../../docs/archive/workbench-pre-rewrite/DSH-IDE-形态重构-Cursor对齐.md) 与 [`编辑器耦合`](../../docs/archive/workbench-pre-rewrite/DSH-IDE-编辑器耦合.md)（逐条对账登记于 20 号方案 §4.1）。
