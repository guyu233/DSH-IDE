// C6: 200 concurrent asks with no poller, inside presence grace.
// Expected (contract §0.0): bounded queue/backpressure. Actual expectation: no cap.
import { createInbox } from '../../../../dsh-ide-plugin/agent/inbox.mjs'
import { elapsed } from './w4-def34-utils.mjs'

const N = 200
const inbox = createInbox({ pollTimeoutMs: 25_000, askTimeoutMs: 30_000, noTakerGraceMs: 2_000 })
const before = process.memoryUsage().heapUsed
const settled = []
const t0 = performance.now()
for (let i = 0; i < N; i += 1) {
  settled.push(inbox.ask('ide.diagnostics', { i }, { timeoutMs: 30_000 }).then(
    (v) => ({ ok: true, v }),
    (e) => ({ ok: false, message: e instanceof Error ? e.message : String(e) }),
  ))
}
const peak = inbox.snapshot()
const afterEnqueue = elapsed(t0)
const results = await Promise.all(settled)
const settleMs = elapsed(t0)
const after = process.memoryUsage().heapUsed
const noTakerFailures = results.filter((r) => !r.ok && r.message.includes('no editor peer is polling')).length
const queueFullFailures = results.filter((r) => !r.ok && r.message.includes('inbox queue is full')).length
const otherFailures = results.filter((r) => !r.ok && !r.message.includes('no editor peer is polling') && !r.message.includes('inbox queue is full')).length
const bounded = peak.pending <= 256 && peak.waiters <= 256 && queueFullFailures >= N - 256
console.log(JSON.stringify({
  case: 'C6',
  concurrentAsks: N,
  afterEnqueue,
  peakSnapshot: peak,
  settleMs,
  noTakerFailures,
  queueFullFailures,
  otherFailures,
  heapUsedDeltaBytes: after - before,
  bounded,
  expectedContract: 'bounded queue/backpressure (contract §0.0 additive isolation)',
  verdict: bounded ? '符合契约' : '违反契约',
}, null, 2))
inbox.dispose()
