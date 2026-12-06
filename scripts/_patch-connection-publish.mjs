/**
 * Verify connection libs publish `__DSH_CONNECTION__` after provide().
 * Marker in source: DSH_IDE_CONNECTION_PUBLISH. No rewrite.
 */
import { readFileSync, existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..')

const targets = [
	join(repoRoot, 'dsh', 'client', 'connection', 'lib', 'types', 'client', 'index.js'),
	join(repoRoot, 'dsh', 'client', 'connection', 'lib', 'client.node.js'),
	join(repoRoot, 'dsh', 'client', 'connection', 'lib', 'client.browser.js'),
]

let failed = false
for (const path of targets) {
	if (!existsSync(path)) {
		console.log(`skip missing → ${path}`)
		continue
	}
	const text = readFileSync(path, 'utf8')
	if (!text.includes('__DSH_CONNECTION__')) {
		console.error(`connection publish missing → ${path}`)
		failed = true
		continue
	}
	console.log(`connection publish present → ${path}`)
}

if (failed) {
	process.exit(1)
}
