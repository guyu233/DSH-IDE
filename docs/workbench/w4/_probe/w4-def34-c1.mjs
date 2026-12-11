// C1: tools/pre-execute blocks a Desktop tools turn while IDE long-poll is alive but not consuming.
// Expected (contract §0.0): Desktop not blocked / short threshold. Violation expected ~= 20_000 ms.
import { createCtx, createInbox, elapsed, emit, installIdeAutoContext, startHungPoller } from './w4-def34-utils.mjs'

const inbox = createInbox({ pollTimeoutMs: 25_000 })
const fake = createCtx()
const disposeAuto = installIdeAutoContext(fake.ctx, inbox, () => {})
// Presence=true via recent take; active long-poll takes jobs but never completes them.
await inbox.take(1)
startHungPoller(inbox, 25_000)
// Let the boot refresh time out (20s) so inFlight=false before measured hook.
await new Promise((resolve) => setTimeout(resolve, 20_500))

const t0 = performance.now()
await emit(fake.listeners, 'tools/pre-execute', {}, async () => 'next')
const preExecuteMs = elapsed(t0)

console.log(JSON.stringify({
  case: 'C1',
  inboxSnapshot: inbox.snapshot(),
  preExecuteMs,
  snapshotAfter: inbox.snapshot(),
  expectedContract: 'not blocked / short threshold (contract §0.0)',
  verdict: preExecuteMs <= 1_500 ? '符合契约' : '违反契约',
}, null, 2))
disposeAuto()
inbox.dispose()
