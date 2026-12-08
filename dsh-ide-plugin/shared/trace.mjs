/**
 * Shared append-only trace log for the dsh-ide plugin.
 * Shared by launch / peer / agent - not a business layer.
 *
 * The log is capped so a long-lived Host with no IDE open cannot grow it
 * without bound. On overflow the previous file becomes `<path>.1`.
 */
import { appendFileSync, mkdirSync, renameSync, rmSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'

const TRACE_FILE = join(homedir(), '.dsh', 'dsh-ide-trace.log')
const TRACE_MAX_BYTES = 2 * 1024 * 1024

export function trace(message) {
	try {
		mkdirSync(dirname(TRACE_FILE), { recursive: true })
		try {
			if (statSync(TRACE_FILE).size > TRACE_MAX_BYTES) {
				rmSync(`${TRACE_FILE}.1`, { force: true })
				renameSync(TRACE_FILE, `${TRACE_FILE}.1`)
			}
		} catch {
			// A missing log or a failed rotate must not block the new line.
		}
		appendFileSync(TRACE_FILE, `${new Date().toISOString()} ${message}\n`)
	} catch {
		// Tracing must never break product paths.
	}
}
