#!/usr/bin/env node
import assert from 'node:assert/strict'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  CODE_HOOK_ALLOWLIST,
  ENTRY_HOOK_ALLOWLIST,
  RULES,
  scanWorkbenchBoundary,
} from './workbench-boundary-scan.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const repoRoot = resolve(here, '..')

const DSH_FILE = 'packages/workbench/src/vs/dsh/a.ts'
const STOCK_FILE = 'packages/workbench/src/vs/workbench/browser/foo.ts'
const CODE_FILE = 'packages/workbench/src/vs/code/electron-sandbox/main.ts'

function scan(files, options = {}) {
  return scanWorkbenchBoundary({ repoRoot, files, ...options })
}

function assertClean(result, label) {
  assert.deepEqual(result.problems, [], `${label}: ${describeProblems(result.problems)}`)
  assert.deepEqual(result.violations, [], `${label}: ${describeViolations(result.violations)}`)
}

function assertSingleRule(result, rule, label) {
  assert.deepEqual(result.problems, [], `${label}: ${describeProblems(result.problems)}`)
  assert.equal(result.violations.length, 1, `${label}: ${describeViolations(result.violations)}`)
  assert.equal(result.violations[0].rule, rule, `${label}: ${describeViolations(result.violations)}`)
}

function describeEntries(entries) {
  return `${entries.length} entries: ${JSON.stringify(entries.slice(0, 5))}`
}

function describeProblems(problems) {
  return describeEntries(problems)
}

function describeViolations(violations) {
  return describeEntries(violations)
}

function runCase(label, fn) {
  fn()
  console.log(`OK ${label}`)
}

// 1. Real repository scan (fail-closed on zero files / parse problems / violations).
const real = scanWorkbenchBoundary({ repoRoot })
assert.ok(real.filesScanned > 0, 'real repo scan scanned zero files')
assert.deepEqual(real.problems, [], `real repo scan problems: ${describeProblems(real.problems)}`)
assert.deepEqual(real.violations, [], `real repo scan violations: ${describeViolations(real.violations)}`)
console.log(`OK real repo scan: ${real.filesScanned} files, ${real.edges.length} edges, 0 violations`)

// 2. Fixture self-tests.
let cases = 0
function selfTest(label, fn) {
  runCase(label, fn)
  cases += 1
}

selfTest('dsh may import workbench/platform/base/editor/self', () => {
  const result = scan([{
    path: DSH_FILE,
    text: [
      `import '../workbench/browser/foo.ts'`,
      `import '../platform/common/foo.ts'`,
      `import '../base/common/foo.ts'`,
      `import '../editor/common/foo.ts'`,
      `import './sibling.ts'`,
    ].join('\n'),
  }])
  assertClean(result, 'allowed dsh layers')
  assert.equal(result.edges.length, 5, JSON.stringify(result.edges))
})

selfTest('dsh relative import of packages/host/src is flagged', () => {
  const result = scan([{
    path: DSH_FILE,
    text: `import '../../../../host/src/kernel/session.ts'`,
  }])
  assertSingleRule(result, RULES.DSH_IMPORTS_HOST_SRC, 'dsh -> host/src')
  assert.equal(result.violations[0].target, 'packages/host/src/kernel/session')
})

selfTest('dsh import of dsh/client source is flagged', () => {
  const result = scan([{
    path: DSH_FILE,
    text: `import 'dsh/client/ui-chat/src/index.ts'`,
  }])
  assertSingleRule(result, RULES.DSH_IMPORTS_CLIENT_SRC, 'dsh -> client src')
  assert.equal(result.violations[0].target, 'dsh/client/ui-chat/src/index')
})

selfTest('dsh import of vs/code is flagged', () => {
  const result = scan([{
    path: DSH_FILE,
    text: `import '../code/main.ts'`,
  }])
  assertSingleRule(result, RULES.DSH_IMPORTS_DISALLOWED_VS_LAYER, 'dsh -> vs/code')
  assert.equal(result.violations[0].target, 'packages/workbench/src/vs/code/main')
})

selfTest('stock static import of vs/dsh is flagged', () => {
  const result = scan([{
    path: STOCK_FILE,
    text: `import { thing } from '../../dsh/index.ts'`,
  }])
  assertSingleRule(result, RULES.STOCK_IMPORTS_DSH, 'stock static import')
})

selfTest('stock export-from of vs/dsh is flagged', () => {
  const result = scan([{
    path: STOCK_FILE,
    text: `export * from '../../dsh/index.ts'`,
  }])
  assertSingleRule(result, RULES.STOCK_IMPORTS_DSH, 'stock export-from')
})

selfTest('stock dynamic import of vs/dsh is flagged', () => {
  const result = scan([{
    path: STOCK_FILE,
    text: `const mod = await import('../../dsh/index.ts')`,
  }])
  assertSingleRule(result, RULES.STOCK_IMPORTS_DSH, 'stock dynamic import')
})

selfTest('stock side-effect import of vs/dsh is flagged', () => {
  const result = scan([{
    path: STOCK_FILE,
    text: `import '../../dsh/index.ts'`,
  }])
  assertSingleRule(result, RULES.STOCK_IMPORTS_DSH, 'stock side-effect import')
})

selfTest('vs/code import of vs/dsh requires registered hook', () => {
  const text = `import '../../dsh/index.ts'`
  const files = [{ path: CODE_FILE, text }]
  const unregistered = scan(files)
  assertSingleRule(unregistered, RULES.CODE_IMPORTS_DSH_UNREGISTERED, 'code -> dsh unregistered')

  const allowlist = [{ file: CODE_FILE, specifier: '../../dsh/index.ts' }]
  const registered = scan(files, { codeHookAllowlist: allowlist })
  assertClean(registered, 'code -> dsh registered')
  assert.equal(registered.edges.length, 1)
})

selfTest('file with no imports produces no violation', () => {
  const result = scan([{
    path: DSH_FILE,
    text: `export const value = 1\n`,
  }])
  assertClean(result, 'no imports')
  assert.equal(result.edges.length, 0)
})

selfTest('zero scanned files is a problem, not a pass', () => {
  const result = scan([])
  assert.equal(result.filesScanned, 0)
  assert.ok(result.problems.length > 0, JSON.stringify(result.problems))
})

selfTest('stock renderer entry imports vs/dsh only through the registered assembly HOOK', () => {
  const entryFile = 'packages/workbench/src/vs/workbench/workbench.desktop.main.ts'
  const text = `import '../dsh/assembly/entry.ts'\n`
  const files = [{ path: entryFile, text }]
  const unregistered = scan(files, { entryHookAllowlist: [] })
  assertSingleRule(unregistered, RULES.STOCK_IMPORTS_DSH, 'stock entry -> dsh without HOOK')

  const registered = scan(files, { entryHookAllowlist: ENTRY_HOOK_ALLOWLIST })
  assertClean(registered, 'stock entry -> dsh registered HOOK')
  assert.equal(registered.edges.length, 1)
})

selfTest('registered entry HOOK is exact file + specifier only', () => {
  const entryFile = 'packages/workbench/src/vs/workbench/workbench.desktop.main.ts'
  const otherStockFile = 'packages/workbench/src/vs/workbench/workbench.common.main.ts'
  // Same specifier, different stock file → still a violation.
  const wrongFile = scan([{ path: otherStockFile, text: `import '../dsh/assembly/entry.ts'\n` }], { entryHookAllowlist: ENTRY_HOOK_ALLOWLIST })
  assertSingleRule(wrongFile, RULES.STOCK_IMPORTS_DSH, 'HOOK file mismatch')
  // Same file, different specifier → still a violation.
  const wrongSpecifier = scan([{ path: entryFile, text: `import '../dsh/other.ts'\n` }], { entryHookAllowlist: ENTRY_HOOK_ALLOWLIST })
  assertSingleRule(wrongSpecifier, RULES.STOCK_IMPORTS_DSH, 'HOOK specifier mismatch')
  // The DSH ROOM entry (contrib/dsh) is not a registered assembly root.
  const roomFile = scan([{ path: 'packages/workbench/src/vs/workbench/contrib/dsh/browser/dsh.contribution.ts', text: `import '../../../../dsh/assembly/entry.ts'\n` }], { entryHookAllowlist: ENTRY_HOOK_ALLOWLIST })
  assertSingleRule(roomFile, RULES.STOCK_IMPORTS_DSH, 'contrib/dsh must not import vs/dsh')
})

assert.deepEqual(CODE_HOOK_ALLOWLIST, [], 'CODE_HOOK_ALLOWLIST must default to empty')
assert.equal(ENTRY_HOOK_ALLOWLIST.length, 1, 'exactly one registered assembly-root HOOK')
assert.equal(ENTRY_HOOK_ALLOWLIST[0].file, 'packages/workbench/src/vs/workbench/workbench.desktop.main.ts')
assert.equal(ENTRY_HOOK_ALLOWLIST[0].specifier, '../dsh/assembly/entry.js')
console.log(`OK workbench boundary: ${cases} self-test cases`)
