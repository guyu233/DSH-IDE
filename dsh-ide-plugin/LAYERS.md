# dsh-ide-plugin layers

Stable disk map for the Host plugin. **Do not merge layers.** Boundaries are hard; contents inside a layer may grow or shrink.

```
index.js          assembly only (creates inbox; wires Peer + Agent)
catalog/          L1
launch/           L2
peer/             L3 EditorPeer (Scheme D final)
agent/            L4
shared/           non-business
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
