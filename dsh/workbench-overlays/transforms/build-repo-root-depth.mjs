/**
 * build-repo-root-depth — Phase 2 transform (35 §6/§4.1).
 *
 * The workbench tree lives under `packages/workbench/` instead of the repo root, so
 * upstream build scripts that derive the repository root from `import.meta.dirname`
 * must go two levels deeper, and repo-root-relative literals must gain the
 * `packages/workbench/` prefix. Both are pure deterministic rewrites.
 *
 * 1) `depth()` — repo-root expressions (dirname chains and join/resolve(import.meta.dirname, '..', '..')).
 *    Balanced: the generated call keeps the exact number of closing parens the upstream
 *    expression had, so wrappers like `fs.realpathSync(...)` still parse.
 * 2) per-file literal table — the remaining repo-root-relative paths in the targets
 *    (product.json, src/vscode-dts, extensions/<id>, build/checksums, comment examples).
 *
 * Together these replace 25 single-purpose patches (13 + 12 measured 2026-12-25).
 * 2026-12-27 (batch28): the tsconfig base typings path joins the literal table
 * (src/tsconfig.base.json: ../.build -> ../../../.build).
 */
const LITERALS = {
  'src/tsconfig.base.json': [['"../.build/typings/electron.d.ts"', '"../../../.build/typings/electron.d.ts"']],
  'build/lib/chromiumSource.ts': [["from '../../cgmanifest.json'", "from '../../../../cgmanifest.json'"]],
  'build/lib/monaco-api.ts': [["from '../../tsfmt.json'", "from '../../../../tsfmt.json'"]],
  'build/lib/electronVersion.ts': [["path.join(repoRoot, 'product.json')", "path.join(repoRoot, 'packages/workbench/product.json')"]],
  'build/lib/dependencies.ts': [[' * `remote`).', ' * `build`).']],
  'build/lib/extractExtensionPoints.ts': [["path.join(rootDir, 'src')", "path.join(rootDir, 'packages/workbench/src')"]],
  'build/npm/cloudSandboxSetup.ts': [["['package.json', 'remote/package.json']", "['package.json']"]],
  'build/npm/electronTypes.ts': [["path.join(root, 'build', 'checksums', 'electron.txt')", "path.join(root, 'packages', 'workbench', 'build', 'checksums', 'electron.txt')"]],
  'build/dictation-runtime/common.ts': [
    ['`src/vs/platform/localTranscription/node/foundryLocalRuntime.ts`', '`packages/workbench/src/vs/platform/localTranscription/node/foundryLocalRuntime.ts`'],
    ['`src/vs/base/common/product.ts`', '`packages/workbench/src/vs/base/common/product.ts`'],
  ],
  'build/lib/extensionTarget.ts': [['`src/vs/platform/extensions/common/extensions.ts`', '`packages/workbench/src/vs/platform/extensions/common/extensions.ts`']],
  'build/lib/apiProposalNames.ts': [
    ["'src/vscode-dts/**'", "'packages/workbench/src/vscode-dts/**'"],
    ["path.join(repoRoot, 'src', 'vscode-dts')", "path.join(repoRoot, 'packages/workbench/src', 'vscode-dts')"],
    ["path.join(repoRoot, 'src', 'vs', 'platform', 'extensions', 'common', 'extensionsApiProposals.ts')", "path.join(repoRoot, 'packages/workbench/src', 'vs', 'platform', 'extensions', 'common', 'extensionsApiProposals.ts')"],
  ],
  'build/next/nls-plugin.ts': [['from "src/vs/editor/editor.ts"', 'from "packages/workbench/src/vs/editor/editor.ts"']],
  'build/npm/update-all-grammars.ts': [['cwd: `extensions/${extension}`', 'cwd: `packages/workbench/extensions/${extension}`']],
}

function depth(text) {
  let out = text
  out = out.replace(/((?:path\.dirname\()+)import\.meta\.dirname(\)+)/g, (all, open, close) => {
    const n = (open.match(/path\.dirname\(/g) || []).length
    return 'path.dirname('.repeat(n + 2) + 'import.meta.dirname' + ')'.repeat(n + 2) + close.slice(n)
  })
  out = out.replace(/path\.(join|resolve)\(import\.meta\.dirname, '\.\.', '\.\.'\)/g, "path.$1(import.meta.dirname, '..', '..', '..', '..')")
  out = out.replace(/path\.(join|resolve)\(import\.meta\.dirname, '\.\.\/\.\.'\)/g, "path.$1(import.meta.dirname, '../../../..')")
  return out
}

export function apply(rel, text) {
  const key = String(rel).replace(/\\/g, '/')
  let out = depth(text)
  for (const [from, to] of (LITERALS[key] || [])) out = out.split(from).join(to)
  return out
}

export default { apply }
