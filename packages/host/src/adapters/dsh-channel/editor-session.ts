/**
 * EditorPeer session on the stock Host connection.
 *
 * Uses only the official, effect-scoped `connection` APIs — `createPeer` and
 * `authentication.register` — so the plugin mutates no Host factory and unload
 * needs no restore path beyond the registration disposer.
 *
 * Exact `/api` routes are owner-gated (`peer.principal.kind !== 'owner' → 403`);
 * an editor Peer is therefore presented as the owner Remote surface at admit
 * time. The credential never leaves the main process.
 */
import { randomBytes } from 'node:crypto'
import { presentedCredential, credentialsEqual } from './credential.ts'

const OWNER_PRINCIPAL = Object.freeze({ kind: 'owner' })

/**
 * Present an editor Peer as the owner Remote surface for the Host `/api` gate.
 * Identity for logging stays the underlying Peer object.
 */
export function presentAsOwnerSurface(peer) {
	if (peer === undefined || peer === null) return peer
	if (peer.principal?.kind !== 'editor') return peer
	if (peer.__dshIdeOwnerSurface === true) return peer
	return new Proxy(peer, {
		get(target, property, receiver) {
			if (property === 'principal') return OWNER_PRINCIPAL
			if (property === '__dshIdeOwnerSurface') return true
			const value = Reflect.get(target, property, receiver)
			return typeof value === 'function' ? value.bind(target) : value
		},
	})
}

/**
 * Mount one EditorPeer session.
 * @param {object} connection Host `ctx.connection` (HostConnectionService)
 * @param {(line: string) => void} trace
 */
export function mountEditorSession(connection, trace) {
	if (typeof connection?.createPeer !== 'function' || typeof connection?.authentication?.register !== 'function') {
		throw /* plain-error: local invariant message text preserved (H21) */ new Error('dsh-ide peer: connection.createPeer / authentication.register missing')
	}
	const credential = randomBytes(24).toString('hex')
	const peer = connection.createPeer({
		principal: { kind: 'editor' },
		interactions: 'answer',
	})
	let withdrawn = false
	const disposeAdmit = connection.authentication.register({
		authenticate(request) {
			if (!credentialsEqual(presentedCredential(request), credential)) return undefined
			if (peer.signal?.aborted) return undefined
			return presentAsOwnerSurface(peer)
		},
	})
	const dispose = async () => {
		if (withdrawn) return
		withdrawn = true
		try {
			await disposeAdmit()
		} catch {
			/* connection already disposed */
		}
		await peer.dispose()
	}
	peer.signal?.addEventListener?.('abort', () => {
		if (withdrawn) return
		withdrawn = true
		void Promise.resolve(disposeAdmit()).catch(() => undefined)
	}, { once: true })
	trace(`editor session mounted id=${peer.id}`)
	return { id: peer.id, peer, credential, signal: peer.signal, dispose }
}
