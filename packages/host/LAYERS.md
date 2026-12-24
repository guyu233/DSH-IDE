# packages/host layers

Stable disk map for the Host Module (`packages/host`). **Do not merge layers.** Boundaries are hard; contents inside a layer may grow or shrink.

This file and the mechanical gate `packages/host/scripts/probe-kernel-boundary.test.mjs` are the same specification: the probe's layer table / allow-deny matrix is the source of truth and this document mirrors it. **Spec change gate:** changing a layer directory, an allowed edge, the kernel builtin whitelist, or a kernel banned token requires updating the probe table and this file in the same change — the probe runs in `dsh:probe-plugin` / `dsh:quality` and fails on any drift or cycle.

## Disk map (current)

```text
packages/host/
├─ src/
│  ├─ index.ts                assembly root (C): apply() wires runtime → kernel → bridge → dsh-channel
│  ├─ config.ts               validated plugin Config (CFG; only imports shared/host-package.ts)
│  ├─ adapters/
│  │  ├─ runtime/             AR — OS leaves: app-dir, install-prepare, ready-stamp, host-peers,
│  │  │                       launch, spawn-windows, scrub-env, startup-store, process-control,
│  │  │                       process-sampler, borrow/{catalog,discover,electron,fs,manifest,materialize,paths,shims,system-path}
│  │  ├─ dsh-channel/         AC — EditorPeer control surface (session, attach, bridge, endpoint,
│  │  │                       http, json-body, open-routes, open-path, startup-routes, editor-ai-*,
│  │  │                       editor-access, editor-session, agent-tools, agent-attach, auto-context,
│  │  │                       credential, paths, body, when-port)
│  │  ├─ bridge/              AB — C2 IDE Command Bus adapter (command-bus: deliveryFromInbox)
│  │  └─ native/              AN — Rust NAPI loader + native gate + R3 control / C observation surface
│  ├─ kernel/                 K — pure kernel, injected ports only
│  │  ├─ ports.ts             port types (single truth, 0 any)
│  │  ├─ errors.ts            DshIdeError (typed error with code)
│  │  ├─ create.ts            kernel composition (lifecycle + inbox)
│  │  ├─ lifecycle/           controller (H25 phase state machine), open-ide, shutdown-sequence
│  │  ├─ process/             registry, manifest, ledger, ownership
│  │  ├─ config/              authority, startup-policy
│  │  ├─ capability/          inbox (H19 state machine), policy
│  │  └─ bridge/              bus (C2 envelope), command-registry
│  └─ shared/                 S — non-business helpers: trace, host-safe, host-package, asar, dsh-home
├─ dist/                      build output (esbuild 0.27.2; not in git)
├─ catalog/                   L1 product entry in DSH pages: src/*.ts → esbuild → client.js (generated, not in git) + locale/
├─ native/                    Rust crate dsh-ide-native (napi-rs 3.x: sampler/discover/control)
│                             + packages/win32-x64-msvc platform package + vendor/windows-process-tree 0.8.0
├─ scripts/                   build-host, build-catalog-client, build-plugin + probes (host offline line)
├─ app/                       staged IDE application (bundled in the product tgz)
├─ docs/                      plugin detail document + preview image
└─ LAYERS.md                  this file (shipped in the tgz)
```

## Layer matrix (same table as probe-kernel-boundary)

| From → To | K | AR | AN | AC | AB | S | C | CFG |
|---|---|---|---|---|---|---|---|---|
| **K** kernel | same layer | no | no | no | no | only `shared/trace.ts`, `shared/host-safe.ts` | no | no |
| **AR** adapters/runtime | yes | same | yes | no | no | yes | no | no |
| **AN** adapters/native | yes | no | same | no | no | yes | no | no |
| **AC** adapters/dsh-channel | yes | no | no | same | only `AC_TO_AB_EDGE` (`session.ts` → `adapters/bridge/command-bus.ts`) | yes | no | no |
| **AB** adapters/bridge | yes | no | no | no | same | only `shared/host-package.ts`, `shared/trace.ts` | no | no |
| **S** shared | no (S → anything is false) | no | no | no | no | same | no | no |
| **C** index.ts | yes | yes | yes | yes | yes | yes | same | same |
| **CFG** config.ts | no | no | no | no | no | only `shared/host-package.ts` | no | same |

Kernel-only rules enforced by the probe:
- non-relative imports: only `node:crypto` (whitelist); no `electron`, no `.node` import, no `@deepseek-ai/*` (comments stripped before scanning);
- banned API tokens in kernel code: `importHostPackage`, `createPeer`, `authentication.register`, `webServer`, `child_process`, `spawnSync`, `execFile`, `process.kill`, `taskkill`, `ctx.inject`, `ctx.effect`, `process.once`;
- five kernel dirs must exist and be non-empty: `lifecycle`, `process`, `config`, `capability`, `bridge`;
- the whole relative import graph must have 0 cycles.

## Host isolation

Plugin faults must never crash Desktop Host. Use `shared/host-safe.ts` (`reportPluginFault` / `hostSafeCallback` / `hostSafePromise`). Sync throw from `apply`/inject = Cordis enable failure only. Never `queueMicrotask(throw)` or unhandled async rejections.

## Coexistence / product baseline (contract §0.0)

DSH-IDE and Desktop share one Host backend. After install, **(B1)** Desktop DSH, **(B2)** sibling plugins, and **(B3)** DSH inside DSH-IDE must all keep working. Additive only — never remove/disable siblings, never rewrite their `node_modules`, never plant Host cores into the profile root. Menus/slots stay `dsh-ide.*`. **Desktop ⊥ IDE (IDE-DEF-34):** shared Host Agent must not presence-mount `ide_*` onto the global tools registry; auto-context must not await inbox on tool turns. Probes: `probe-plugin-coexistence` · `probe-host-isolation` · `probe-desktop-ide-coexistence`.

## Load order

`dist/index.js` statically re-exports `config.js`. The Host imports the bundle before `apply()` runs, so `config.js` resolves `@deepseek-ai/schemastery` through `shared/host-package.ts` (bare specifier → Desktop install fallback), not through install-time wiring. `ensureHostPeers` then runs inside `apply()` and connects the remaining peers (`@deepseek-ai/dsh-subprocess`) before any lazy `dsh-channel` module is loaded. Install-only borrow machinery (`borrow/materialize.ts` + catalog/electron/shims) loads on demand and must stay out of the apply-time closure. Pinned by `probe-boundary-closure` and `probe-config-cold-start`.

## Unload contract

Everything the plugin adds to Host-owned objects is withdrawn on dispose — `connection` mutations (EditorPeer contract, auth elevation, shared-fetch wrapper), process exit hooks, session routes, access policy, systemPrompt context and discovery files. A `webServer`/`connection` flap only re-runs the inject scope: it withdraws that generation's routes/discovery/peer but **must not** dispose the Launch controller (owned by the outer plugin scope, wired in `adapters/dsh-channel/attach.ts`). Pinned by `probe-plugin-lifecycle` (host), `probe-client-lifecycle` (page half) and `probe-lifecycle-regressions` (flap + launch serialization). 插件注销后允许跨 dispose 保留的模块级状态**只有** G16 `workspacePath`（窗口身份早绑定）；`launchBusy/launchRevision/launchListeners/pendingControllers` 必须在 `installBridge()` 的 disposer 中复位。

## Runtime / native (contract §0.0 · WI-042 包内携带)

Product `appDir` resolves to the **package-local IDE app** inside the installed plugin (bundled `app/`); prefer **borrowing Harness-provided runtimes/resources** (Electron + PATH_ONLY / LINK_INTO_APP under `adapters/runtime/borrow/`). Dev checkout / `DSH_IDE_APP_DIR` are bypasses only. Host/client pin: `engines.dsh ^0.3.0-rc.4` · `dsh-v0.3.0-rc.4`（Workbench 重写前按 WB-Q7 同步到 `0.3.0-rc.4`）。Status: WI-042 / WI-052 / WI-012（均已关；历史记录归档于 [`docs/archive/workbench-pre-rewrite/known-issues.md`](../../docs/archive/workbench-pre-rewrite/known-issues.md)；Host 重写记录见 [`docs/archive/host-rewrite/19-Host模块全量重写记录.md`](../../docs/archive/host-rewrite/19-Host模块全量重写记录.md)）。

**Native gate (H15=B):** `adapters/native/native-gate.ts` verifies, before any window opens, that the Rust addon (`native/index.js` + `dsh-ide-native.win32-x64-msvc.node`) and the vendored windows-process-tree 0.8.0 prebuilt (`native/vendor/windows-process-tree/`) exist and load. Missing / unloadable / non-win32-x64 fails closed with `native-unavailable` + repair path. There is no JS fallback lane. `.node` artifacts and `native/target/` are never committed; platform package `dsh-ide-native-win32-x64-msvc` carries the `.node` at the same version as the entry package. The dev-time platform package directory `native/packages/**` duplicates the root `.node` byte-for-byte and is excluded from the npm tarball (`files[]` `!native/packages/**`, AO stage 4 batch 6); only the root `native/dsh-ide-native.win32-x64-msvc.node` ships and is what the loader requires.

**Process control (H22=A+C):** `adapters/runtime/process-control.ts` is the only place that kills processes: Rust Job Object (`KILL_ON_JOB_CLOSE` / `TerminateJobObject`) + `EnumWindows`/`WM_CLOSE` graceful close + `waitForExit` (napi AsyncTask + AbortSignal) and windows-process-tree observation (initial tree record, runtime sampling merge, pre-kill snapshot, post-kill rescan). The parent-PID watchdog (`--dsh-parent-pid` / `DSH_PARENT_PID`) stays as the outer backstop.

**catalog/ (L1):** product entry in DSH pages. `catalog/src/*.ts` are the sources; `scripts/build-catalog-client.mjs` concatenates them in fixed order and esbuilds one single-file IIFE `catalog/client.js` (DSH's plugin loader reads `exports["./client"]` as one file — never an ES module). `client.js` is a generated artifact: not in git, rebuilt before `dsh:quality` and before packing. After Workbench waves 3–5 the catalog is a thin Host shell: settings UI/composer DOM/MIME DnD live in Workbench canonical modules embedded at build time; `40-composer.ts` owns C4 `complete()` typed errors (`slots-unavailable` etc.) and the `ctx.llm` lazy inject.

**Capability channel (§2–§3 · R8):** No Host tool filter. Dual-surface → HOST-TOOL; IDE-env-only → IDE-CAP (inbox / `dsh.ide.*`), never shared-registry. Do not presence-mount IDE-CAP schemas (DEF-34). Orchestration/confirmation/subagent tools are DROP. See repo capability ledger §2–§3.

**Human UI `runCommand` (`dsh.ide.*`) lives in the IDE shell**, not in the Host module. Catalog may dispatch launch via EditorPeer control; it must not hold credentials or implement Explorer/Terminal.

L3 product path: `connection.createPeer` + `authentication.register` (official effect API; zero Host factory mutation) + control session (`adapters/dsh-channel/session.ts`). Retired: Door reverse-proxy route table, owner-borrow bridge, endpoint ticket, `/web` loopback, EditorPeer polyfill/tear-gate.

Product shape: see [`docs/README.md`](../../docs/README.md), [`docs/architecture/01-现状架构.md`](../../docs/architecture/01-现状架构.md) and [`docs/方案/23-整体优化方案.md`](../../docs/方案/23-整体优化方案.md). Host rewrite plan (archived): [`docs/archive/host-rewrite/18-Host模块全量重写优化方案.md`](../../docs/archive/host-rewrite/18-Host模块全量重写优化方案.md). See README for route→method map and probes.
