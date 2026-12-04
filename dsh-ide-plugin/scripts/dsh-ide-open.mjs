#!/usr/bin/env node
/**
 * PATH-facing folder opener for a future open-in-app catalog entry.
 *
 * Usage: dsh-ide-open <absolute-directory>
 */
import { readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, isAbsolute, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { resolveAppDir } from '../lib/app-dir.mjs'
import { discoverDsh } from '../lib/discover.mjs'
import { isProcessAlive } from '../lib/lifecycle.mjs'
import { launch } from '../lib/launch.mjs'

const pluginRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')

const folder = process.argv[2]
if (typeof folder !== 'string' || !isAbsolute(folder)) {
	console.error('usage: dsh-ide-open <absolute-directory>')
	process.exit(2)
}

const found = discoverDsh()
if (!found.root) {
	console.error('DSH runtime not found')
	process.exit(1)
}

const appDir = resolveAppDir({ pluginRoot })
if (!appDir) {
	console.error('IDE application not found (set DSH_IDE_APP_DIR)')
	process.exit(1)
}

/** Prefer the live Host pid so the IDE does not self-exit when this CLI exits. */
function resolveHostParentPid() {
	try {
		const endpoint = JSON.parse(readFileSync(join(homedir(), '.dsh', 'dsh-ide-endpoint.json'), 'utf8'))
		if (typeof endpoint.pid === 'number' && isProcessAlive(endpoint.pid)) {
			return endpoint.pid
		}
	} catch {
		/* door not published yet */
	}
	return process.pid
}

await launch({
	root: found.root,
	version: found.version,
	appDir,
	extraArgs: [folder],
	parentPid: resolveHostParentPid(),
})
