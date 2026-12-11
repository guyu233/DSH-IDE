// W4-INSPECT-R2 §1: backpressure <-> presence interaction.
import assert from 'node:assert/strict'
import { performance } from 'node:perf_hooks'
import { createInbox } from '../../../../dsh-ide-plugin/agent/inbox.mjs'

const ms = () => Number(performance.now().toFixed(3))
const results = []
function record(name, expected, actual, ok) {
  results.push({ case: name, expected, actual, verdict: ok ? '符合契约' : '违反契约' })
}

// A: fill queue without poller; presence must stay false for fresh asks.
{
  const inbox = createInbox({ maxPending: 2, askTimeoutMs: 60_000, noTakerGraceMs: 60_000 })
  const presence = []
  const off = inbox.subscribePresence(v => presence.push(v))
  const p1 = inbox.ask('ide.case', { n: 1 }, { timeoutMs: 60_000 }).catch(e => `rejected:${e.message}`)
  const p2 = inbox.ask('ide.case', { n: 2 }, { timeoutMs: 60_000 }).catch(e => `rejected:${e.message}`)
  const p3 = inbox.ask('ide.case', { n: 3 }, { timeoutMs: 60_000 }).catch(e => `rejected:${e.message}`)
  const full = inbox.snapshot()
  const isLiveAfterFull = inbox.isLive()
  const v3 = await p3
  record('R2-01a 满队列时 isLive()', 'false（新 ask 不让 presence 变真）',
    `snapshot=${JSON.stringify(full)}, isLive=${isLiveAfterFull}, p3=${v3}`,
    isLiveAfterFull === false && full.pending === 2 && full.waiters === 2 && String(v3).includes('inbox queue is full'))
  p1.catch?.(() => {})
  p2.catch?.(() => {})
  inbox.dispose()
  await Promise.allSettled([p1, p2, p3])
  off()
}

// B: take() drains queue -> presence recovers true; completed ask resolves.
{
  const inbox = createInbox({ maxPending: 2, askTimeoutMs: 60_000, noTakerGraceMs: 60_000 })
  const presence = []
  const off = inbox.subscribePresence(v => presence.push(v))
  const p1 = inbox.ask('ide.case', { n: 1 }, { timeoutMs: 60_000 })
  const p2 = inbox.ask('ide.case', { n: 2 }, { timeoutMs: 60_000 })
  const before = inbox.snapshot()
  const job1 = await inbox.take(200)
  const job2 = await inbox.take(200)
  const afterTake = inbox.snapshot()
  const isLiveAfterTake = inbox.isLive()
  inbox.complete({ id: job1.id, ok: true, value: { n: 1 } })
  inbox.complete({ id: job2.id, ok: true, value: { n: 2 } })
  const results12 = await Promise.all([p1, p2])
  record('R2-01b take() 清空队列后 presence 恢复',
    'isLive=true, presence 含 true, 两个 ask resolved',
    `before=${JSON.stringify(before)}, afterTake=${JSON.stringify(afterTake)}, isLive=${isLiveAfterTake}, presence=${JSON.stringify(presence)}, results=${JSON.stringify(results12)}`,
    isLiveAfterTake === true && presence.includes(true) && afterTake.pending === 0 &&
    results12.length === 2 && results12.every(r => r && typeof r === 'object'))
  inbox.dispose()
  off()
}

console.log(JSON.stringify(results, null, 2))
for (const r of results) if (r.verdict !== '符合契约') process.exitCode = 1
