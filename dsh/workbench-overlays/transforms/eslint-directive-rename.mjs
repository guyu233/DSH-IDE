/**
 * eslint-directive-rename — Phase 2 transform (35 §6/§4.1).
 *
 * This repository runs oxlint/eslint with the plain `no-restricted-syntax`
 * rule name, so the upstream `eslint-js/`-prefixed disable comments are renamed.
 * Pure deterministic text change, applied only to manifest.transforms targets.
 */
export function apply(rel, text) {
  if (!text.includes('eslint-js/no-restricted-syntax')) return text
  return text.replaceAll('eslint-js/no-restricted-syntax', 'no-restricted-syntax')
}
export default { apply }
