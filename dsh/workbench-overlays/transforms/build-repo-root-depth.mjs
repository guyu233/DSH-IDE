/**
 * build-repo-root-depth — Phase 2 transform (35 §6/§4.1).
 *
 * The workbench tree lives under `packages/workbench/` instead of the repo root,
 * so upstream build scripts that derive the repository root from `import.meta.dirname`
 * must go two levels deeper. This is a pure deterministic rewrite of the repo-root
 * expressions (dirname chains and `join/resolve(import.meta.dirname, '..', '..')`);
 * it replaces the 13 identical single-line patches in manifest.transforms.
 */
export function apply(rel, text) {
  let out = text
  out = out.replace(/(?:path\.dirname\()+(?:import\.meta\.dirname)(?:\))+/g, (all) => {
    const n = (all.match(/path\.dirname\(/g) || []).length
    return 'path.dirname('.repeat(n + 2) + 'import.meta.dirname' + ')'.repeat(n + 2)
  })
  out = out.replace(/path\.(join|resolve)\(import\.meta\.dirname, '\.\.', '\.\.'\)/g, "path.$1(import.meta.dirname, '..', '..', '..', '..')")
  out = out.replace(/path\.(join|resolve)\(import\.meta\.dirname, '\.\.\/\.\.'\)/g, "path.$1(import.meta.dirname, '../../../..')")
  return out
}

export default { apply }
