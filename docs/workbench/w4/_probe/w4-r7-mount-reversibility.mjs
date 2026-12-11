// W4-INSPECT-R7 #1/#2: mount reversibility + no IDE dependency.
// Read-only w.r.t. the repository; synthetic Cordis ctx (no Desktop/IDE launched).
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const root = process.argv[2] ?? 'D:/DSH-IDE'
const attachUrl = pathToFileURL(join(root, 'dsh-ide-plugin', 'agent', 'attach.mjs')).href
const { attachAgent } = await import(attachUrl)

const unhandled = []
process.on('unhandledRejection', (e) => unhandled.push(e))

const api = { defineTool: (d) => ({ ...d }) }

/** Minimal Cordis-shaped ctx: inject() runs the callback immediately with a
 *  child scope exposing the registered service; effect() behaves like a fiber
 *  (factory return value is the disposer, run on scope.dispose()). */
function makeCtx(registry, contexts = []) {
  const effects = []
  const scopes = []
  function makeScope() {
    const owned = []
    const scope = {
      effect(factory) {
        const dispose = factory()
        if (typeof dispose === 'function') owned.push(dispose)
        return dispose
      },
      on() { return () => {} },
      get() { return undefined },
      dispose() {
        for (const d of owned.splice(0).reverse()) {
          try { d() } catch { /* probe */ }
        }
      },
    }
    scope.scope = scope
    scopes.push(scope)
    return scope
  }
  const base = makeScope()
  base.inject = (deps, callback) => {
    const scope = makeScope()
    for (const dep of deps) {
      assert.ok(dep === 'tools' || dep === 'systemPrompt', `unexpected dep ${dep}`)
      if (dep === 'tools') {
        scope.tools = {
          register(tool) {
            registry.push(tool)
            return () => {
              const i = registry.indexOf(tool)
              if (i >= 0) registry.splice(i, 1)
            }
          },
        }
      } else {
        scope.systemPrompt = {
          context(descriptor) { contexts.push(descriptor); return () => {} },
        }
      }
    }
    callback(scope)
    return () => scope.dispose()
  }
  return { ctx: base, scopes, effects }
}

const inboxes = {
  /** Presence never live + ask always fails (R8: must not matter for HOST-TOOL). */
  hostile: {
    ask: async () => { throw new Error('no IDE poller') },
    subscribePresence(listener) { listener(false); return () => {} },
    subscribeNotify() { return () => {} },
    isLive: () => false,
    snapshot: () => ({ live: false }),
  },
  /** No presence/subscribe API at all. */
  bare: { ask: async () => { throw new Error('offline') } },
}

// ---------------------------------------------------------------- case A: happy path
{
  const registry = []
  const { ctx, scopes } = makeCtx(registry)
  attachAgent(ctx, inboxes.hostile, { toolsApi: async () => api })
  await new Promise((r) => setTimeout(r, 20))
  const names = registry.map((t) => t.name)
  assert.deepEqual(names, ['scm_status'], 'apply mounts exactly one HOST-TOOL')
  scopes.forEach((s) => s.dispose())
  assert.deepEqual(registry.map((t) => t.name), [], 'dispose withdraws every registration')
  console.log(`A apply→dispose: mounted=${names.join(',')} afterDispose=${registry.length}`)
}

// --------------------------------------------------- case B: dispose during slow loadApi
{
  const registry = []
  const { ctx, scopes } = makeCtx(registry)
  let loadCalls = 0
  attachAgent(ctx, inboxes.hostile, {
    toolsApi: async () => {
      loadCalls += 1
      await new Promise((r) => setTimeout(r, 100))
      return api
    },
  })
  await new Promise((r) => setTimeout(r, 10)) // in flight
  scopes.forEach((s) => s.dispose()) // dispose mid-flight
  await new Promise((r) => setTimeout(r, 300)) // past the 100 ms load
  assert.equal(loadCalls, 1, 'loadApi was attempted once')
  assert.deepEqual(registry.map((t) => t.name), [], 'dispose mid-flight must NOT register')
  console.log(`B dispose-mid-flight: mounted=${registry.length} (must be 0), loadCalls=${loadCalls}`)
}

// ------------------------------------------- case C: loadApi rejects → no throw, fault logged
{
  const registry = []
  const { ctx } = makeCtx(registry)
  let scopeDisposed = false
  attachAgent(ctx, inboxes.hostile, { toolsApi: async () => { throw new Error('dsh-tools missing') } })
  const before = unhandled.length
  await new Promise((r) => setTimeout(r, 60))
  assert.equal(registry.length, 0, 'failed load registers nothing')
  assert.equal(unhandled.length, before, 'failed load must not surface as unhandledRejection')
  console.log(`C loadApi rejects: mounted=0, unhandledRejection+${unhandled.length - before}`)
}

// ------------------------------------- case D: tools.register throws mid-registration
{
  const registry = []
  let scopeDisposed = false
  const effectDisposers = []
  const ctx = {
    inject(deps, cb) {
      if (deps.join(',') !== 'tools') return
      const scope = {}
      Object.assign(scope, {
        tools: { register() { throw new Error('registry closed') } },
        effect(factory) {
          const d = factory()
          effectDisposers.push(d)
          return d
        },
        on() { return () => {} },
        dispose() { scopeDisposed = true },
      })
      scope.scope = scope
      cb(scope)
    },
    effect(factory) { return factory() },
  }
  attachAgent(ctx, inboxes.hostile, { toolsApi: async () => api })
  const before = unhandled.length
  await new Promise((r) => setTimeout(r, 60))
  assert.equal(unhandled.length, before, 'registration failure must not escape as unhandledRejection')
  assert.equal(registry.length, 0)
  assert.equal(scopeDisposed, true, 'registration failure disposes the inject scope (fail-closed)')
  console.log(`D tools.register throws: mounted=0, scopeDisposed=${scopeDisposed}, unhandledRejection+${unhandled.length - before}`)
}

// --------------------------------------- case E: #2 — HOST-TOOL independent of presence
{
  const registry = []
  const { ctx } = makeCtx(registry)
  const callLog = []
  const probeInbox = {
    ask: async (cap) => { callLog.push(cap); throw new Error('ask must not run for HOST-TOOL mount') },
    subscribePresence(listener) {
      callLog.push('subscribePresence')
      listener(false)
      return () => {}
    },
    subscribeNotify() { callLog.push('subscribeNotify'); return () => {} },
    isLive: () => false,
  }
  attachAgent(ctx, probeInbox, { toolsApi: async () => api })
  await new Promise((r) => setTimeout(r, 20))
  assert.deepEqual(registry.map((t) => t.name), ['scm_status'], 'isLive:false must not gate the mount')
  assert.equal(callLog.filter((c) => c === 'subscribePresence').length, 1, 'subscribePresence is used by auto-context only')
  console.log(`E presence-independent: mounted=${registry.map((t) => t.name).join(',')} inboxCalls=${callLog.filter(c => !c.startsWith('ide')).join('|')}`)
}

// ----------------------------------------- case F: single registration under double apply
{
  const registry = []
  const { ctx, scopes } = makeCtx(registry)
  attachAgent(ctx, inboxes.bare, { toolsApi: async () => api })
  attachAgent(ctx, inboxes.bare, { toolsApi: async () => api })
  await new Promise((r) => setTimeout(r, 30))
  console.log(`F double-apply (two instances): mounted=${registry.map((t) => t.name).join(',')}`)
  assert.deepEqual(registry.map((t) => t.name), ['scm_status', 'scm_status'], 'each instance mounts its own registration')
  scopes.forEach((s) => s.dispose())
  assert.deepEqual(registry.map((t) => t.name), [], 'both dispose cleanly')
}

assert.deepEqual(unhandled, [], 'no unhandledRejection across all cases')
console.log('OK mount reversibility: A/B/C/D/E/F all clean, unhandledRejection=0')
