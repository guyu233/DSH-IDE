# packages/host layers

Stable disk map for the Host plugin. **Do not merge layers.** Boundaries are hard; contents inside a layer may grow or shrink.

**Host isolation:** plugin faults must not crash Desktop Host. Use `shared/host-safe.mjs` (`reportPluginFault` / `hostSafeCallback` / `hostSafePromise`). Sync throw from `apply`/inject = Cordis enable failure only. Never `queueMicrotask(throw)` or unhandled async rejections.

**Coexistence / product baseline (contract §0.0):** DSH-IDE and Desktop share one Host backend. After install, **(B1)** Desktop DSH, **(B2)** sibling plugins, and **(B3)** DSH inside DSH-IDE must all keep working. Additive only — never remove/disable siblings, never rewrite their `node_modules`, never plant Host cores into the profile root. Menus/slots stay `dsh-ide.*`. **Desktop ⊥ IDE (IDE-DEF-34):** shared Host Agent must not presence-mount `ide_*` onto the global tools registry; auto-context must not await inbox on tool turns. Probes: `probe-plugin-coexistence` · `probe-host-isolation` · `probe-desktop-ide-coexistence`.

**Load order:** `index.js` statically re-exports `config.mjs`. The Host imports the bundle before `apply()` runs, so `config.mjs` resolves `@deepseek-ai/schemastery` through `shared/host-package.mjs` (bare specifier → Desktop install fallback), not through install-time wiring. `ensureHostPeers` then runs inside `apply()` and connects the remaining peers (`@deepseek-ai/dsh-subprocess`) before any lazy `agent/` module is loaded. Install-only borrow machinery (`borrow/materialize.mjs` + catalog/electron/shims) loads on demand and must stay out of the apply-time closure. Pinned by `scripts/probe-boundary-closure.test.mjs` and `scripts/probe-config-cold-start.test.mjs`.

**Unload contract:** everything the plugin adds to Host-owned objects is withdrawn on dispose — `connection` mutations (EditorPeer contract, auth elevation, shared-fetch wrapper), process exit hooks, session routes, access policy, systemPrompt context and discovery files. A `webServer`/`connection` flap only re-runs the inject scope: it withdraws that generation’s routes/discovery/peer but **must not** dispose the Launch controller (owned by the outer plugin scope). Pinned by `scripts/probe-plugin-lifecycle.test.mjs` (host), `scripts/probe-client-lifecycle.test.mjs` (page half) and `scripts/probe-lifecycle-regressions.test.mjs` (flap + launch serialization). 插件注销后允许跨 dispose 保留的模块级状态**只有** G16 `workspacePath`（窗口身份早绑定）；`launchBusy/launchRevision/launchListeners/pendingControllers` 必须在 `installBridge()` 的 disposer 中复位。

**L2 Launch / install (contract §0.0 · WI-042 包内携带):** product `appDir` resolves to **package-local IDE app** inside the installed plugin (bundled `app/`); prefer **borrowing Harness-provided runtimes/resources** (Electron + PATH_ONLY / LINK_INTO_APP under `launch/borrow/`). Dev checkout / `DSH_IDE_APP_DIR` are bypasses only. Host/client pin: `engines.dsh ^0.3.0-alpha.1` · `dsh-v0.3.0-alpha.1`. Status: [`known-issues` WI-042 / WI-052 / WI-012（均已关）](../docs/known-issues.md).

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

Assembly owns inbox creation; Peer owns EditorPeer mount + ticketless discovery + exit cleanup; Launch never holds inbox. L2 has no Host folder memory. L4: auto-context (non-blocking). **No Host tool filter** (product R8): dual-surface → `tools.register` HOST-TOOL; IDE-env-only → IDE-CAP (inbox / `dsh.ide.*`), never shared-registry. Do not presence-mount IDE-CAP schemas (DEF-34). Orchestration/confirmation/subagent tools are DROP. See repo capability ledger §2–§3.

**Human UI `runCommand` (`dsh.ide.*`) lives in the IDE shell**, not in L4. Catalog may dispatch launch via EditorPeer control; it must not hold credentials or implement Explorer/Terminal.

L3 product path: `connection.createPeer` + `authentication.register` (official effect API; zero Host factory mutation) + control session (`session.mjs`). Retired: Door reverse-proxy route table, owner-borrow bridge, endpoint ticket, `/web` loopback, EditorPeer polyfill/tear-gate.

Product shape: repo [`docs/DSH-IDE-控制面契约.md`](../docs/DSH-IDE-控制面契约.md) §0. See README for route→method map and probes.
