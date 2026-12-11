// C5: attachAgent tool registration when presence=false (no poll, no recent take).
// Expected per ledger: Shared tools still mounted (2). Actual expectation: 0 tools.
import { attachAgent } from '../../../../dsh-ide-plugin/agent/attach.mjs'
import { createCtx, createInbox } from './w4-def34-utils.mjs'

const inbox = createInbox({ pollTimeoutMs: 25_000 })
const fake = createCtx()
const dispose = attachAgent(fake.ctx, inbox)
await new Promise((resolve) => setTimeout(resolve, 50))
const names = fake.registered.map((tool) => tool.name).sort()

console.log(JSON.stringify({
  case: 'C5',
  presenceLive: inbox.snapshot().live,
  registeredCount: names.length,
  names,
  expectedContract: 'Shared tools stay mounted without IDE: ide_scm_status + ide_terminal_tail (2)',
  verdict: (names.includes('ide_scm_status') && names.includes('ide_terminal_tail')) ? '符合契约' : '违反契约',
}, null, 2))
// attachAgent returns undefined; its injected effects are owned by ctx.dispose.
inbox.dispose()
