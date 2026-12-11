// W4-INSPECT-R2 §3: timeout gate regression with 10 input classes.
// Non-finite / <=0 -> injected askTimeoutMs (120ms). 2**31 -> clamp to 2147483647 (must not be 1ms).
// 2**31-1 -> unchanged. String/null/undefined -> fallback to injected askTimeoutMs.
import { performance } from 'node:perf_hooks'
import { createInbox } from '../../../../dsh-ide-plugin/agent/inbox.mjs'

const results = []
const INJECTED = 120
const GRACE = 5_000 // large: only ask timer can fire for fallback cases

async function measure(raw) {
  const inbox = createInbox({ askTimeoutMs: INJECTED, noTakerGraceMs: GRACE, maxPending: 64 })
  const poller = inbox.take(10_000)
  const t0 = performance.now()
  let outcome
  try {
    await inbox.ask('ide.probe', { raw: String(raw) }, { timeoutMs: raw })
    outcome = 'resolved'
  } catch (e) {
    outcome = e instanceof Error ? e.message : String(e)
  }
  const elapsedMs = Number((performance.now() - t0).toFixed(3))
  inbox.dispose()
  try { await poller } catch {}
  return { raw, elapsedMs, outcome }
}

// Cases where fallback to INJECTED=120ms is expected.
const fallback = [NaN, Infinity, -Infinity, -1, 0, '10', null, undefined]
for (const raw of fallback) {
  const r = await measure(raw)
  await new Promise(resolve => setTimeout(resolve, 5))
  const label = raw === null ? 'null' : raw === undefined ? 'undefined' : String(raw)
  const ok = r.outcome.includes(`within ${INJECTED}ms`) && r.elapsedMs >= 80 && r.elapsedMs < 500
  results.push({
    case: `R2-03 timeoutMs=${label}`,
    expected: `落到 askTimeoutMs=${INJECTED}ms，实测 >=80ms <500ms，错误含 within ${INJECTED}ms`,
    actual: `elapsed=${r.elapsedMs}ms, outcome=${r.outcome}`,
    verdict: ok ? '符合契约' : '违反契约',
  })
}

// Huge timeouts: active poller consumes job (pending=0, waiter alive). Abort after 250ms.
// Correct clamp means no rejection before abort (no 1ms/120ms fast fail) and waiter still live.
for (const [label, raw] of [['2**31', 2 ** 31], ['2**31-1', 2 ** 31 - 1]]) {
  const inbox = createInbox({ askTimeoutMs: INJECTED, noTakerGraceMs: GRACE, maxPending: 64 })
  const poller = inbox.take(10_000)
  const ac = new AbortController()
  const t0 = performance.now()
  const p = inbox.ask('ide.probe', { raw: label }, { timeoutMs: raw, signal: ac.signal })
    .then(v => ({ status: 'resolved', value: v }), e => ({ status: 'rejected', message: e.message }))
  await new Promise(r => setTimeout(r, 250))
  const beforeAbort = inbox.snapshot()
  ac.abort()
  const outcome = await p
  const elapsedMs = Number((performance.now() - t0).toFixed(3))
  inbox.dispose()
  try { await poller } catch {}
  const ok = beforeAbort.waiters === 1 &&
    outcome.status === 'rejected' && outcome.message.includes('cancelled') &&
    elapsedMs >= 200 && elapsedMs < 2000
  results.push({
    case: `R2-03 timeoutMs=${label}`,
    expected: `钳到 2147483647（250ms 内不得 1ms 快失败，也不得 120ms 超时；abort 前 waiter 仍存活）`,
    actual: `elapsed=${elapsedMs}ms, beforeAbort=${JSON.stringify(beforeAbort)}, outcome=${JSON.stringify(outcome)}`,
    verdict: ok ? '符合契约' : '违反契约',
  })
}

console.log(JSON.stringify(results, null, 2))
for (const r of results) if (r.verdict !== '符合契约') process.exitCode = 1
