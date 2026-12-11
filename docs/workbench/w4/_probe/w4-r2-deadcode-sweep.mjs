// W4-INSPECT-R2 §6: dead code deletion plus dynamic/string-reference sweep.
// Task's authoritative check is `git grep -n <symbols>` (0 hits on tracked files).
// This probe additionally scans the raw filesystem. Reverse-assertion probes
// (probe-spill-removed.test.mjs) legitimately contain symbol names as string
// literals; those are reported separately as TEST-LITERAL, not production hits.
import { readFileSync, readdirSync } from 'node:fs'
import { join, relative } from 'node:path'

const ROOT = process.argv[2] ?? 'D:/DSH-IDE'
const targets = ['isSharedIdeTool', 'appendToolNotice', 'formatDiagnosticsBlock', 'maybeSpillDiagnostics', 'safeFilePart', 'DIAG_SPILL_CHARS']

function walk(dir, out = []) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (e.name === 'node_modules' || e.name === 'dist' || e.name === '.git') continue
    const p = join(dir, e.name)
    if (e.isDirectory()) walk(p, out)
    else if (e.isFile()) out.push(p)
  }
  return out
}

const scanRoots = [join(ROOT, 'dsh-ide-plugin'), join(ROOT, 'scripts')]
const files = scanRoots.flatMap(r => walk(r)).filter(p => /\.(mjs|cjs|js|ts|jsx|tsx|json)$/.test(p))

const productionHits = []
const testLiteralHits = []
for (const p of files) {
  let text
  try { text = readFileSync(p, 'utf8') } catch { continue }
  const rel = relative(ROOT, p).replace(/\\/g, '/')
  const isTest = /\/scripts\/probe-.*\.test\.mjs$/.test(rel) || /\/test\//.test(rel)
  const lines = text.split(/\r?\n/)
  for (const name of targets) {
    lines.forEach((line, i) => {
      if (!line.includes(name)) return
      const row = { file: rel, line: i + 1, symbol: name, text: line.trim().slice(0, 160) }
      if (isTest) testLiteralHits.push(row)
      else productionHits.push(row)
    })
  }
}

// Dynamic reference drill in PRODUCTION plugin files only.
const pluginProd = files.filter(p => {
  const rel = relative(ROOT, p).replace(/\\/g, '/')
  return rel.startsWith('dsh-ide-plugin/') && !/\/scripts\/probe-/.test(rel) && !/\/test\//.test(rel)
})
const dynamicHits = []
for (const p of pluginProd) {
  let text
  try { text = readFileSync(p, 'utf8') } catch { continue }
  for (const name of targets) {
    const patterns = [
      new RegExp(`['"\`]${name}['"\`]`),
      new RegExp(`['"\`][^'"\`]{0,40}${name}`),
    ]
    for (const re of patterns) {
      const m = text.match(re)
      if (m) dynamicHits.push({ file: relative(ROOT, p).replace(/\\/g, '/'), symbol: name, match: m[0].slice(0, 120) })
    }
  }
}

const ok = productionHits.length === 0 && dynamicHits.length === 0
console.log(JSON.stringify({
  case: 'R2-06',
  expected: '生产代码 6 符号 0 命中；plugin 生产代码字符串形式/拼接引用 0；git grep 0 命中由 inspector 另行验证',
  scannedFiles: files.length,
  productionFilesScanned: pluginProd.length,
  symbols: targets,
  productionHits,
  testLiteralHits,
  dynamicHits,
  verdict: ok ? '符合契约' : '违反契约',
  note: 'testLiteralHits 来自反向断言探针 probe-spill-removed.test.mjs 的测试字面量，不是配置驱动引用',
}, null, 2))
if (!ok) process.exitCode = 1
