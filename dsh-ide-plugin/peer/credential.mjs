/**
 * EditorPeer session credential: Authorization-only, never query.
 * Scheme D replaces legacy `DshIde` tickets.
 */
import { timingSafeEqual } from 'node:crypto'

export const EDITOR_AUTH_SCHEME = 'DshEditor'
const SCHEME_PREFIX = `${EDITOR_AUTH_SCHEME} `

function headerValue(req, name) {
	const raw = req.headers?.[name]
	if (Array.isArray(raw)) return raw[0]
	return typeof raw === 'string' ? raw : undefined
}

/** Accepts only `authorization: DshEditor <credential>` — never a query credential. */
export function presentedCredential(req) {
	const auth = headerValue(req, 'authorization')
	if (typeof auth === 'string' && auth.startsWith(SCHEME_PREFIX)) {
		return auth.slice(SCHEME_PREFIX.length).trim()
	}
	return undefined
}

export function authorizationHeader(credential) {
	return `${SCHEME_PREFIX}${credential}`
}

export function credentialsEqual(a, b) {
	if (typeof a !== 'string' || typeof b !== 'string') return false
	const actual = Buffer.from(a, 'utf8')
	const expected = Buffer.from(b, 'utf8')
	return actual.length === expected.length && timingSafeEqual(actual, expected)
}
