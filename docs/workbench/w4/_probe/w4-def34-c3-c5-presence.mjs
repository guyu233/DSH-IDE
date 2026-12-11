// C3/C5 presence gate on current attach.mjs: shared registry stays empty even when IDE is live.
import { attachAgent } from '../../../../dsh-ide-plugin/agent/attach.mjs'
import { createCtx, createInbox } from './w4-def34-utils.mjs'

async function registeredWithPresence(live) {
  const inbox = createInbox({ pollTimeoutMs: 25_000 })
  if (live) await inbox.take(1)
  const fake = createCtx()
  attachAgent(fake.ctx, inbox)
  await new Promise((resolve) => setTimeout(resolve, 50))
  inbox.dispose()
  return fake.registered.map((tool) => tool.name).sort()
}

const offline = await registeredWithPresence(false)
const live = await registeredWithPresence(true)
console.log(JSON.stringify({
  case: 'C3/C5-presence',
  offline,
  live,
  expectedContract: 'shared registry stays Desktop-clean; no ide_* mounted by presence',
  verdict: offline.length === 0 && live.length === 0 ? '符合契约' : '违反契约',
}, null, 2))
