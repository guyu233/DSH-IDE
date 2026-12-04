/**
 * Single owner for `$DSH_HOME/dsh-ide-endpoint.json` (default `~/.dsh/…`).
 *
 * Door publishes, probe/CLI/IDE read, teardown clears — one path constant.
 * Matches VS Code `dshLink` (`DSH_HOME` then `~/.dsh`).
 */
import { chmodSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { trace } from './trace.mjs'

function dshHome() {
	const fromEnv = process.env.DSH_HOME
	if (typeof fromEnv === 'string' && fromEnv.trim()) return fromEnv.trim()
	return join(homedir(), '.dsh')
}

export const ENDPOINT_FILE = join(dshHome(), 'dsh-ide-endpoint.json')

export function writeEndpoint(facts) {
	mkdirSync(dirname(ENDPOINT_FILE), { recursive: true })
	writeFileSync(ENDPOINT_FILE, `${JSON.stringify(facts, null, 2)}\n`, {
		encoding: 'utf8',
		mode: 0o600,
	})
	try {
		chmodSync(ENDPOINT_FILE, 0o600)
	} catch {
		/* Windows may ignore mode bits. */
	}
	trace(`endpoint written port=${facts.port}`)
}

/**
 * Remove the endpoint file. When `expectPort` is set, only unlink if the
 * on-disk port still matches (avoids wiping a newer Host's file).
 */
export function clearEndpoint(expectPort) {
	try {
		const current = JSON.parse(readFileSync(ENDPOINT_FILE, 'utf8'))
		if (expectPort === undefined || current.port === expectPort) {
			unlinkSync(ENDPOINT_FILE)
		}
	} catch {
		/* Missing or unreadable is fine. */
	}
}

/** @returns {Record<string, unknown> | null} */
export function readEndpoint() {
	try {
		return JSON.parse(readFileSync(ENDPOINT_FILE, 'utf8'))
	} catch {
		return null
	}
}
