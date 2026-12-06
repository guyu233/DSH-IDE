#!/usr/bin/env node
/**
 * Local hygiene only: remove compile/build scratch.
 * Does not touch dsh/client (committed libs stay for offline green).
 */
import { rmSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(fileURLToPath(new URL('.', import.meta.url)), '..')

const targets = [
	'out',
	'out-build',
	'out-vscode',
	'out-vscode-min',
	'out-vscode-reh',
	'out-vscode-reh-web',
	'.build',
	'scripts/dsh-size-report.json',
	'.build/dsh-perf-resize.cpuprofile',
	'.build-dsh-client.log',
	'.build-dsh-client.err',
]

let removed = 0
for (const rel of targets) {
	const abs = join(root, rel)
	if (!existsSync(abs)) {
		continue
	}
	rmSync(abs, { recursive: true, force: true })
	removed++
	console.log(`removed ${rel}`)
}

if (removed === 0) {
	console.log('nothing to clean')
} else {
	console.log(`clean: ${removed} path(s)`)
}
