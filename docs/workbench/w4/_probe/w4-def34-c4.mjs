// C4: Shared tool degradation when presence=true but poller hung.
// Expected per ledger: {available:false}; actual expectation: no structured degradation, ~= 30_000 ms rejection.
import { api, createCtx, createInbox, elapsed, registerIdeTools, startHungPoller, toolByName } from './w4-def34-utils.mjs'

const inbox = createInbox({ pollTimeoutMs: 25_000 })
startHungPoller(inbox, 25_000)
const fake = createCtx()
const disposeTools = registerIdeTools(fake.injectedByName.get('tools') ?? fake.ctx.get('tools'), inbox, api)
const tool = toolByName(fake.registered, 'ide_scm_status')

const t0 = performance.now()
let value
try {
  value = await tool.execute({}, {})
} catch (error) {
  value = `threw:${error?.message ?? error}`
}
const executeMs = elapsed(t0)
const structuredUnavailable = value !== null && typeof value === 'object' && value.available === false

console.log(JSON.stringify({
  case: 'C4',
  tool: 'ide_scm_status',
  executeMs,
  value,
  structuredUnavailable,
  expectedContract: 'structured {available:false} without waiting on hung IDE',
  verdict: (structuredUnavailable && executeMs <= 1_500) ? '符合契约' : '违反契约',
}, null, 2))
disposeTools()
inbox.dispose()
