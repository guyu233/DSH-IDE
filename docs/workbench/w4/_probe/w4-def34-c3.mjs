// C3: IDE-only tool execute with presence=true but a hung poller.
// Expected (contract §0.0): short/throttled Desktop failure. Violation expected ~= 30_000 ms.
import { api, createCtx, createInbox, elapsed, registerIdeTools, startHungPoller, toolByName } from './w4-def34-utils.mjs'

const inbox = createInbox({ pollTimeoutMs: 25_000 })
startHungPoller(inbox, 25_000)
const fake = createCtx()
const disposeTools = registerIdeTools(fake.injectedByName.get('tools') ?? fake.ctx.get('tools'), inbox, api)
const tool = toolByName(fake.registered, 'ide_diagnostics')

const t0 = performance.now()
let outcome
try {
  const value = await tool.execute({ path: 'a.ts' }, {})
  outcome = `resolved:${JSON.stringify(value)}`
} catch (error) {
  outcome = `rejected:${error?.message ?? error}`
}
const executeMs = elapsed(t0)

console.log(JSON.stringify({
  case: 'C3',
  tool: 'ide_diagnostics',
  executeMs,
  outcome,
  expectedContract: 'fast failure on hung IDE (short threshold, contract §0.0)',
  verdict: executeMs <= 1_500 ? '符合契约' : '违反契约',
}, null, 2))
disposeTools()
inbox.dispose()
