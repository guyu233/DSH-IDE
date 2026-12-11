// C2: three pre-execute calls, plus one mutating tool post-execute (format 20s + diagnostics 15s + refresh 20s).
// Expected (contract §0.0): Desktop not blocked by IDE roundtrips. Violation expected ~= 20_000 ms + ~= 55_000 ms.
import { createCtx, createInbox, elapsed, emit, installIdeAutoContext, startHungPoller } from './w4-def34-utils.mjs'

function run(preCount, withPost) {
  return (async () => {
    const inbox = createInbox({ pollTimeoutMs: 25_000 })
    const fake = createCtx()
    const disposeAuto = installIdeAutoContext(fake.ctx, inbox, () => {})
    await inbox.take(1) // presence=true via lastTakerAt
    startHungPoller(inbox, 25_000)
    // Boot refresh times out at 20s; pre-execute then begins after that.
    await new Promise((resolve) => setTimeout(resolve, 20_500))

    const t0 = performance.now()
    for (let i = 0; i < preCount; i += 1) {
      await emit(fake.listeners, 'tools/pre-execute', { name: 'read' }, async () => 'next')
    }
    let postExecuteMs = null
    if (withPost) {
      const t1 = performance.now()
      const listener = fake.listeners.get('tools/post-execute')?.values().next().value
      const decision = await listener(
        { name: 'write', arguments: { path: 'docs/workbench/w4/_probe/tmp.txt' } },
        { content: [] },
        async () => ({ kind: 'accept', content: [] }),
      )
      postExecuteMs = elapsed(t1)
      if (decision?.kind !== 'accept') throw new Error(`unexpected post decision: ${JSON.stringify(decision)}`)
    }
    const totalMs = elapsed(t0)
    disposeAuto()
    inbox.dispose()
    return { preCount, withPost, totalMs, postExecuteMs }
  })()
}

const preSeries = await run(3, false)
const writeTurn = await run(0, true)
console.log(JSON.stringify({
  case: 'C2',
  preSeries,
  writeTurn,
  upperBoundMs: 20_000 + 20_000 + 15_000 + 20_000,
  expectedContract: 'not blocked / short threshold (contract §0.0)',
  verdict: (preSeries.totalMs <= 1_500 && writeTurn.totalMs <= 1_500) ? '符合契约' : '违反契约',
}, null, 2))
