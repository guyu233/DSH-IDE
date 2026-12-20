/**
 * Shared append-only trace log for the dsh-ide plugin.
 * Shared by launch / peer / agent - not a business layer.
 *
 * The log is capped so a long-lived Host with no IDE open cannot grow it
 * without bound. On overflow the previous file becomes `<path>.1`.
 *
 * H20=A P1: module-level directory-created flag drops the per-call mkdirSync;
 * an in-process byte counter drives the 2 MB rotation (still synchronous).
 */
import { appendFileSync, mkdirSync, renameSync, rmSync, statSync, truncateSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { dshHome } from './dsh-home.ts'

const TRACE_FILE = join(dshHome(), 'dsh-ide-trace.log')
const TRACE_MAX_BYTES = 2 * 1024 * 1024

/** The directory has been created by this process (one mkdirSync for its lifetime). */
let dirReady = false
/** Bytes known to be in the current file (seeded once from stat, then kept in memory). */
let bytesOnDisk: number | null = null

export function trace(message: string): void {
	const line = `${new Date().toISOString()} ${message}\n`
	const lineBytes = Buffer.byteLength(line)
	try {
		if (!dirReady) {
			mkdirSync(dirname(TRACE_FILE), { recursive: true })
			dirReady = true
		}
		if (bytesOnDisk === null) {
			try {
				bytesOnDisk = statSync(TRACE_FILE).size
			} catch {
				bytesOnDisk = 0
			}
		}
		// Another process may have written/rotated the file since our last count
		// (or a probe pre-filled it): resync once with one stat call per write.
		try {
			const actual = statSync(TRACE_FILE).size
			if (actual !== bytesOnDisk) bytesOnDisk = actual
		} catch {
			bytesOnDisk = 0
		}
		if (bytesOnDisk > TRACE_MAX_BYTES) {
			try {
				rmSync(`${TRACE_FILE}.1`, { force: true })
				renameSync(TRACE_FILE, `${TRACE_FILE}.1`)
			} catch {
				// A missing log or a failed rotate must not block the new line.
			}
			bytesOnDisk = 0
		}
		appendFileSync(TRACE_FILE, line)
		bytesOnDisk += lineBytes
	} catch {
		// Tracing must never break product paths.
	}
}
