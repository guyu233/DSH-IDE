/**
 * product-brand-string — Phase 2 transform (35 §6/§4.1).
 *
 * The product surface names itself DSH-IDE; a handful of upstream user-facing
 * strings still say "VS Code". The rename is a pure deterministic text change,
 * applied only to the files listed in manifest.transforms (not globally: a
 * repository-wide rename would rewrite unrelated upstream copy).
 */
export function apply(rel, text) {
  if (!text.includes('VS Code')) return text
  return text.replaceAll('VS Code', 'DSH-IDE')
}
export default { apply }
