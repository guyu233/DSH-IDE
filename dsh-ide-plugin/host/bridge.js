/**
 * Peer ownership for the door.
 *
 * The plugin owns exactly one Peer (principal `owner`). Every forwarded call
 * runs as that Peer, so DSH's own permission model applies unchanged. There is
 * no second identity and no borrowed cookie.
 */
import { timingSafeEqual } from 'node:crypto'

export function createBridge(ctx, trace, ticket) {
	let peer = null
	let handler = null

	function ticketMatches(value) {
		if (typeof value !== 'string') return false
		const actual = Buffer.from(value, 'utf8')
		const expected = Buffer.from(ticket, 'utf8')
		return actual.length === expected.length && timingSafeEqual(actual, expected)
	}

	function ensurePeer(connection) {
		if (peer && peer.signal?.aborted !== true) return peer
		if (peer) {
			trace('peer aborted; recreating')
			peer = null
		}
		try {
			peer = connection.createPeer({ principal: { kind: 'owner' }, interactions: 'answer' })
			trace(`peer created id=${peer?.id ?? 'n/a'}`)
		} catch (error) {
			trace(`peer create failed: ${error}`)
			peer = null
		}
		return peer
	}

	function ensureHandler(connection) {
		if (handler) return handler
		try {
			handler = connection.createSharedFetchHandler('/api')
			trace('shared fetch handler ready')
		} catch (error) {
			trace(`shared fetch handler failed: ${error}`)
			handler = null
		}
		return handler
	}

	/**
	 * A request that presents our ticket speaks for our Peer. Registering the
	 * provider is what makes `/api/remote.mux` upgrades work too.
	 */
	function registerProvider(connection, authentication) {
		try {
			const auth = authentication ?? connection.authentication
			const disposeProvider = auth.register({
				authenticate(request) {
					const header = request?.headers?.authorization ?? request?.headers?.Authorization
					if (typeof header !== 'string') return undefined
					if (!header.startsWith('DshIde ')) return undefined
					if (!ticketMatches(header.slice('DshIde '.length))) return undefined
					return ensurePeer(connection) ?? undefined
				},
			})
			trace('auth provider registered')
			return disposeProvider
		} catch (error) {
			trace(`auth provider failed: ${error}`)
			return undefined
		}
	}

	return { ticket, ticketMatches, ensurePeer, ensureHandler, registerProvider }
}
