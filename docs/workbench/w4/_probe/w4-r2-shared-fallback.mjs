// W4-INSPECT-R2 §5: Shared tools instant downgrade (<50ms) + legacy fallback.
import assert from 'node:assert/strict'
import { performance } from 'node:perf_hooks'
import { registerIdeTools } from '../../../../dsh-ide-plugin/agent/tools.js'

const results = []
const api = { defineTool: d => d }
const mkTools = () => {
  const defs = []
  return { defs, service: { register: d => { defs.push(d); return () => {} } } }
}

// isLive() === false: both Shared tools return unavailable synchronously without asking.
{
  const t = mkTools()
  let askCalls = 0
  const dead = { isLive: () => false, ask: async () => { askCalls += 1; throw new Error('must not call') } }
  const dispose = registerIdeTools(t.service, dead, api)
  const byName = Object.fromEntries(t.defs.map(d => [d.name, d]))
  for (const name of ['ide_scm_status', 'ide_terminal_tail']) {
    const t0 = performance.now()
    const result = await byName[name].execute({}, {})
    const elapsed = Number((performance.now() - t0).toFixed(3))
    const ok = elapsed < 50 && result.available === false &&
      result.reason === 'no IDE editor peer is polling'
    results.push({
      case: `R2-05 ${name} isLive=false`,
      expected: '<50ms 返回 {available:false, reason:"no IDE editor peer is polling"}，ask 不调用',
      actual: `elapsed=${elapsed}ms, result=${JSON.stringify(result)}, askCalls=${askCalls}`,
      verdict: ok && askCalls === 0 ? '符合契约' : '违反契约',
    })
  }
  dispose()
}
await new Promise(r => setTimeout(r, 5))

// isLive missing (legacy inbox shape): ask + catch fallback.
{
  const t = mkTools()
  let askCalls = 0
  const legacy = { ask: async () => { askCalls += 1; throw new Error('legacy failure') } }
  const dispose = registerIdeTools(t.service, legacy, api)
  const byName = Object.fromEntries(t.defs.map(d => [d.name, d]))
  const result = await byName.ide_scm_status.execute({}, {})
  const ok = result.available === false && result.reason === 'legacy failure' && askCalls === 1
  results.push({
    case: 'R2-05 无 isLive 回退',
    expected: '走 ask + catch，返回 {available:false, reason:"legacy failure"}，askCalls=1',
    actual: `result=${JSON.stringify(result)}, askCalls=${askCalls}`,
    verdict: ok ? '符合契约' : '违反契约',
  })
  dispose()
}

console.log(JSON.stringify(results, null, 2))
for (const r of results) if (r.verdict !== '符合契约') process.exitCode = 1
