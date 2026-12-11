// W4-INSPECT-R2 §4: timeout gate vs noTakerTimer.
// noTakerTimer delay = Math.max(1, Math.min(noTakerGraceMs, timeoutMs)) with timeoutMs already finite positive.
// (a) no poller + timeoutMs=NaN -> fast fail at grace (NOT 30s default, NOT 1ms).
// (b) timeoutMs=1 -> min(grace,1)=1ms.
// (c) grace > timeoutMs -> timeoutMs wins.
// When both timers have the same delay, either error text is acceptable; timing is the contract.
import { performance } from 'node:perf_hooks'
import { createInbox } from '../../../../dsh-ide-plugin/agent/inbox.mjs'

const results = []
const ms = () => Number(performance.now().toFixed(3))

async function runAsk(opts, timeoutMs) {
  const inbox = createInbox(opts)
  const t0 = performance.now()
  let outcome
  try {
    await inbox.ask('ide.probe', {}, { timeoutMs })
    outcome = 'resolved'
  } catch (e) {
    outcome = e instanceof Error ? e.message : String(e)
  }
  const elapsed = ms() - t0
  inbox.dispose()
  return { elapsed, outcome }
}

// (a) no poller, NaN timeout, grace=150ms, ask=120ms: both timers ~120ms; fast fail either way.
{
  const r = await runAsk({ askTimeoutMs: 120, noTakerGraceMs: 150 }, NaN)
  const ok = r.elapsed >= 80 && r.elapsed < 500 &&
    (r.outcome.includes('within 120ms') || r.outcome.includes('no editor peer is polling'))
  results.push({
    case: 'R2-04a 无 poller + timeoutMs=NaN',
    expected: '快失败 ~120ms（min(150,120)=120），不是 30s 空等；双 timer 平局错误文案任一',
    actual: `elapsed=${r.elapsed}ms, outcome=${r.outcome}`,
    verdict: ok ? '符合契约' : '违反契约',
  })
}
await new Promise(r => setTimeout(r, 10))

// (a2) no poller, NaN timeout, ask=60000, grace=120: noTakerTimer=120ms wins clearly; must contain "no editor peer".
{
  const r = await runAsk({ askTimeoutMs: 60_000, noTakerGraceMs: 120 }, NaN)
  const ok = r.elapsed >= 80 && r.elapsed < 500 && r.outcome.includes('no editor peer is polling')
  results.push({
    case: 'R2-04a2 无 poller + timeoutMs=NaN（grace<askTimeout）',
    expected: '快失败 ~120ms（min(120,60000)=120），错误含 no editor peer；不是 60s 空等',
    actual: `elapsed=${r.elapsed}ms, outcome=${r.outcome}`,
    verdict: ok ? '符合契约' : '违反契约',
  })
}
await new Promise(r => setTimeout(r, 10))

// (b) timeoutMs=1, grace=150: noTakerTimer=1ms, askTimer=1ms; tie, error text either.
{
  const r = await runAsk({ askTimeoutMs: 60_000, noTakerGraceMs: 150 }, 1)
  const ok = r.elapsed < 100 &&
    (r.outcome.includes('within 1ms') || r.outcome.includes('no editor peer is polling'))
  results.push({
    case: 'R2-04b timeoutMs=1',
    expected: 'Math.max(1,Math.min(150,1))=1ms 快失败（<100ms）；双 timer 平局错误文案任一',
    actual: `elapsed=${r.elapsed}ms, outcome=${r.outcome}`,
    verdict: ok ? '符合契约' : '违反契约',
  })
}
await new Promise(r => setTimeout(r, 10))

// (c) grace=200 > timeoutMs=80: noTakerTimer=80ms, askTimer=80ms; tie, ~80ms.
{
  const r = await runAsk({ askTimeoutMs: 60_000, noTakerGraceMs: 200 }, 80)
  const ok = r.elapsed >= 50 && r.elapsed < 250
  results.push({
    case: 'R2-04c grace=200 > timeoutMs=80',
    expected: 'timeoutMs 胜出/平局：~80ms 失败（不是 200ms）',
    actual: `elapsed=${r.elapsed}ms, outcome=${r.outcome}`,
    verdict: ok ? '符合契约' : '违反契约',
  })
}
await new Promise(r => setTimeout(r, 10))

// (c2) grace=80 < timeoutMs=200: noTakerTimer=80ms wins clearly; must contain "no editor peer".
{
  const r = await runAsk({ askTimeoutMs: 60_000, noTakerGraceMs: 80 }, 200)
  const ok = r.elapsed >= 50 && r.elapsed < 250 && r.outcome.includes('no editor peer is polling')
  results.push({
    case: 'R2-04c2 grace=80 < timeoutMs=200',
    expected: 'grace 胜出：~80ms 快失败，错误含 no editor peer',
    actual: `elapsed=${r.elapsed}ms, outcome=${r.outcome}`,
    verdict: ok ? '符合契约' : '违反契约',
  })
}

console.log(JSON.stringify(results, null, 2))
for (const r of results) if (r.verdict !== '符合契约') process.exitCode = 1
