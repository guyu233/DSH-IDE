/**
 * Product discovery: `$DSH_HOME/dsh-ide-endpoint.json` — **no credential/ticket**.
 * Session credential: `$DSH_HOME/dsh-ide-editor-credential.json` (main-process only).
 */
import { chmodSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { trace } from '../shared/trace.mjs'

function dshHome() {
	const fromEnv = process.env.DSH_HOME
	if (typeof fromEnv === 'string' && fromEnv.trim()) return fromEnv.trim()
	return join(homedir(), '.dsh')
}

export const ENDPOINT_FILE = join(dshHome(), 'dsh-ide-endpoint.json')
export const CREDENTIAL_FILE = join(dshHome(), 'dsh-ide-editor-credential.json')

/** Product endpoint version: discovery metadata only (no ticket). */
const ENDPOINT_VERSION = 2

function writeSecureJson(file, facts) {
	mkdirSync(dirname(file), { recursive: true })
	writeFileSync(file, `${JSON.stringify(facts, null, 2)}\n`, {
		encoding: 'utf8',
		mode: 0o600,
	})
	try {
		chmodSync(file, 0o600)
	} catch {
		/* Windows may ignore mode bits. */
	}
}

export function writeEndpoint(facts) {
	if (facts.ticket !== undefined) {
		throw new Error('dsh-ide peer: product endpoint must not include ticket (Scheme D)')
	}
	writeSecureJson(ENDPOINT_FILE, {
		...facts,
		version: facts.version ?? ENDPOINT_VERSION,
	})
	trace(`endpoint written port=${facts.port} peerId=${facts.peerId ?? 'n/a'} instance=${facts.instanceId ?? 'n/a'}`)
}

export function writeCredential(facts) {
	if (typeof facts.credential !== 'string' || facts.credential.length === 0) {
		throw new Error('dsh-ide peer: credential required')
	}
	writeSecureJson(CREDENTIAL_FILE, {
		version: 1,
		authScheme: 'DshEditor',
		credential: facts.credential,
		peerId: facts.peerId ?? null,
		instanceId: facts.instanceId ?? null,
		updatedAt: facts.updatedAt ?? new Date().toISOString(),
	})
	trace(`editor credential written peerId=${facts.peerId ?? 'n/a'} instance=${facts.instanceId ?? 'n/a'}`)
}

/**
 * Remove the endpoint file. When `expectPort` is set, only unlink if the
 * on-disk port still matches; when `expectInstanceId` is set, the on-disk
 * generation must match too (avoids wiping a newer Host's file during HMR).
 */
export function clearEndpoint(expectPort, expectInstanceId) {
	try {
		const current = JSON.parse(readFileSync(ENDPOINT_FILE, 'utf8'))
		if (typeof expectPort === 'number' && current?.port !== expectPort) {
			trace(`endpoint clear skipped expectPort=${expectPort} disk=${current?.port}`)
			return
		}
		if (expectInstanceId !== undefined && current?.instanceId !== expectInstanceId) {
			trace(`endpoint clear skipped expectInstance=${expectInstanceId} disk=${current?.instanceId ?? 'n/a'}`)
			return
		}
	} catch {
		/* missing or unreadable - still try unlink */
	}
	try {
		unlinkSync(ENDPOINT_FILE)
		trace('endpoint cleared')
	} catch {
		/* already gone */
	}
}

export function clearCredential(expectInstanceId) {
	try {
		const current = JSON.parse(readFileSync(CREDENTIAL_FILE, 'utf8'))
		if (expectInstanceId !== undefined && current?.instanceId !== expectInstanceId) {
			trace(`credential clear skipped expectInstance=${expectInstanceId} disk=${current?.instanceId ?? 'n/a'}`)
			return
		}
	} catch {
		/* missing or unreadable - still try unlink */
	}
	try {
		unlinkSync(CREDENTIAL_FILE)
		trace('editor credential cleared')
	} catch {
		/* already gone */
	}
}

export function readEndpoint() {
	try {
		return JSON.parse(readFileSync(ENDPOINT_FILE, 'utf8'))
	} catch {
		return null
	}
}

export function readCredential() {
	try {
		return JSON.parse(readFileSync(CREDENTIAL_FILE, 'utf8'))
	} catch {
		return null
	}
}
