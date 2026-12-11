// W4-INSPECT-R2 §2: backpressure + dispose -> all waiters settled, no unhandledRejection, snapshot zeroed.
// Queue-full asks reject immediately with "queue is full" (before enqueue);
// only the maxPending outstanding waiters are rejected with "disposed" at dispose time.
import { createInbox } from '../../../../dsh-ide-plugin/agent/inbox.mjs'

const unhandled = []
const onUnhandled = r => unhandled.push(r)
process.on('unhandledRejection', onUnhandled)

const inbox = createInbox({ maxPending: 4, askTimeoutMs: 60_000, noTakerGraceMs: 60_000 })
const settled = []
for (let i = 0; i < 20; i += 1) {
  settled.push(inbox.ask('ide.case', { i }, { timeoutMs: 60_000 }).then(
    v => ({ ok: true, value: v }),
    e => ({ ok: false, message: e instanceof Error ? e.message : String(e) }),
  ))
}
const peak = inbox.snapshot()
inbox.dispose()
await new Promise(r => setImmediate(r))
const outcomes = await Promise.all(settled)
await new Promise(r => setTimeout(r, 10))
const after = inbox.snapshot()

const failedReasons = outcomes.filter(o => !o.ok).map(o => o.message)
const allSettled = outcomes.every(o => !o.ok)
const disposedCount = failedReasons.filter(m => m.includes('disposed')).length
const queueFullCount = failedReasons.filter(m => m.includes('queue is full')).length
const ok = peak.pending === 4 && peak.waiters === 4 && allSettled &&
  disposedCount === 4 && queueFullCount === 16 &&
  after.pending === 0 && after.waiters === 0 && after.pollers === 0 &&
  after.disposed === true && after.live === false && unhandled.length === 0

console.log(JSON.stringify({
  case: 'R2-02',
  expected: '满队列 dispose -> 4 个 pending waiter reject(disposed), 16 个超额 ask 立即 reject(queue full), snapshot 归零, unhandledRejection=0',
  actual: {
    peak, after, total: outcomes.length,
    rejectedDisposed: disposedCount,
    rejectedQueueFull: queueFullCount,
    unhandledRejection: unhandled.length,
  },
  verdict: ok ? '符合契约' : '违反契约',
}, null, 2))
process.off('unhandledRejection', onUnhandled)
if (!ok) process.exitCode = 1
