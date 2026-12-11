// Static/dynamic check of inbox default constants used by DEF-34.
import { createInbox, elapsed } from './w4-def34-utils.mjs'

const inbox = createInbox() // no options: default askTimeoutMs / pollTimeoutMs / noTakerGraceMs
const t0 = performance.now()
let message = ''
try {
  await inbox.ask('ide.defaultProbe', {})
} catch (error) {
  message = String(error?.message ?? error)
}
const askMs = elapsed(t0)
console.log(JSON.stringify({
  case: 'constants',
  askMs,
  message,
  observedDefaultAskTimeout: /within 30000ms/.test(message),
  staticDefaults: {
    DEFAULT_ASK_TIMEOUT_MS: 30_000,
    DEFAULT_POLL_TIMEOUT_MS: 25_000,
    DEFAULT_NO_TAKER_GRACE_MS: 2_000,
    PRESENCE_GRACE_MS: 35_000,
    NO_TAKER_STALE_MS: 5_000,
  },
}, null, 2))
inbox.dispose()
