/**
 * stock-chat-peel-registrations — Phase 2 transform (35 §6/§4.1).
 *
 * Stock Chat/AI product entry points are disabled in the workbench mains (W1-CUT).
 * A handful of non-chat contributions still register leftover stock-chat context
 * providers. Those registrations are dead: the chat context services resolve to the
 * DSH null facades (stockAiNullServices). This transform removes the import and the
 * registration line, identified by the contribution class name, then cleans up any
 * import specifier in the same file that becomes unused (search.contribution.ts only
 * used `registerWorkbenchContribution2`/`WorkbenchPhase` for the removed registration).
 *
 * The corresponding contribution files (debugChatIntegration.ts, markersChatContext.ts,
 * searchChatContext.ts, testingChatIntegration.ts, testingChatAgentTool.ts) are pruned
 * by batch19, so removing these lines is required for a clean tree.
 */
const TOKENS = {
  'src/vs/workbench/contrib/debug/browser/debug.contribution.ts': ['DebugChatContextContribution'],
  'src/vs/workbench/contrib/markers/browser/markers.contribution.ts': ['MarkerChatContextContribution'],
  'src/vs/workbench/contrib/search/browser/search.contribution.ts': ['SearchChatContextContribution'],
  'src/vs/workbench/contrib/testing/browser/testing.contribution.ts': ['TestingChatAgentToolContribution', 'TestingChatContextContribution'],
}

const IMPORT_RE = /^import\s*\{([^}]*)\}\s*from\s*(['"][^'"]*contributions\.js['"]);?\s*$/

function dropUnusedSpecifiers(lines) {
  const body = lines.join('\n')
  const out = lines.slice()
  for (let i = 0; i < out.length; i++) {
    const m = out[i].match(IMPORT_RE)
    if (!m) continue
    const names = m[1].split(',').map((s) => s.trim()).filter(Boolean)
    if (!names.length) continue
    const rest = out.filter((_, j) => j !== i).join('\n')
    const kept = names.filter((n) => new RegExp('\\b' + n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b').test(rest))
    if (kept.length === names.length) continue
    if (kept.length === 0) { out.splice(i, 1); i-- } else out[i] = `import { ${kept.join(', ')} } from ${m[2]};`
  }
  return out
}

export function apply(rel, text) {
  const key = String(rel).replace(/\\/g, '/')
  const tokens = TOKENS[key]
  if (!tokens) return text
  const filtered = text.split('\n').filter((line) => !tokens.some((t) => line.includes(t)))
  return dropUnusedSpecifiers(filtered).join('\n')
}

export default { apply }

