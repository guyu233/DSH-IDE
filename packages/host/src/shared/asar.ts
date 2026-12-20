/**
 * Shared streaming app.asar reader (H20=A P1: one implementation).
 *
 * Reads only the JSON header and the requested member's bytes with openSync +
 * readSync — never readFileSync the whole archive. Used by shared/host-package
 * (module extraction) and adapters/runtime/host-peers (peer manifest probe).
 */
import { closeSync, openSync, readSync } from 'node:fs'

export interface AsarHeader {
	root: Record<string, any>
	payloadStart: number
}

/**
 * Extract the JSON text of an `app.asar` header. The container is a two-level
 * Chromium pickle:
 *
 *   uint32 payloadPickleSize   // fixed: 4 (the header pickle is the payload)
 *   uint32 headerPickleSize    // size of the header pickle, i.e. JSON + 4
 *   uint32 jsonSize            // size of the JSON header
 *   jsonSize bytes of JSON     // the first 4 are pickle padding, the last NULs
 *   payload bytes              // member offsets are relative to here - 4
 */
export function asarHeaderText(header: Buffer): string | null {
	let end = header.length
	while (end > 0 && header[end - 1] === 0) end -= 1
	const start = header.indexOf(0x7b /* { */)
	if (start < 0 || start >= end || header[end - 1] !== 0x7d /* } */) return null
	return header.subarray(start, end).toString('utf8')
}

/** Parse an `app.asar` header (streaming: 16-byte fixed head + JSON size only). */
export function readAsarHeader(archive: string): AsarHeader | null {
	let handle
	try {
		handle = openSync(archive, 'r')
		const head = Buffer.alloc(16)
		if (readSync(handle, head, 0, 16, 0) !== 16) return null
		const headerPickleSize = head.readUInt32LE(4)
		const jsonSize = head.readUInt32LE(8)
		if (jsonSize === 0 || jsonSize + 4 !== headerPickleSize) return null
		const header = Buffer.alloc(jsonSize)
		if (readSync(handle, header, 0, jsonSize, 12) !== jsonSize) return null
		const text = asarHeaderText(header)
		if (text === null) return null
		return { root: JSON.parse(text), payloadStart: 8 + headerPickleSize }
	} catch {
		return null
	} finally {
		if (handle !== undefined) closeSync(handle)
	}
}

/**
 * Read one member out of an `app.asar` archive, or `null` when the archive is
 * absent, not an asar, or does not carry that member. Only the requested
 * member's bytes are read.
 */
export function asarMember(archive: string, segments: string[]): string | null {
	const header = readAsarHeader(archive)
	if (header === null) return null
	let handle
	try {
		handle = openSync(archive, 'r')
		let node: any = header.root
		for (const segment of segments) {
			node = node?.files?.[segment]
			if (node === undefined) return null
		}
		const size = Number(node?.size)
		const offset = Number(node?.offset)
		if (!Number.isInteger(size) || !Number.isInteger(offset) || size < 0) return null
		const body = Buffer.alloc(size)
		if (readSync(handle, body, 0, size, header.payloadStart + offset) !== size) return null
		return body.toString('utf8')
	} catch {
		return null
	} finally {
		if (handle !== undefined) closeSync(handle)
	}
}
