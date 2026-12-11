// C2b: 3 pre-execute calls, each with a fresh refresh cycle (notify-driven dirty + elapsed timestamp).
// Expected (contract §0.0): not blocked. Violation expected ~= 60_000 ms; then + post ~= 55_000 ms.
import { createCtx, createInbox, elapsed, emit, installIdeAutoContext, startHungPoller } from './w4-def34-utils.mjs'

const inbox = createInbox({ pollTimeoutMs: 25_000 })
const fake = createCtx()
const disposeAuto = installIdeAutoContext(fake.ctx, inbox, () => {})
await inbox.take(1)
startHungPoller(inbox, 25_000)
await new Promise((resolve) => setTimeout(resolve, 20_500)) // boot refresh times out

const t0 = performance.now()
for (let i = 0; i < 3; i += 1) {
  // IDE dirty notify sets dirty=true; force:true in pre-hook bypasses backoff.
  await inbox.notify({ kind: 'ide.context.dirty' })
  await new Promise((resolve) => setTimeout(resolve, 10))
  await emit(fake.listeners, 'tools/pre-execute', { name: 'read' }, async () => 'next')
}
const preSeriesMs = elapsed(t0)
console.log(JSON.stringify({
  case: 'C2b',
  preCount: 3,
  preSeriesMs,
  expectedContract: 'not blocked / short threshold (contract §0.0)',
  verdict: preSeriesMs <= 1_500 ? '符合契约' : '违反契约',
}, null, 2))
disposeAuto()
inbox.dispose()
