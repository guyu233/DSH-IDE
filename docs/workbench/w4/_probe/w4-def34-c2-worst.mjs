// C2-worst: post-execute with hung ide.format, successful ide.diagnostics, hung final ide.context refresh.
// Measures the serial 20s + 15s + 20s chain; context timeout cannot short-circuit after diagnostics.
import { createCtx, createInbox, elapsed, installIdeAutoContext, startHungPoller } from './w4-def34-utils.mjs'

const inbox = createInbox({ pollTimeoutMs: 25_000 })
const fake = createCtx()
const disposeAuto = installIdeAutoContext(fake.ctx, inbox, () => {})
await inbox.take(1)
startHungPoller(inbox, 25_000)
await new Promise((resolve) => setTimeout(resolve, 20_500)) // boot refresh times out

const t0 = performance.now()
const listener = fake.listeners.get('tools/post-execute')?.values().next().value
const decision = await listener(
  { name: 'write', arguments: { path: 'docs/workbench/w4/_probe/tmp.txt' } },
  { content: [] },
  async () => ({ kind: 'accept', content: [] }),
)
const postExecuteMs = elapsed(t0)
console.log(JSON.stringify({
  case: 'C2-worst',
  postExecuteMs,
  decisionKind: decision?.kind,
  expectedContract: 'not blocked / short threshold (contract §0.0)',
  verdict: postExecuteMs <= 1_500 ? '符合契约' : '违反契约',
}, null, 2))
disposeAuto()
inbox.dispose()
