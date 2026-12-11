// W4-DEF34 probe helpers (read-only against product code).
import { createInbox } from '../../../../dsh-ide-plugin/agent/inbox.mjs'
import { installIdeAutoContext } from '../../../../dsh-ide-plugin/agent/auto-context.mjs'
import { registerIdeTools } from '../../../../dsh-ide-plugin/agent/tools.js'

export { createInbox, installIdeAutoContext, registerIdeTools }

export const CONSTANTS = Object.freeze({
  DEFAULT_ASK_TIMEOUT_MS: 30_000,
  DEFAULT_POLL_TIMEOUT_MS: 25_000,
  DEFAULT_NO_TAKER_GRACE_MS: 2_000,
  PRESENCE_GRACE_MS: 35_000,
  NO_TAKER_STALE_MS: 5_000,
  IDE_CONTEXT_TIMEOUT_MS: 20_000,
  IDE_FORMAT_TIMEOUT_MS: 20_000,
  IDE_DIAGNOSTICS_TIMEOUT_MS: 15_000,
  CONTEXT_STALE_BEFORE_TOOL_MS: 1_500,
})

export const elapsed = (t0) => Number((performance.now() - t0).toFixed(2))

/** One active long-poll, poller never takes a job: IDE present but hung. */
export function startHungPoller(inbox, timeoutMs = 25_000) {
  const settled = {}
  inbox.take(timeoutMs).then((job) => { settled.job = job }, (e) => { settled.error = String(e) })
  return settled
}

/** IDE poller takes every job, but does not complete until asked to (slow IDE). */
export function startNonCompletingPoller(inbox, timeoutMs = 25_000) {
  const jobs = []
  let stopped = false
  const loop = (async () => {
    while (!stopped) {
      const job = await inbox.take(timeoutMs)
      if (job) jobs.push(job)
    }
  })()
  return {
    jobs,
    completeAll(value = {}) {
      const taken = jobs.splice(0)
      for (const job of taken) inbox.complete({ id: job.id, ok: true, value })
      return taken.length
    },
    stop() { stopped = true },
    settled: loop,
  }
}

/** Minimal Cordis fake: synchronous inject + effect + event listener map. */
export function createCtx({ onSystemPrompt = () => {} } = {}) {
  const injections = new Map()
  const injectedByName = new Map()
  const effects = []
  const listeners = new Map()
  const serviceMap = {
    tools: { register: (definition) => {
      registered.push(definition)
      return () => {
        const i = registered.indexOf(definition)
        if (i >= 0) registered.splice(i, 1)
      }
    } },
    systemPrompt: {
      context: (contribution) => {
        onSystemPrompt(contribution)
        return () => {}
      },
    },
  }
  const registered = []
  const ctx = {
    inject(names, callback) {
      const service = {}
      for (const name of names) service[name] = serviceMap[name]
      service.effect = (fn, label) => {
        const dispose = fn()
        effects.push({ label, dispose })
        return dispose
      }
      service.on = (event, listener) => {
        const byEvent = listeners.get(event) ?? new Map()
        let id = 0
        while (byEvent.has(`l${id}`)) id += 1
        const key = `l${id}`
        byEvent.set(key, listener)
        listeners.set(event, byEvent)
        return () => byEvent.delete(key)
      }
      injectedByName.set(names.join(','), service)
      injections.set(names.join(','), callback)
      callback(service)
    },
    effect(fn, label) {
      const dispose = fn()
      effects.push({ label, dispose })
      return dispose
    },
    get(name) { return serviceMap[name] },
  }
  return {
    ctx,
    injectedByName,
    injections,
    effects,
    listeners,
    registered,
  }
}

/** dsh-tools fake: defineTool is identity; execute stays callable. */
export const api = { defineTool: (definition) => definition }

export function emit(listeners, event, ...args) {
  const byEvent = listeners.get(event)
  if (!byEvent) return Promise.resolve([])
  return Promise.all([...byEvent.values()].map((listener) => listener(...args)))
}

export function toolByName(registered, name) {
  const found = registered.find((tool) => tool.name === name)
  if (!found) throw new Error(`tool not registered: ${name}`)
  return found
}
