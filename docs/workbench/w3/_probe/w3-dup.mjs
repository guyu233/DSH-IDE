/**
 * W3-DEAD helper — normalize two createEditorPeer function bodies and diff.
 * Usage: node docs/workbench/w3/_probe/w3-dup.mjs
 * Writes full normalized bodies + unified diff to _probe/*.txt.
 */
import fs from 'node:fs'
import path from 'node:path'

const ROOT = process.cwd()
const A_FILE = path.join(ROOT, 'dsh-ide-plugin/peer/install-editor-peer-contract.mjs')
const B_FILE = path.join(ROOT, 'dsh/client/connection/lib/index.js')

function extractBody(text, signature) {
  const idx = text.indexOf(signature)
  if (idx < 0) throw new Error(`signature not found: ${signature}`)
  let open = -1
  let parenDepth = 0
  for (let i = idx + signature.length; i < text.length; i++) {
    const c = text[i]
    if (c === '(') parenDepth++
    else if (c === ')') parenDepth--
    else if (c === '{' && parenDepth === 0) { open = i; break }
  }
  if (open < 0) throw new Error(`body brace not found for: ${signature}`)
  let depth = 0, close = -1
  for (let i = open; i < text.length; i++) {
    const c = text[i]
    if (c === '{') depth++
    else if (c === '}') { depth--; if (depth === 0) { close = i; break } }
  }
  if (close < 0) throw new Error(`body close not found for: ${signature}`)
  return text.slice(open + 1, close)
}

function normalize(body) {
  return body
    .split('\n')
    .map((l) => {
      let s = l
        .replace(/\/\/.*$/, '')
        .replace(/\/\*.*?\*\//g, '')
        .replace(/\s+/g, ' ')
        .replace(/['"]/g, '"')
        .replace(/\?\./g, '__OPTDOT__')       // optional chaining
        .replace(/\?\?/g, '||')
        .replace(/\bvoid\s+0\b/g, 'undefined')
        .replace(/Promise\.resolve\(([^)]*)\)/g, '$1')
        .replace(/(\w+)\(request\)\{/g, '$1:(request)=>{')
        // empty catch blocks: inline or split across lines
        .replace(/catch\s*\{\s*\}/g, 'catch__EMPTY__')
        .replace(/catch\{$/, 'catch__EMPTY__')
        .replace(/[,;]\s*$/, '')
        .replace(/\.__OPTDOT__$/, '.')
        .replace(/\s*([{}();,:=?])\s*/g, '$1')
        .replace(/__OPTDOT__/g, '.')
        .replace(/catch__EMPTY__/g, 'catch{}')
        .replace(/\.\(/g, '(')      // optional-chain placeholder followed by call parens
        .trim()
      return s
    })
    .filter(Boolean)
}

const aRaw = extractBody(fs.readFileSync(A_FILE, 'utf8'), 'const createEditorPeer = function createEditorPeer(options = {})')
const bRaw = extractBody(fs.readFileSync(B_FILE, 'utf8'), 'createEditorPeer(options)')
const aLines = normalize(aRaw)
const bLines = normalize(bRaw)

// LCS diff over normalized lines
const n = aLines.length, m = bLines.length
const dp = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1))
for (let i = n - 1; i >= 0; i--) {
  for (let j = m - 1; j >= 0; j--) {
    dp[i][j] = aLines[i] === bLines[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1])
  }
}
const ops = []
let i = 0, j = 0
while (i < n && j < m) {
  if (aLines[i] === bLines[j]) { ops.push(['=', aLines[i]]); i++; j++ }
  else if (dp[i + 1][j] >= dp[i][j + 1]) { ops.push(['-', aLines[i]]); i++ }
  else { ops.push(['+', bLines[j]]); j++ }
}
while (i < n) ops.push(['-', aLines[i++]])
while (j < m) ops.push(['+', bLines[j++]])

const same = ops.filter(([op]) => op === '=').length
const added = ops.filter(([op]) => op === '+').length
const removed = ops.filter(([op]) => op === '-').length
const diffText = ops.map(([op, line]) => `${op} ${line}`).join('\n')
const out = path.join(ROOT, 'docs/workbench/w3/_probe')
fs.writeFileSync(path.join(out, 'w3-dup-a-normalized.txt'), aLines.join('\n') + '\n')
fs.writeFileSync(path.join(out, 'w3-dup-b-normalized.txt'), bLines.join('\n') + '\n')
fs.writeFileSync(path.join(out, 'w3-dup-diff.txt'), diffText + '\n')
console.log(JSON.stringify({ aLines: n, bLines: m, sameLines: same, addedLines: added, removedLines: removed, differingLines: added + removed }, null, 2))
