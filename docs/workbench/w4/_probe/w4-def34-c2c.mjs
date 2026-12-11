// C2c: 3 fresh tool turns, each with a new auto-context install (no prior failure backoff).
// Models the contract violation quoted in IDE-DEF-34: pre-execute unconditionally awaits ide.context.
import { createCtx, createInbox, elapsed, emit, startHungPoller, installIdeAutoContext } from './w4-def34-utils.mjs'

function hungInbox() {
  return (async () => {
    const inbox = createInbox({ pollTimeoutMs: 25_000 })
    await inbox.take(1)
    startHungPoller(inbox, 25_000)
    return inbox
  })()
}

const turns = []
for (let i = 0; i < 3; i += 1) {
  const inbox = await hungInbox()
  const fake = createCtx()
  const disposeAuto = installIdeAutoContext(fake.ctx, inbox, () => {})
  // Boot refresh is already in flight; a force:true pre-execute is skipped.
  // Wait for boot timeout, then fire a fresh forced refresh from dirty notify.
  await new Promise((resolve) => setTimeout(resolve, 20_500))
  const t0 = performance.now()
  await inbox.notify({ kind: 'ide.context.dirty' })
  await emit(fake.listeners, 'tools/pre-execute', { name: 'read' }, async () => 'next')
  turns.push(elapsed(t0))
  disposeAuto()
}
const totalMs = Number(turns.reduce((a, b) => a + b, 0).toFixed(2))
console.log(JSON.stringify({
  case: 'C2c',
  turns,
  totalMs,
  expectedContract: 'not blocked / short threshold (contract §0.0)',
  verdict: totalMs <= 1_500 ? '符合契约' : '违反契约',
}, null, 2))
