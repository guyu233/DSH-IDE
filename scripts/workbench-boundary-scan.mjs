#!/usr/bin/env node
/**
 * Stage-0 static import boundary probe for packages/workbench/src/vs.
 *
 * Enforces docs/architecture/04-Workbench契约基线.md §5.1 and
 * docs/archive/workbench-rewrite/20-Workbench模块全量重写方案.md §3.1:
 * - vs/dsh may import only vs/dsh, vs/workbench, vs/platform, vs/base, vs/editor
 * - stock workbench/platform/base/editor must never import vs/dsh
 * - vs/dsh must not import Host src or DSH client src
 * - vs/code may import vs/dsh only through a registered hook allowlist
 */

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, extname, join, posix, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'

export const RULES = Object.freeze({
  DSH_IMPORTS_HOST_SRC: 'dsh-imports-host-src',
  DSH_IMPORTS_CLIENT_SRC: 'dsh-imports-client-src',
  DSH_IMPORTS_DISALLOWED_VS_LAYER: 'dsh-imports-disallowed-vs-layer',
  STOCK_IMPORTS_DSH: 'stock-imports-dsh',
  CODE_IMPORTS_DSH_UNREGISTERED: 'code-imports-dsh-unregistered',
})

export const CODE_HOOK_ALLOWLIST = Object.freeze([])

/**
 * Registered renderer assembly-root HOOK entries (WB-Q1/Q2/Q22).
 *
 * The stock renderer entry `workbench.desktop.main.ts` is the module-graph root
 * that actually loads the Workbench bundle (the `vs/code` bootstrap only does a
 * runtime `import(workbenchUrl)` of it). A `vs/code` -> `vs/dsh` static import
 * would be bundled into the separate 15 KB bootstrap bundle and duplicate the
 * platform DI/registry modules, so the single registered HOOK lives on the
 * Workbench entry that owns the same module graph. Every other stock file
 * (workbench/platform/editor/base, including `contrib/dsh`) is still forbidden
 * from importing `vs/dsh`; only the exact file + specifier pair below passes.
 * Mirrored into `.build/ledgers/workbench-boundary.json` (`gen-ledgers.mjs`)
 * and docs/方案/03-补丁台账.md.
 */
export const ENTRY_HOOK_ALLOWLIST = Object.freeze([
  Object.freeze({
    file: 'packages/workbench/src/vs/workbench/workbench.desktop.main.ts',
    specifier: '../dsh/assembly/entry.js',
  }),
])

const VS_ROOT = 'packages/workbench/src/vs'
const HOST_SRC_PREFIX = 'packages/host/src/'
const CLIENT_SRC_PREFIX = 'dsh/client/'

const ALLOWED_DSH_PREFIXES = [
  `${VS_ROOT}/dsh/`,
  `${VS_ROOT}/workbench/`,
  `${VS_ROOT}/platform/`,
  `${VS_ROOT}/base/`,
  `${VS_ROOT}/editor/`,
]

const STOCK_PREFIXES = [
  `${VS_ROOT}/workbench/`,
  `${VS_ROOT}/platform/`,
  `${VS_ROOT}/editor/`,
  `${VS_ROOT}/base/`,
]

const SOURCE_EXTENSIONS = ['.ts', '.tsx']
const WALK_EXTENSIONS = [...SOURCE_EXTENSIONS, '.d.ts']
const TS_EXTENSION_PATTERN = /\.tsx?$/i
const JS_EXTENSION_PATTERN = /\.jsx?$/i
const DECLARATION_EXTENSION_PATTERN = /\.d\.ts$/i

const IMPORT_LAYOUT_FALLBACKS = [
  { specifier: /^\.\.\/\.\.\/services\/workingCopy\/browser\//, target: `${VS_ROOT}/workbench/services/workingCopy/electron-browser/` },
]

function toPosix(value) {
  return String(value).replace(/\\/g, '/')
}

function normalizeRepoPath(value) {
  const parts = []
  for (const part of toPosix(value).split('/')) {
    if (part === '' || part === '.') continue
    if (part === '..') {
      if (parts.length > 0 && parts[parts.length - 1] !== '..') parts.pop()
      else parts.push('..')
      continue
    }
    parts.push(part)
  }
  return parts.join('/')
}

function stripSourceExtension(value) {
  return value.replace(TS_EXTENSION_PATTERN, '')
}

/**
 * Hook allowlist keys compare TypeScript source paths. The real tree writes
 * `.js` specifiers (VS Code ESM convention) while in-memory fixtures and
 * `.ts`-style probes use `.ts`; normalize both so the registered HOOK matches
 * the actual source form and the probe form identically.
 */
function hookPathKey(value) {
  return stripSourceExtension(stripSourceExtension(normalizeRepoPath(value)).replace(JS_EXTENSION_PATTERN, ''))
}

function canonicalPathKey(value) {
  return stripSourceExtension(normalizeRepoPath(value))
}

/**
 * TypeScript sources are commonly imported as `.js` (VS Code convention) or
 * with no extension. Return the concrete candidates we are willing to resolve;
 * an empty array means "not a TS module import" and the specifier is ignored.
 */
function candidatePathsFor(baseValue) {
  const base = normalizeRepoPath(baseValue)
  if (JS_EXTENSION_PATTERN.test(base)) {
    const stem = base.replace(JS_EXTENSION_PATTERN, '')
    return [`${stem}.ts`, `${stem}.tsx`, `${stem}.d.ts`, base]
  }
  if (TS_EXTENSION_PATTERN.test(base)) {
    return [base]
  }
  if (extname(base)) {
    return []
  }
  return [`${base}.ts`, `${base}.tsx`]
}

function resolveCandidatePath(baseValue, options) {
  const candidates = candidatePathsFor(baseValue)
  if (candidates.length === 0) return null

  if (options.files) {
    return {
      target: canonicalPathKey(candidates[0]),
      exists: true,
      targetFile: null,
    }
  }

  for (const candidate of candidates) {
    const absCandidate = resolve(options.repoRoot, candidate)
    if (!existsSync(absCandidate)) continue
    return {
      target: canonicalPathKey(candidate),
      exists: true,
      targetFile: absCandidate,
    }
  }

  return {
    target: canonicalPathKey(candidates[0]),
    exists: false,
    targetFile: null,
  }
}

function isUnder(path, prefix) {
  return path.startsWith(prefix)
}

function isUnderAny(path, prefixes) {
  return prefixes.some((prefix) => isUnder(path, prefix))
}

function kindOf(fromPath) {
  const path = normalizeRepoPath(fromPath)
  if (isUnder(path, `${VS_ROOT}/dsh/`)) return 'dsh'
  if (isUnder(path, `${VS_ROOT}/code/`)) return 'code'
  if (STOCK_PREFIXES.some((prefix) => isUnder(path, prefix))) return 'stock'
  return 'other'
}

function walkTypescriptFiles(absDir, acc = []) {
  for (const entry of readdirSync(absDir, { withFileTypes: true })) {
    const absPath = join(absDir, entry.name)
    if (entry.isDirectory()) {
      walkTypescriptFiles(absPath, acc)
    } else if (entry.isFile() && WALK_EXTENSIONS.some((extension) => entry.name.toLowerCase().endsWith(extension))) {
      acc.push(absPath)
    }
  }
  return acc
}

function specifierText(node) {
  if (node && (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node))) {
    return node.text
  }
  return null
}

function collectSpecifiers(text, fileName) {
  const sourceFile = ts.createSourceFile(fileName, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS)
  const found = []

  function add(node, kind) {
    const specifier = specifierText(node)
    if (specifier === null) return
    const { line } = sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile))
    found.push({ specifier, kind, line: line + 1 })
  }

  function visit(node) {
    if (ts.isImportDeclaration(node)) {
      add(node.moduleSpecifier, 'import')
      return
    }
    if (ts.isExportDeclaration(node)) {
      if (node.moduleSpecifier) add(node.moduleSpecifier, 'export')
      return
    }
    if (ts.isImportEqualsDeclaration(node) && ts.isExternalModuleReference(node.moduleReference)) {
      add(node.moduleReference.expression, 'import-equals')
    }
    if (ts.isCallExpression(node)) {
      const expression = node.expression
      const firstArgument = node.arguments[0]
      if (expression.kind === ts.SyntaxKind.ImportKeyword && firstArgument) {
        add(firstArgument, 'dynamic-import')
      } else if (ts.isIdentifier(expression) && expression.text === 'require' && firstArgument) {
        add(firstArgument, 'require')
      }
    }
    ts.forEachChild(node, visit)
  }

  visit(sourceFile)
  return found
}

function resolveRelativeSpecifier(fromPath, specifier, options) {
  const fromDir = posix.dirname(normalizeRepoPath(fromPath))
  const joined = normalizeRepoPath(posix.join(fromDir, specifier))
  if (options.files) {
    return resolveCandidatePath(joined, options)
  }

  // VS Code sources import by final output layout (e.g. workbench/browser/foo
  // -> vs/workbench/foo). Try the literal target first, then progressively
  // climb from the importing directory to `vs/` so those specifiers resolve
  // without hard-coded layer exceptions.
  const literal = resolveCandidatePath(joined, options)
  if (literal?.exists) return literal

  for (const fallback of IMPORT_LAYOUT_FALLBACKS) {
    if (!fallback.specifier.test(specifier)) continue
    const rewritten = specifier.replace(fallback.specifier, fallback.target)
    const fallbackBase = normalizeRepoPath(rewritten)
    const resolvedFallback = resolveCandidatePath(fallbackBase, options)
    if (resolvedFallback?.exists) return resolvedFallback
  }

  // Climb one directory at a time: the remaining `../` segments are resolved
  // against the new base, mirroring output-relative imports such as
  // `workbench/browser/parts/auxiliarybar/test/browser -> vs/workbench/services`.
  const vsPrefix = `${VS_ROOT}/`
  if (fromDir.startsWith(vsPrefix)) {
    const vsTail = fromDir.slice(vsPrefix.length)
    const segments = vsTail.split('/')
    for (let index = segments.length - 1; index >= 0; index -= 1) {
      const shortBase = normalizeRepoPath(posix.join(VS_ROOT, ...segments.slice(0, index), specifier))
      const short = resolveCandidatePath(shortBase, options)
      if (short?.exists) return short
    }
  }

  return literal
}

function resolveRepoSpecifier(specifier, options) {
  return resolveCandidatePath(specifier, options)
}

function resolveSpecifier(fromPath, specifier, options) {
  if (specifier.startsWith('.')) {
    return resolveRelativeSpecifier(fromPath, specifier, options)
  }
  const normalized = normalizeRepoPath(specifier)
  if (normalized.startsWith('packages/') || normalized.startsWith('dsh/')) {
    return resolveRepoSpecifier(specifier, options)
  }
  return null
}

function isHookRegistered(fromPath, specifier, allowlist) {
  const from = hookPathKey(fromPath)
  const spec = hookPathKey(specifier)
  return allowlist.some((entry) => {
    if (!entry || typeof entry !== 'object') return false
    return hookPathKey(entry.file) === from
      && hookPathKey(entry.specifier) === spec
  })
}

function classifyEdge(fromPath, specifier, kind, resolved, allowlist, entryHookAllowlist = ENTRY_HOOK_ALLOWLIST) {
  if (!resolved) return { violation: null }
  const target = resolved.target
  const fromKind = kindOf(fromPath)

  const violation = (rule, reason) => ({
    from: normalizeRepoPath(fromPath),
    specifier,
    target,
    rule,
    reason,
  })

  if (fromKind === 'dsh') {
    if (isUnder(target, HOST_SRC_PREFIX)) {
      return { violation: violation(RULES.DSH_IMPORTS_HOST_SRC, 'vs/dsh must not import packages/host/src internal implementation') }
    }
    if (isUnder(target, CLIENT_SRC_PREFIX) && target.includes('/src/')) {
      return { violation: violation(RULES.DSH_IMPORTS_CLIENT_SRC, 'vs/dsh must not import dsh/client/**/src source') }
    }
    if (!isUnderAny(target, ALLOWED_DSH_PREFIXES)) {
      return { violation: violation(RULES.DSH_IMPORTS_DISALLOWED_VS_LAYER, `vs/dsh import target outside allowed VS layers: ${target}`) }
    }
    return { violation: null }
  }

  const importsDsh = isUnder(target, `${VS_ROOT}/dsh/`)
  if (!importsDsh) return { violation: null }

  if (fromKind === 'stock') {
    if (isHookRegistered(fromPath, specifier, entryHookAllowlist)) return { violation: null }
    return { violation: violation(RULES.STOCK_IMPORTS_DSH, `stock VS layer must not import vs/dsh via ${kind}`) }
  }

  if (fromKind === 'code') {
    if (isHookRegistered(fromPath, specifier, allowlist)) return { violation: null }
    return { violation: violation(RULES.CODE_IMPORTS_DSH_UNREGISTERED, 'vs/code -> vs/dsh import requires a registered HOOK allowlist entry') }
  }

  return { violation: null }
}

/**
 * Scan TypeScript sources under packages/workbench/src/vs. When `files` is
 * supplied, scan exactly those in-memory entries and do not walk disk.
 */
export function scanWorkbenchBoundary(options = {}) {
  const repoRoot = resolve(options.repoRoot ?? process.cwd())
  const filesOption = options.files
  const codeHookAllowlist = Array.isArray(options.codeHookAllowlist)
    ? options.codeHookAllowlist
    : CODE_HOOK_ALLOWLIST
  const entryHookAllowlist = Array.isArray(options.entryHookAllowlist)
    ? options.entryHookAllowlist
    : ENTRY_HOOK_ALLOWLIST

  if (filesOption !== undefined && !Array.isArray(filesOption)) {
    throw new TypeError('options.files must be an array of { path, text } entries')
  }

  const problems = []
  const edges = []
  const violations = []
  const inputs = []

  if (filesOption) {
    for (const entry of filesOption) {
      if (!entry || typeof entry.path !== 'string' || typeof entry.text !== 'string') {
        problems.push({ path: '<fixture>', reason: 'invalid fixture entry: expected { path, text }' })
        continue
      }
      inputs.push({ path: normalizeRepoPath(entry.path), text: entry.text })
    }
  } else {
    const absVsRoot = join(repoRoot, ...VS_ROOT.split('/'))
    if (!existsSync(absVsRoot) || !statSync(absVsRoot).isDirectory()) {
      problems.push({ path: VS_ROOT, reason: 'workbench VS source root is missing' })
    } else {
      for (const absPath of walkTypescriptFiles(absVsRoot)) {
        const path = normalizeRepoPath(relative(repoRoot, absPath).split(sep).join('/'))
        inputs.push({ path, text: readFileSync(absPath, 'utf8') })
      }
    }
  }

  if (inputs.length === 0) {
    problems.push({ path: VS_ROOT, reason: 'zero TypeScript files scanned; refusing to pass' })
  }

  for (const input of inputs) {
    let found
    try {
      found = collectSpecifiers(input.text, input.path)
    } catch (error) {
      problems.push({ path: input.path, reason: `parse failure: ${error?.message ?? error}` })
      continue
    }

    // Diffing fixture payloads are test data, not source modules: their
    // "imports" must not be treated as layer edges or resolution problems.
    if (input.path.includes('/test/node/diffing/fixtures/')) continue

    for (const item of found) {
      const resolved = resolveSpecifier(input.path, item.specifier, { repoRoot, files: filesOption })
      if (!resolved) continue
      edges.push({
        from: input.path,
        to: resolved.target,
        specifier: item.specifier,
        kind: item.kind,
      })

      if (!resolved.exists) {
        problems.push({
          path: input.path,
          reason: `unresolved import target: ${item.specifier} -> ${resolved.target}`,
        })
        continue
      }

      const { violation } = classifyEdge(
        input.path,
        item.specifier,
        item.kind,
        resolved,
        codeHookAllowlist,
        entryHookAllowlist,
      )
      if (violation) violations.push(violation)
    }
  }

  return {
    filesScanned: inputs.length,
    edges,
    violations,
    problems,
  }
}

function main() {
  const args = process.argv.slice(2)
  const json = args.includes('--json')
  const result = scanWorkbenchBoundary({ repoRoot: resolve(dirname(fileURLToPath(import.meta.url)), '..') })

  if (json) {
    console.log(JSON.stringify(result, null, 2))
  } else if (result.violations.length > 0 || result.problems.length > 0) {
    for (const problem of result.problems) {
      console.error(`PROBLEM ${problem.path}: ${problem.reason}`)
    }
    for (const violation of result.violations) {
      console.error(`VIOLATION ${violation.rule}: ${violation.from} -> ${violation.specifier} (${violation.target}): ${violation.reason}`)
    }
  } else {
    console.log(`OK workbench boundary: ${result.filesScanned} files, ${result.edges.length} edges, 0 violations`)
  }

  if (result.violations.length > 0 || result.problems.length > 0) process.exitCode = 1
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))) {
  main()
}
