/**
 * sourcemap-ignore — Phase 2 transform (35 §6/§4.1).
 *
 * Three bundled language-feature extensions append two ignore patterns so the built
 * VSIX does not ship source map files. Pure text insertion at a fixed anchor
 * (the tsbuildinfo ignore line); upstream keeps the same anchor across all three files.
 *
 * Absorbs 3 patches: 121, 122, 123.
 */
const TARGETS = new Set([
  'extensions/html-language-features/.vscodeignore',
  'extensions/json-language-features/.vscodeignore',
  'extensions/markdown-language-features/.vscodeignore',
])
const ANCHOR = '**/*.tsbuildinfo'

export function apply(rel, text) {
  if (!TARGETS.has(String(rel).replace(/\\/g, '/'))) return text
  if (text.includes('**/*.js.map')) return text
  const lines = text.split('\n')
  const i = lines.findIndex((l) => l.trim() === ANCHOR)
  if (i < 0) return text
  lines.splice(i + 1, 0, '**/*.js.map', '**/*.css.map')
  return lines.join('\n')
}

export default { apply }
