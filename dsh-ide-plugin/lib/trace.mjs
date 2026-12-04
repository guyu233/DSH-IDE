/**
 * Shared append-only trace log for the dsh-ide plugin.
 * Lives in lib so host/door is not a dependency sink for lifecycle helpers.
 */
import { appendFileSync, mkdirSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'

const TRACE_FILE = join(homedir(), '.dsh', 'dsh-ide-trace.log')

export function trace(message) {
	try {
		mkdirSync(dirname(TRACE_FILE), { recursive: true })
		appendFileSync(TRACE_FILE, `${new Date().toISOString()} ${message}\n`)
	} catch {
		// Tracing must never break the door.
	}
}
