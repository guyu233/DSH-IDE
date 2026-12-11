/**
 * W3-DEAD scanner — read-only analysis of dsh-ide-plugin relative import closure.
 * Usage: node docs/workbench/w3/_probe/w3-reach.mjs
 * Outputs JSON summary to stdout. No production files are modified.
 */
import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'

const ROOT = process.cwd()
const PLUGIN = path.join(ROOT, 'dsh-ide-plugin')
const PROBE = path.join(ROOT, 'docs', 'workbench', 'w3', '_probe')

const EXTS = ['.js', '.mjs', '.cjs', '.json']
const SKIP_DIRS = new Set(['node_modules', 'dist'])
const ENTRIES = [
  path.join(PLUGIN, 'index.js'),
  path.join(PLUGIN, 'catalog', 'client.js'),
]

function walk(dir, out = []) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SKIP_DIRS.has(ent.name)) continue
    const full = path.join(dir, ent.name)
    if (ent.isDirectory()) walk(full, out)
    else if (ent.isFile()) out.push(full)
  }
  return out
}

function rel(file) {
  return path.relative(PLUGIN, file).replace(/\\/g, '/')
}

function isScript(file) {
  return rel(file).startsWith('scripts/')
}

function isImportable(file) {
  return EXTS.includes(path.extname(file))
}

/** Resolve a relative specifier to a file on disk (best effort, plugin-local). */
function resolveImport(fromFile, spec) {
  if (!spec.startsWith('.')) return null
  const base = path.resolve(path.dirname(fromFile), spec)
  const candidates = [base, ...EXTS.map((e) => base + e), ...EXTS.map((e) => path.join(base, 'index' + e))]
  for (const c of candidates) {
    try {
      if (fs.statSync(c).isFile()) return c
    } catch {}
  }
  return null
}

/** Extract relative import/require/dynamic-import specifiers from source text. */
function extractSpecs(text) {
  const specs = []
  const patterns = [
    /\b(?:import|export)\s+(?:[\s\S]*?\s+from\s+)?['"]([^'"]+)['"]/g,
    /\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g,
    /\brequire\s*\(\s*['"]([^'"]+)['"]\s*\)/g,
  ]
  for (const re of patterns) {
    let m
    while ((m = re.exec(text))) specs.push(m[1])
  }
  return specs
}

const allFiles = walk(PLUGIN)
const importableFiles = allFiles.filter(isImportable)
const nonScriptFiles = importableFiles.filter((f) => !isScript(f))
const scriptFiles = importableFiles.filter(isScript)

// ---- Step 1: production closure from two entries ----
const closure = new Set()
const queue = ENTRIES.slice()
const importEdges = new Map() // file -> Set(importer files)
function addEdge(from, to) {
  if (!importEdges.has(to)) importEdges.set(to, new Set())
  importEdges.get(to).add(from)
}
while (queue.length) {
  const file = queue.shift()
  if (!fs.existsSync(file) || closure.has(file)) continue
  closure.add(file)
  let text
  try { text = fs.readFileSync(file, 'utf8') } catch { continue }
  for (const spec of extractSpecs(text)) {
    const resolved = resolveImport(file, spec)
    if (resolved && !isScript(resolved)) {
      addEdge(resolved, file)
      if (!closure.has(resolved)) queue.push(resolved)
    }
  }
}
const unreferenced = nonScriptFiles.filter((f) => !closure.has(f)).sort()
const referenced = nonScriptFiles.filter((f) => closure.has(f)).sort()

// ---- Step 2: exports and their consumers ----
// Collect named exports per file via regex (ESM). Also track default exports.
function exportsOf(text) {
  const names = new Set()
  // export function foo / export const foo / export class foo / export let/var foo
  let m
  const declRe = /\bexport\s+(?:async\s+)?(?:function\*?|const|let|var|class)\s+([A-Za-z_$][\w$]*)/g
  while ((m = declRe.exec(text))) names.add(m[1])
  // export { a, b as c }
  const listRe = /\bexport\s*\{([^}]*)\}/g
  while ((m = listRe.exec(text))) {
    for (const part of m[1].split(',')) {
      const t = part.trim()
      if (!t) continue
      const as = t.match(/\bas\s+([A-Za-z_$][\w$]*)$/)
      names.add(as ? as[1] : t)
    }
  }
  if (/\bexport\s+default\b/.test(text)) names.add('default')
  return [...names]
}

const exportMap = new Map() // file -> names[]
for (const f of nonScriptFiles) {
  if (!/\.(?:js|mjs|cjs)$/.test(f)) continue
  try { exportMap.set(f, exportsOf(fs.readFileSync(f, 'utf8'))) } catch {}
}

// For each export name, find which other files reference it by name token.
// Production consumers = closure files (non-script), script consumers = scripts/**.
function consumersOf(name) {
  if (name === 'default') return { prod: [], script: [] } // skip default ambiguity
  const re = new RegExp(`\\b${name.replace(/[$]/g, '\\$')}\\b`)
  const prod = [], script = []
  const scan = (files, bucket) => {
    for (const f of files) {
      if (f === undefined) continue
      let text
      try { text = fs.readFileSync(f, 'utf8') } catch { continue }
      if (re.test(text)) bucket.push(rel(f))
    }
  }
  scan(referenced, prod)
  scan(scriptFiles, script)
  return { prod, script }
}

const scriptOnlyExports = []
for (const [file, names] of exportMap) {
  for (const name of names) {
    const { prod, script } = consumersOf(name)
    // "only referenced by scripts" means: no other production file uses the token,
    // and at least one script does. Exclude self-reference by checking file itself.
    const prodOthers = prod.filter((p) => p !== rel(file))
    if (prodOthers.length === 0 && script.length > 0) {
      scriptOnlyExports.push({ file: rel(file), export: name, scripts: script })
    }
  }
}

// ---- Step 5: untracked runtime files & importers ----
const untrackedRaw = execFileSync(
  'git',
  ['ls-files', '--others', '--exclude-standard', 'dsh-ide-plugin'],
  { cwd: ROOT, encoding: 'utf8' }
)
  .trim().split('\n').filter(Boolean)
const untrackedNonScript = untrackedRaw
  .map((p) => path.join(ROOT, p))
  .filter((f) => f.startsWith(PLUGIN + path.sep) && !isScript(f))

function findImporters(target) {
  const t = rel(target)
  const importers = []
  for (const f of importableFiles) {
    let text
    try { text = fs.readFileSync(f, 'utf8') } catch { continue }
    for (const spec of extractSpecs(text)) {
      if (!spec.startsWith('.')) continue
      if (resolveImport(f, spec) === target) {
        importers.push(rel(f))
        break
      }
    }
  }
  // Also check package.json / cordis config style references (substring of relative path)
  if (importers.length === 0) {
    for (const f of [path.join(PLUGIN, 'package.json'), path.join(PLUGIN, 'cordis.patch.yml'), path.join(PLUGIN, 'index.js')]) {
      try {
        const t2 = fs.readFileSync(f, 'utf8')
        if (t2.includes(t) || t2.includes(baseName(target))) importers.push(rel(f))
      } catch {}
    }
  }
  return importers
}
function baseName(file) {
  const b = path.basename(file)
  return b.replace(/\.[^.]+$/, '')
}

const untrackedInfo = untrackedNonScript.sort().map((f) => ({
  file: rel(f),
  importers: findImporters(f),
}))

// ---- Step 6: size top 15 (exclude node_modules/dist) ----
const allNoExclude = walk(PLUGIN).filter((f) => !isScript(f) || true) // include scripts per task; exclude node_modules/dist already
// Task says exclude node_modules/dist only for size scan
const sizeFiles = allFiles.slice()
const top15 = sizeFiles
  .map((f) => ({ file: rel(f), bytes: fs.statSync(f).size }))
  .sort((a, b) => b.bytes - a.bytes)
  .slice(0, 15)

// ---- Step 3/4 evidence files ----
const toolsJs = fs.readFileSync(path.join(PLUGIN, 'agent', 'tools.js'), 'utf8')
const registerCheck = {
  registerCalls: (toolsJs.match(/tools\.register\s*\(/g) || []).length,
  emptyDisposer: /return\s*\(\)\s*=>\s*\{\s*\/\*[^]*?no registrations/.test(toolsJs),
}

const summary = {
  entries: ENTRIES.map(rel),
  counts: {
    allImportableFiles: importableFiles.length,
    nonScriptImportableFiles: nonScriptFiles.length,
    productionClosureSize: closure.size,
    referencedNonScript: referenced.length,
    unreferencedNonScript: unreferenced.length,
    scriptFiles: scriptFiles.length,
    scriptOnlyExports: scriptOnlyExports.length,
    untrackedNonScript: untrackedNonScript.length,
  },
  unreferenced: unreferenced.map(rel),
  scriptOnlyExports,
  untrackedInfo,
  top15,
  registerCheck,
}

// Write machine-readable full dump for cross-checking
fs.writeFileSync(
  path.join(PROBE, 'w3-reach-output.json'),
  JSON.stringify({ ...summary, closure: [...closure].map(rel), referenced: referenced.map(rel) }, null, 2)
)
console.log(JSON.stringify(summary, null, 2))
