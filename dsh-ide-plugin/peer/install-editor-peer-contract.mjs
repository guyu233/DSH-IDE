/**
 * Ensure live Host `connection` exposes Scheme D EditorPeer contract.
 *
 * Prefer native `createEditorPeer` from a matching Desktop client-connection.
 * If the running lib is stale, install the identical contract on the live
 * instance (editor principal + DshEditor admit) — never borrow owner.
 */
import { randomBytes } from 'node:crypto'
import { presentedCredential, credentialsEqual } from './credential.mjs'

/**
 * @param {object} connection - Host `ctx.connection`
 * @param {(msg: string) => void} trace
 * @returns {'native' | 'installed'}
 */
export function installEditorPeerContract(connection, trace) {
	if (typeof connection.createEditorPeer === 'function') {
		trace('editor peer contract: native createEditorPeer')
		return 'native'
	}

	if (typeof connection.createPeer !== 'function' || typeof connection.authentication?.register !== 'function') {
		throw new Error(
			'dsh-ide peer: cannot install EditorPeer contract — connection.createPeer / authentication.register missing',
		)
	}

	connection.createEditorPeer = function createEditorPeer(options = {}) {
		if (connection.disposed === true) {
			throw new Error('connection: cannot create an EditorPeer after disposal')
		}
		const credential = randomBytes(24).toString('hex')
		const peer = connection.createPeer({
			principal: { kind: 'editor' },
			interactions: options.interactions ?? 'answer',
		})
		let withdrawn = false
		const disposeAdmit = connection.authentication.register({
			authenticate(request) {
				const presented = presentedCredential(request)
				if (!credentialsEqual(presented, credential)) return undefined
				if (peer.signal?.aborted) return undefined
				return peer
			},
		})
		const dispose = async () => {
			if (withdrawn) return
			withdrawn = true
			try {
				await disposeAdmit()
			} catch {
				/* fiber already gone */
			}
			await peer.dispose()
		}
		peer.signal?.addEventListener?.('abort', () => {
			if (withdrawn) return
			withdrawn = true
			void Promise.resolve(disposeAdmit()).catch(() => undefined)
		}, { once: true })
		return {
			id: peer.id,
			peer,
			credential,
			signal: peer.signal,
			dispose,
		}
	}

	wrapSharedFetchHandler(connection, trace)
	trace('editor peer contract: installed on live connection (Desktop lib was stale)')
	return 'installed'
}

/**
 * Wrap createSharedFetchHandler so exact `/api` routes admit editor as well as owner.
 * Product IDE mux/RPC uses the interceptor path (already admits any authenticated Peer).
 */
function wrapSharedFetchHandler(connection, trace) {
	if (typeof connection.createSharedFetchHandler !== 'function') return
	if (connection.__dshEditorFetchWrapped === true) return

	const original = connection.createSharedFetchHandler.bind(connection)
	connection.createSharedFetchHandler = (channel) => {
		const handler = original(channel)
		return {
			requestBodyMode: (request) => handler.requestBodyMode(request),
			async fetch(request, peer) {
				const pathname = new URL(request.url).pathname
				const route = connection.fetchRoutes?.get?.(pathname)
				if (route?.methods?.has?.(request.method) === true) {
					const kind = peer?.principal?.kind
					if (kind !== 'owner' && kind !== 'editor') {
						return new Response('forbidden', { status: 403 })
					}
					return route.fetch(request)
				}
				return handler.fetch(request, peer)
			},
		}
	}
	connection.__dshEditorFetchWrapped = true
	trace('editor peer contract: shared fetch factory admits editor')
}
