/**
 * product-brand-string — Phase 2 transform (35 §6/§4.1).
 *
 * The product surface names itself DSH-IDE; a handful of upstream user-facing
 * strings still say "VS Code". The rename is a pure deterministic text change,
 * applied only to the files listed in manifest.transforms (not globally: a
 * repository-wide rename would rewrite unrelated upstream copy).
 *
 * The longer phrase "Visual Studio Code" is rewritten first so "VS Code" never
 * leaves "Visual Studio DSH-IDE" behind (wave 2: the welcome walkthrough copy
 * uses both spellings and renames both).
 */
export function apply(rel, text) {
  if (!text.includes('VS Code') && !text.includes('Visual Studio Code')) return text
  return text.replaceAll('Visual Studio Code', 'DSH-IDE').replaceAll('VS Code', 'DSH-IDE')
}
export default { apply }
