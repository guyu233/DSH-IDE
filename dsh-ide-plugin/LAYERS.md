# dsh-ide-plugin layers

Stable disk map for the Host plugin. **Do not merge layers.** Boundaries are hard; contents inside a layer may grow or shrink.

**Host isolation:** plugin faults must not crash Desktop Host. Use `shared/host-safe.mjs` (`reportPluginFault` / `hostSafeCallback` / `hostSafePromise`). Sync throw from `apply`/inject = Cordis enable failure only. Never `queueMicrotask(throw)` or unhandled async rejections.

**Coexistence:** additive only — never remove/disable sibling plugins, never rewrite their `node_modules`, never plant Host cores into the profile root. Menus/slots stay `dsh-ide.*`. See `scripts/probe-plugin-coexistence.test.mjs`.

```
index.js          assembly only (creates inbox; wires Peer + Agent)
config.mjs        validated row Config (appDir / autoLaunch)
catalog/          L1
launch/           L2 (+ install-time Host peer wiring via host-peers.mjs)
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

Assembly owns inbox creation; Peer owns EditorPeer mount + ticketless discovery + exit cleanup; Launch never holds inbox. L2 has no Host folder memory. L4 model tools are the four `ide.*` only; explicit `@Diff`/`@Terminal` is IDE F1 compose (`dsh.send*`), not inbox.

L3 product path: `connection.createEditorPeer` + control session (`session.mjs`). Retired: Door reverse-proxy route table, owner-borrow bridge, endpoint ticket, `/web` loopback.

See README for route→method map and probes.
