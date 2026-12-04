/**
 * Door ticket: create once per Host process; present only via Authorization.
 */
import { randomBytes } from 'node:crypto'

const SCHEME = 'DshIde '

export function createTicket() {
	return randomBytes(24).toString('hex')
}

function headerValue(req, name) {
	const raw = req.headers?.[name]
	if (Array.isArray(raw)) return raw[0]
	return typeof raw === 'string' ? raw : undefined
}

/** Accepts only `authorization: DshIde <ticket>` — never a query ticket. */
export function presentedTicket(req) {
	const auth = headerValue(req, 'authorization')
	if (typeof auth === 'string' && auth.startsWith(SCHEME)) {
		return auth.slice(SCHEME.length).trim()
	}
	return undefined
}

export function authorizationHeader(ticket) {
	return `${SCHEME}${ticket}`
}
