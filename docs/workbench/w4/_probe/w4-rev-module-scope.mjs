// W4-REV item 6: nest-aware module-scope inventory for the input files named
// in W4-REV. Excludes declarations inside functions/blocks.
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('file:///D:/DSH-IDE/dsh-ide-plugin/'))
const files = [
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

for (const rel of files) {
	let depth = 0
	const lines = readFileSync(root + rel, 'utf8').split(/\r?\n/)
	lines.forEach((line, index) => {
		const number = index + 1
		if (depth === 0) {
			resourcePattern.lastIndex = 0
			let match
			while ((match = resourcePattern.exec(line)) !== null) {
				console.log(`RESOURCE ${rel}:${number} ${match[1]} :: ${line.trim()}`)
			}
		}
		const trimmed = line.trim()
		if (depth === 0) {
			const state = trimmed.match(/^(?:export\s+)?(?:let\s+([A-Za-z_$][\w$]*)|(?:const|let)\s+([A-Za-z_$][\w$]*)\s*=\s*(?:new\s+)?(?:Map|Set|Object|Array|AbortController|Date)\b)/)
			if (state) console.log(`STATE ${rel}:${number} ${state[1] ?? state[2]} :: ${trimmed}`)
		}
		// Count braces ignoring simple strings/comments; enough for top-level nesting.
		const code = trimmed.replace(/\/\/.*$/, '').replace(/'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"|`(?:\\.|[^`\\])*`/g, '""')
		// Count only braces; parentheses/brackets on a line can span strings and
		// would incorrectly close a function scope.
		for (const ch of code) {
			if (ch === '{') depth += 1
			if (ch === '}') depth = Math.max(0, depth - 1)
		}
	})
}
console.log('MODULE_SCOPE_INVENTORY_DONE')
