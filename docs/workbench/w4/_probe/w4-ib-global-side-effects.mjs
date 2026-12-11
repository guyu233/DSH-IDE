// W4-INSPECT-B case: global-side-effects (rich ctx)
// Must run with isolated DSH_HOME exported by caller.
// Measures: apply() before/after process.env / globalThis / process listeners;
//           scrub-env process.env isolation; trace sink under DSH_HOME;
//           endpoint + credential dispose cleanup.
import { existsSync, readFileSync, statSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const PLUGIN = 'D:/DSH-IDE/dsh-ide-plugin'
const HOME = process.env.DSH_HOME
if (!HOME) { console.error('FATAL: DSH_HOME not set'); process.exit(2) }

function envKeys() { return Object.keys(process.env).sort() }
function globalKeys() { return Object.getOwnPropertyNames(globalThis).sort() }
function listenerCounts() {
  const out = {}
  for (const ev of ['exit', 'SIGINT', 'SIGTERM', 'uncaughtException', 'unhandledRejection', 'beforeExit']) {
    out[ev] = process.listenerCount(ev)
  }
  return out
}
function diffKeys(a, b) {
  const sa = new Set(a), sb = new Set(b)
  return { added: [...sb].filter(k => !sa.has(k)), removed: [...sa].filter(k => !sb.has(k)) }
}

// Rich Cordis-like ctx: inject callbacks get a scope with effect/on, plus stub services.
const allEffects = []
function makeScope() {
  const listeners = []
  const scope = {
    effect(fn, label) { const d = fn?.(); allEffects.push({ label, dispose: d }); return d },
    on(event, listener) { listeners.push({ event, listener }); return () => {} },
    dispose() {},
  }
  return scope
}
function svcFor(names) {
  const svc = makeScope()
  const map = {
    webServer: { port: 0, on: () => () => {}, register: () => () => {}, readResource: async () => new Response() },
    connection: {
      on: () => () => {},
      createPeer: () => ({
        id: 'ib-peer',
        signal: new AbortController().signal,
        dispose: async () => {},
      }),
      authentication: { register: () => () => {} },
    },
    'connection.authentication': { register: () => () => {} },
    remoteAccess: { registerPolicy: () => () => {} },
    typert: { local: { list: () => [] }, remotes: { list: () => [] }, listPackages: () => [] },
    sessions: { list: () => [] },
    workspaceRegistry: { list: () => [] },
    tools: { register: () => () => {} },
    systemPrompt: { context: () => () => {} },
  }
  for (const n of names) if (map[n]) svc[n] = map[n]
  return svc
}
const injections = []
const ctx = {
  effect(fn, label) { const d = fn?.(); allEffects.push({ label, dispose: d }); return d },
  inject(names, cb) {
    const scope = svcFor(names)
    injections.push({ names, cb })
    cb(scope)
    return () => {}
  },
  get(name) { return svcFor([name])[name] },
  on() { return () => {} },
}

const beforeEnv = envKeys()
const beforeGlobal = globalKeys()
const beforeListeners = listenerCounts()

// --- 1. scrub-env: process.env must not change ---
const { ideLaunchEnv } = await import(`${pathToFileURL(PLUGIN).href}/launch/scrub-env.mjs`)
const scrubBefore = JSON.stringify(process.env)
const fakeScrub = () => ({ PATH: process.env.PATH ?? '', ELECTRON_RUN_AS_NODE: '1', VSCODE_IPC_HOOK: 'x', KEEP_ME: 'yes' })
const childEnv = ideLaunchEnv(fakeScrub, 4242, { borrowed: 'set' }, { packaged: false })
const scrubAfter = JSON.stringify(process.env)
console.log('SCRUB.PROCESS_ENV_UNCHANGED=' + (scrubBefore === scrubAfter))
console.log('SCRUB.CHILD_KEYS=' + JSON.stringify(Object.keys(childEnv).sort()))
console.log('SCRUB.DROPPED=' + JSON.stringify({
  electron: 'ELECTRON_RUN_AS_NODE' in childEnv,
  vscode: 'VSCODE_IPC_HOOK' in childEnv,
  keep: childEnv.KEEP_ME,
  parentPid: childEnv.DSH_PARENT_PID,
  vscodeDev: childEnv.VSCODE_DEV,
  borrowed: childEnv.borrowed,
}))

// --- 2. import + apply ---
const mod = await import(`${pathToFileURL(PLUGIN).href}/index.js`)
let applyError = null
try { mod.apply(ctx, {}) } catch (e) { applyError = e }
console.log('APPLY.ERROR=' + (applyError ? `${applyError.code ?? ''} ${String(applyError.message).slice(0, 200)}` : 'none'))
console.log('APPLY.INJECTIONS=' + injections.length + ' EFFECTS=' + allEffects.length)

const afterApplyEnv = envKeys()
const afterApplyGlobal = globalKeys()
const afterApplyListeners = listenerCounts()
console.log('ENV_DIFF_AFTER_APPLY=' + JSON.stringify(diffKeys(beforeEnv, afterApplyEnv)))
console.log('GLOBAL_DIFF_AFTER_APPLY=' + JSON.stringify(diffKeys(beforeGlobal, afterApplyGlobal)))
console.log('LISTENERS_BEFORE=' + JSON.stringify(beforeListeners))
console.log('LISTENERS_AFTER_APPLY=' + JSON.stringify(afterApplyListeners))

// --- 3. trace sink under DSH_HOME ---
const traceLog = join(HOME, 'dsh-ide-trace.log')
console.log('TRACE.SINK=' + traceLog)
console.log('TRACE.EXISTS_AFTER_APPLY=' + existsSync(traceLog))
if (existsSync(traceLog)) {
  console.log('TRACE.BYTES=' + statSync(traceLog).size)
  const lines = readFileSync(traceLog, 'utf8').trim().split('\n')
  console.log('TRACE.APPLY_LINES=' + JSON.stringify(lines.filter(l => /apply start|host peers ready|editor peer ready|webServer/.test(l)).map(l => l.slice(0, 180))))
}

// --- 4. endpoint write + dispose cleanup (direct endpoint module, isolated HOME) ---
const ep = await import(`${pathToFileURL(PLUGIN).href}/peer/endpoint.mjs`)
const endpointFile = join(HOME, 'dsh-ide-endpoint.json')
const credentialFile = join(HOME, 'dsh-ide-editor-credential.json')
console.log('ENDPOINT.PATH=' + endpointFile)
console.log('CREDENTIAL.PATH=' + credentialFile)
ep.writeEndpoint({ version: 2, port: 12345, peerId: 'ib-test', instanceId: 'ib-instance' })
ep.writeCredential({ credential: 'test-cred', peerId: 'ib-test', instanceId: 'ib-instance' })
console.log('ENDPOINT.EXISTS_AFTER_WRITE=' + existsSync(endpointFile) + ' CRED.EXISTS=' + existsSync(credentialFile))
ep.clearEndpoint(12345, 'ib-instance')
ep.clearCredential('ib-instance')
console.log('ENDPOINT.EXISTS_AFTER_CLEAR=' + existsSync(endpointFile) + ' CRED.EXISTS=' + existsSync(credentialFile))

// --- 5. dispose all apply effects and compare again ---
for (const e of [...allEffects].reverse()) { try { if (typeof e.dispose === 'function') e.dispose() } catch {} }
const afterDisposeEnv = envKeys()
const afterDisposeGlobal = globalKeys()
const afterDisposeListeners = listenerCounts()
console.log('ENV_DIFF_AFTER_DISPOSE=' + JSON.stringify(diffKeys(beforeEnv, afterDisposeEnv)))
console.log('GLOBAL_DIFF_AFTER_DISPOSE=' + JSON.stringify(diffKeys(beforeGlobal, afterDisposeGlobal)))
console.log('LISTENERS_AFTER_DISPOSE=' + JSON.stringify(afterDisposeListeners))

// --- 6. HOME directory listing (isolation evidence) ---
console.log('HOME.FILES=' + JSON.stringify(readdirSync(HOME).sort()))
