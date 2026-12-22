/**
 * chatcontracts-agenthost-path — Phase 2 transform (35 §6/§4.1).
 *
 * Upstream module specifiers point at the stock `platform/agentHost/...` tree
 * (relative forms like `../../platform/agentHost/...` and `../../agentHost/...`);
 * DSH ships its own `platform/chatContracts/...` (269 new-files) instead.
 * Rewriting the specifier segment is a pure, deterministic, idempotent text
 * transform — no stock file is hand-edited.
 *
 * Targeted at the 18 upstream files whose alias rewrite was previously carried
 * as single-line patches (manifest.transforms targets).
 */
const FROM = '/agentHost/'
const TO = '/chatContracts/'

export function apply(rel, text) {
  if (!text.includes(FROM)) return text
  return text.replaceAll(FROM, TO)
}

export default { apply }
