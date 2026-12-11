// W4-INSPECT-R3 §4-5: artifact ↔ files[] bidirectional diff and forbidden content.
// Run: node docs/workbench/w4/_probe/w4-r3-artifact.mjs D:\DSH-IDE
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { readFileSync, readdirSync } from 'node:fs'
import { join, relative, sep } from 'node:path'

const root = process.argv[2] ?? 'D:/DSH-IDE'
const pluginRoot = join(root, 'dsh-ide-plugin')
const tgz = join(pluginRoot, 'dist/dsh-ide-1.0.0-dev.2.tgz')
const pkg = JSON.parse(readFileSync(join(pluginRoot, 'package.json'), 'utf8'))
const files = [...(pkg.files ?? []), 'package.json'] // npm always packs package.json implicitly.

function matchesFilesPattern(path, pattern) {
	if (pattern.endsWith('/**')) {
		const prefix = pattern.slice(0, -3)
		return path === prefix || path.startsWith(`${prefix}/`)
	}
	let source = '^'
	for (let i = 0; i < pattern.length; i += 1) {
		const c = pattern[i]
		if (c === '*' && pattern[i + 1] === '*') { source += '.*'; i += 1 }
		else if (c === '*') source += '[^/]*'
		else if ('\\^$+?.()|{}[]'.includes(c)) source += `\\${c}`
		else source += c
	}
	return new RegExp(`${source}$`).test(path)
}
function walk(dir, out = []) {
	for (const e of readdirSync(dir, { withFileTypes: true })) {
		if (['node_modules', 'dist', '.git'].includes(e.name)) continue
		const p = join(dir, e.name)
		if (e.isDirectory()) walk(p, out)
		else if (e.isFile()) out.push(relative(pluginRoot, p).split(sep).join('/'))
	}
	return out
}
const tgzEntries = execFileSync('tar', ['-tzf', tgz], { encoding: 'utf8' })
	.split(/\r?\n/).filter(Boolean)
	.map(p => p.startsWith('package/') ? p.slice('package/'.length) : p).sort()
const required = walk(pluginRoot)
	.filter(p => files.some(pattern => matchesFilesPattern(p, pattern))).sort()
const tgzSet = new Set(tgzEntries)
const requiredSet = new Set(required)
const onlyTgz = tgzEntries.filter(p => !requiredSet.has(p))
const onlyRequired = required.filter(p => !tgzSet.has(p))
const forbidden = ['node_modules', 'scripts/probe-', 'dist/']
const forbiddenHits = Object.fromEntries(forbidden.map(prefix => [prefix, tgzEntries.filter(p => p.startsWith(prefix))]))
const bytes = readFileSync(tgz)
const sha = createHash('sha256').update(bytes).digest('hex')
const sums = readFileSync(join(pluginRoot, 'dist/SHA256SUMS.txt'), 'utf8').trim()
console.log(`ARTIFACT BYTES=${bytes.length} SHA256=${sha} SUMS_MATCH=${sums === `${sha}  dsh-ide-1.0.0-dev.2.tgz`}`)
console.log(`COUNTS TGZ=${tgzEntries.length} REQUIRED_EXPANDED=${required.length} ONLY_TGZ=${onlyTgz.length} ONLY_REQUIRED=${onlyRequired.length}`)
console.log(`ONLY_TGZ_LIST=${onlyTgz.join(',')}`)
console.log(`ONLY_REQUIRED_LIST=${onlyRequired.join(',')}`)
for (const [prefix, hits] of Object.entries(forbiddenHits)) console.log(`FORBIDDEN ${prefix}=${hits.length} ${hits.join(',')}`)
if (onlyTgz.length || onlyRequired.length || Object.values(forbiddenHits).some(a => a.length)) process.exitCode = 1
