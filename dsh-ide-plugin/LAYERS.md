# dsh-ide-plugin layers

Stable disk map for the Host plugin. **Do not merge layers.** Boundaries are hard; contents inside a layer may grow or shrink.

**Host isolation:** plugin faults must not crash Desktop Host. Use `shared/host-safe.mjs` (`reportPluginFault` / `hostSafeCallback` / `hostSafePromise`). Sync throw from `apply`/inject = Cordis enable failure only. Never `queueMicrotask(throw)` or unhandled async rejections.

**Coexistence:** additive only — never remove/disable sibling plugins, never rewrite their `node_modules`, never plant Host cores into the profile root. Menus/slots stay `dsh-ide.*`. See `scripts/probe-plugin-coexistence.test.mjs`.

**Load order:** `index.js` statically re-exports `config.mjs`. The Host imports the bundle before `apply()` runs, so `config.mjs` resolves `@deepseek-ai/schemastery` through `shared/host-package.mjs` (bare specifier → Desktop install fallback), not through install-time wiring. `ensureHostPeers` then runs inside `apply()` and connects the remaining peers (`@deepseek-ai/dsh-subprocess`) before any lazy `agent/` module is loaded. Install-only borrow machinery (`borrow/materialize.mjs` + catalog/electron/shims) loads on demand and must stay out of the apply-time closure. Pinned by `scripts/probe-boundary-closure.test.mjs` and `scripts/probe-config-cold-start.test.mjs`.

**Unload contract:** everything the plugin adds to Host-owned objects is withdrawn on dispose — `connection` mutations (EditorPeer contract, auth elevation, shared-fetch wrapper), process exit hooks, session routes, access policy, systemPrompt context and discovery files. A `webServer`/`connection` flap only re-runs the inject scope: it withdraws that generation’s routes/discovery/peer but **must not** dispose the Launch controller (owned by the outer plugin scope). Pinned by `scripts/probe-plugin-lifecycle.test.mjs` (host), `scripts/probe-client-lifecycle.test.mjs` (page half) and `scripts/probe-lifecycle-regressions.test.mjs` (flap + launch serialization). 插件注销后允许跨 dispose 保留的模块级状态**只有** G16 `workspacePath`（窗口身份早绑定）；`launchBusy/launchRevision/launchListeners/pendingControllers` 必须在 `installBridge()` 的 disposer 中复位。

```
index.js          assembly (creates inbox; applies Host-peer bootstrap; wires Peer + Agent)
config.mjs        validated row Config (appDir)
catalog/          L1
launch/           L2 (+ apply-time Host peer wiring via host-peers.mjs)
peer/             L3 EditorPeer (Scheme D final)
agent/            L4
shared/           non-business
docs/             plugin detail document + single feature image
```

| From → To | Allowed? |
|---|---|
| Catalog → Launch | yes (via EditorPeer control `POST /dsh-ide/launch` — **not** a module import) |
| Peer → Launch | yes (`start` / `forceFocus` / `onPeerReady`; stamp gate stays in L2) |
| Agent → Peer | yes (inbox ask only) |
| Agent → Launch | **no** |
| Catalog → Peer | **no** (no credential in page half) |
| Launch → Agent | **no** |
| Any → IDE renderer / ViewPane | **no** |

Assembly owns inbox creation; Peer owns EditorPeer mount + ticketless discovery + exit cleanup; Launch never holds inbox. L2 has no Host folder memory. L4 only installs auto-context; no tool mount path is retained until capability catalog §2 lands. The `ide.*` names in the inbox are capabilities, not tools. Explicit `@Diff`/`@Terminal` is IDE F1 compose (`dsh.send*`), not inbox.

**Human UI `runCommand` (`dsh.ide.*`) lives in the IDE shell**, not in L4. Catalog may dispatch launch via EditorPeer control; it must not hold credentials or implement Explorer/Terminal.

L3 product path: `connection.createPeer` + `authentication.register` (official effect API; zero Host factory mutation) + control session (`session.mjs`). Retired: Door reverse-proxy route table, owner-borrow bridge, endpoint ticket, `/web` loopback, EditorPeer polyfill/tear-gate.

Product shape: repo [`docs/DSH-IDE-控制面契约.md`](../docs/DSH-IDE-控制面契约.md) §0. See README for route→method map and probes.
