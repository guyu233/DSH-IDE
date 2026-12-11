// W4-REV item 6: static inventory of setInterval/setTimeout/createServer/listen/
// addEventListener/fs.watch and module-level mutable state in plugin sources.
// Allowed write location: docs/workbench/w4/_probe/ only.
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const rootPath = fileURLToPath(new URL('file:///D:/DSH-IDE/dsh-ide-plugin/'))
const roots = [
	'index.js',
	'agent/attach.mjs',
	'agent/inbox.mjs',
	'agent/auto-context.mjs',
	'peer/attach.mjs',
	'peer/session.mjs',
	'peer/endpoint.mjs',
	'peer/editor-session.mjs',
	'peer/when-port.mjs',
	'peer/bridge.js',
	'peer/open-routes.mjs',
	'launch/lifecycle.mjs',
	'launch/controller.mjs',
	'catalog/client.js',
]

const resourcePattern = /(setInterval|setTimeout|createServer|\.listen\s*\(|addEventListener|removeEventListener|fs\.watch|createPeer|process\.once)/g
const mutablePattern = /^((?:\s*)(?:let\s+([A-Za-z_$][\w$]*)|(?:const|let)\s+([A-Za-z_$][\w$]*)\s*=\s*(?:new\s+)?(?:Map|Set|Object|Array|AbortController)\b))/g

function walk(dir) {
	const out = []
	for (const entry of readdirSync(dir, { withFileTypes: true })) {
		if (entry.name === 'node_modules' || entry.name === '.git') continue
		const full = join(dir, entry.name)
		if (entry.isDirectory()) out.push(...walk(full))
		else if (entry.isFile()) out.push(full)
	}
	return out
}

const fileSet = new Set(roots.map((r) => join(rootPath, ...r.split('/'))))
if (process.argv.includes('--all-peer')) {
	for (const file of walk(join(rootPath, 'peer'))) fileSet.add(file)
}
const files = [...fileSet].sort()

let resourceRows = 0
let mutableRows = 0
for (const file of files) {
	const rel = relative(rootPath, file).split(sep).join('/')
	const lines = readFileSync(file, 'utf8').split(/\r?\n/)
	lines.forEach((line, index) => {
		const number = index + 1
		resourcePattern.lastIndex = 0
		let match
		while ((match = resourcePattern.exec(line)) !== null) {
			resourceRows += 1
			console.log(`RESOURCE ${rel}:${number} ${match[1]} :: ${line.trim()}`)
		}
		mutablePattern.lastIndex = 0
		while ((match = mutablePattern.exec(line)) !== null) {
			const name = match[2] ?? match[3]
			if (!name) continue
			const depth = match[1].length
			if (depth !== 0 && !/^\t/.test(match[1])) continue // only module top level, not nested indents
			mutableRows += 1
			console.log(`STATE ${rel}:${number} ${name} :: ${line.trim()}`)
		}
	})
}
console.log(`INVENTORY_DONE files=${files.length} resources=${resourceRows} states=${mutableRows}`)
