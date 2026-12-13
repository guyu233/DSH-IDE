#!/usr/bin/env node
/**
 * Local hygiene only: remove compile/build scratch + probe TEMP leftovers.
 * Does not touch dsh/client (committed libs stay for offline green).
 * Does not touch %LOCALAPPDATA%/dsh-ide (product userdata).
 */
import { rmSync, existsSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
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

/** Probe / wave scratch prefixes under os.tmpdir() (files + directories). */
const tempNamePatterns = [
	/^w4-/,
	/^dsh-ide-probe-/,
	/^dsh-ide-import-timing-/,
	/^dsh-ide-task\d+-/,
	/^dsh-ide-.*\.(log|bat|ps1|mjs|json|tgz)(\.|$)/i,
	/^dsh-ide-cli(\.|-|$)/i,
	/^dsh-ide-cmd-/i,
	/^dsh-ide-gui\.bat$/i,
	/^dsh-ide-launch-/i,
	/^dsh-ide-wmi-/i,
	/^dsh-ide-client\.js$/i,
	/^dsh-ide-dshide-/i,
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

const tempRoot = tmpdir()
let tempRemoved = 0
try {
	for (const name of readdirSync(tempRoot)) {
		if (!tempNamePatterns.some((re) => re.test(name))) {
			continue
		}
		const abs = join(tempRoot, name)
		try {
			const st = statSync(abs)
			rmSync(abs, { recursive: true, force: true })
			tempRemoved++
			console.log(`removed TEMP ${st.isDirectory() ? 'dir' : 'file'} ${name}`)
		} catch (err) {
			console.warn(`skip TEMP ${name}: ${err instanceof Error ? err.message : String(err)}`)
		}
	}
} catch (err) {
	console.warn(`TEMP scan failed: ${err instanceof Error ? err.message : String(err)}`)
}

if (removed === 0 && tempRemoved === 0) {
	console.log('nothing to clean')
} else {
	console.log(`clean: ${removed} repo path(s), ${tempRemoved} TEMP path(s)`)
}
