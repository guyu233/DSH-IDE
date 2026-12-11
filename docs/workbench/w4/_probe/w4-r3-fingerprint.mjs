// W4-INSPECT-R3 §6: area fingerprints using the W4-BASE aggregation algorithm.
// Run: node docs/workbench/w4/_probe/w4-r3-fingerprint.mjs D:\DSH-IDE
import { createHash } from 'node:crypto'
import { readFileSync, readdirSync } from 'node:fs'
import { join, relative, sep } from 'node:path'

const root = process.argv[2] ?? 'D:/DSH-IDE'
const pluginRoot = join(root, 'dsh-ide-plugin')
function sha(buf) { return createHash('sha256').update(buf).digest('hex') }
function walk(dir, out = []) {
	for (const e of readdirSync(dir, { withFileTypes: true })) {
		const p = join(dir, e.name)
		if (e.isDirectory()) walk(p, out)
		else if (e.isFile()) out.push(p)
	}
	return out
}
function fingerprint(files) {
	return sha(files.map(p => {
		const rel = relative(pluginRoot, p).split(sep).join('/')
		return `${rel}\0${sha(readFileSync(p))}\n`
	}).sort().join(''))
}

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

const scripts = walk(join(pluginRoot, 'scripts'))
const files = JSON.parse(readFileSync(join(pluginRoot, 'package.json'), 'utf8')).files
const controlled = walk(pluginRoot).filter(p => {
	const rel = relative(pluginRoot, p).split(sep).join('/')
	return files.some(pattern => matchesFilesPattern(rel, pattern))
})
console.log(`scripts\t${scripts.length}\t${fingerprint(scripts)}`)
console.log(`files-controlled\t${controlled.length}\t${fingerprint(controlled)}`)
console.log(`files[]-patterns\t${files.length}\t${files.join(',')}`)
