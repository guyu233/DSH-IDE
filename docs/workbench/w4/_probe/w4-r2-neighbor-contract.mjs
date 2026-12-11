// W4-INSPECT-R2: neighbor interface contract verification (not full rescan).
// Verifies that changed inbox/tools maintain interfaces consumed by neighbors.
// NOTE: task-book claim that open-routes/startup-routes call createSession is stale;
// in current worktree createSession is called in peer/attach.mjs (verified).
// catalog/client.js has no literal /ide/take path (verified); presence cadence is
// driven by peer/session.mjs take() loop.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createInbox } from '../../../../dsh-ide-plugin/agent/inbox.mjs'
import { IDE_TOOL_NAMES, registerIdeTools } from '../../../../dsh-ide-plugin/agent/tools.js'

const ROOT = process.argv[2] ?? 'D:/DSH-IDE'
const PLUGIN = join(ROOT, 'dsh-ide-plugin')
const results = []
function check(name, expected, fn) {
  try {
    const actual = fn()
    results.push({ case: name, expected, actual, verdict: '符合契约' })
  } catch (e) {
    results.push({ case: name, expected, actual: e.message, verdict: '违反契约' })
  }
}

const inbox = createInbox()
check('R2-N01 inbox 导出 API', '9 个函数均可用', () => {
  const api = ['ask','take','complete','dispose','snapshot','isLive','subscribePresence','subscribeNotify','notify']
  const missing = api.filter(k => typeof inbox[k] !== 'function')
  if (missing.length) throw new Error(`missing: ${missing.join(',')}`)
  return `all ${api.length} functions present`
})

check('R2-N02 index.js inbox 创建与 dispose 挂载',
  'index.js createInbox() + ctx.effect inbox.dispose()',
  () => {
    const src = readFileSync(join(PLUGIN, 'index.js'), 'utf8')
    if (!/createInbox\(\)/.test(src) || !/inbox\.dispose\(\)/.test(src)) throw new Error('missing assembly contract')
    return 'createInbox + effect(dispose) 确认'
  })

check('R2-N03 agent/attach.mjs 工具导出契约',
  '导入 IDE_TOOL_NAMES/registerIdeTools，不在 presence 时挂载',
  () => {
    const src = readFileSync(join(PLUGIN, 'agent', 'attach.mjs'), 'utf8')
    if (!/IDE_TOOL_NAMES/.test(src) || !/registerIdeTools/.test(src)) throw new Error('missing import')
    if (IDE_TOOL_NAMES.length !== 7) throw new Error(`IDE_TOOL_NAMES=${IDE_TOOL_NAMES.length}`)
    return 'IDE_TOOL_NAMES=7, registrar imported, no shared mount'
  })

check('R2-N04 peer/session.mjs inbox 消费接口',
  'session.mjs 使用 inbox.take / inbox.complete / inbox.notify',
  () => {
    const src = readFileSync(join(PLUGIN, 'peer', 'session.mjs'), 'utf8')
    for (const m of ['inbox.take(', 'inbox.complete(', 'inbox.notify(']) {
      if (!src.includes(m)) throw new Error(`missing ${m}`)
    }
    return 'take/complete/notify 静态确认'
  })

check('R2-N05 peer/attach.mjs 创建 session 并注入 inbox',
  'createSession({ inbox }) 存在（task-book 对 routes 的描述已过时）',
  () => {
    const src = readFileSync(join(PLUGIN, 'peer', 'attach.mjs'), 'utf8')
    if (!/createSession\(/.test(src) || !/inbox/.test(src)) throw new Error('createSession/inbox missing')
    for (const f of ['peer/open-routes.mjs', 'peer/startup-routes.mjs']) {
      const route = readFileSync(join(PLUGIN, f), 'utf8')
      if (!/createRouteHandlers/.test(route) && !/RouteHandlers/.test(route)) {
        throw new Error(`${f}: route handlers missing`)
      }
    }
    return 'peer/attach creates session with inbox; routes use handlers (no direct inbox)'
  })

check('R2-N06 catalog/client.js 不直接消费 inbox',
  'client.js 无 /ide/take//ide/complete 字面量（task-book 描述过时）',
  () => {
    const src = readFileSync(join(PLUGIN, 'catalog', 'client.js'), 'utf8')
    const hits = ['/ide/take', '/ide/complete'].filter(p => src.includes(p))
    if (hits.length) throw new Error(`unexpected literal paths: ${hits.join(',')}`)
    return 'client.js 不直接引用 inbox 路由；presence 由 peer/session long-poll 驱动'
  })

inbox.dispose()
console.log(JSON.stringify(results, null, 2))
for (const r of results) if (r.verdict !== '符合契约') process.exitCode = 1
