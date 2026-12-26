/**
 * terminal-chat-context-peel — Phase 2 transform (35 §6/§4.1).
 *
 * DSH-IDE does not ship the stock terminal-chat contribution (terminal.chat /
 * chatAgentTools are peeled), so the `ChatHasHiddenTerminals` context key it publishes
 * never becomes true. Two terminal files still gate UI on that key; the gate is
 * replaced with `ContextKeyExpr.true()` (keep showing the actions) and the import of
 * the peeled re-export module is dropped. Other `ContextKeyExpr.not(...)` uses in these
 * files are left untouched, so the rewrite is pinned to the exact key name.
 *
 * Absorbs 2 patches: 781 (terminalMenus), 783 (terminalContextKey).
 */
const IMPORT_LINE = "import { TerminalContribContextKeyStrings } from '../terminalContribExports.js';\n"
const FROM = 'ContextKeyExpr.not(TerminalContribContextKeyStrings.ChatHasHiddenTerminals),'
const TO = 'ContextKeyExpr.true(),'
const TARGETS = [
  'src/vs/workbench/contrib/terminal/browser/terminalMenus.ts',
  'src/vs/workbench/contrib/terminal/common/terminalContextKey.ts',
]

export function apply(rel, text) {
  const key = String(rel).replace(/\\/g, '/')
  if (!TARGETS.includes(key)) return text
  let out = text.split(IMPORT_LINE).join('')
  out = out.split(FROM).join(TO)
  return out
}

export default { apply }
