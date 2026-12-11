// W4-INSPECT-R2 §3 supplement: string timeoutMs variants (numeric string + non-numeric).
import { performance } from 'node:perf_hooks'
import { createInbox } from '../../../../dsh-ide-plugin/agent/inbox.mjs'

const results = []
for (const raw of ['10', 'abc', '', 'Infinity']) {
  const inbox = createInbox({ askTimeoutMs: 120, noTakerGraceMs: 5000 })
  const poller = inbox.take(10_000)
  const t0 = performance.now()
  let outcome
  try {
    await inbox.ask('ide.probe', {}, { timeoutMs: raw })
    outcome = 'resolved'
  } catch (e) { outcome = e.message }
  const elapsed = Number((performance.now() - t0).toFixed(3))
  inbox.dispose()
  try { await poller } catch {}
  const ok = elapsed >= 80 && elapsed < 500 && outcome.includes('within 120ms')
  results.push({
    case: `R2-03s timeoutMs='${raw}'`,
    expected: '非 number 回退 askTimeoutMs=120ms',
    actual: `elapsed=${elapsed}ms, outcome=${outcome}`,
    verdict: ok ? '符合契约' : '违反契约',
  })
  await new Promise(r => setTimeout(r, 5))
}
console.log(JSON.stringify(results, null, 2))
for (const r of results) if (r.verdict !== '符合契约') process.exitCode = 1
