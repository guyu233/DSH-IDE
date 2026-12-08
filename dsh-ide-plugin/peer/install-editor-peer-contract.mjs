/**
 * Ensure live Host `connection` exposes Scheme D EditorPeer contract.
 *
 * Prefer native `createEditorPeer` from a matching Desktop client-connection.
 * If the running lib is stale, install the identical contract on the live
 * instance (editor principal + DshEditor admit) — never borrow owner.
 *
 * Stock `/api` shared fetch closes over a handler created at connection-plugin
 * apply time (owner-only exact routes + Gateway). Wrapping the factory later
 * cannot rewrite that closure — so authenticated editor Peers are presented as
 * the owner surface at admit time (credential stays in the IDE main process).
 */
import { randomBytes } from 'node:crypto'
import { presentedCredential, credentialsEqual } from './credential.mjs'

/** Recognize a contract installed by this plugin, including pre-marker builds. */
function isInstalledEditorContract(value) {
	if (typeof value !== 'function') return false
	if (value.__dshIdeInstalled === true) return true
	return /EditorPeer after disposal/.test(Function.prototype.toString.call(value))
}

const OWNER_PRINCIPAL = Object.freeze({ kind: 'owner' })

/**
 * Present an editor Peer as the owner Remote surface for Host `/api` gates.
 * Identity for logging remains the underlying Peer object.
 * @param {object | undefined} peer
 */
function presentAsOwnerSurface(peer) {
	if (peer === undefined || peer === null) return peer
	if (peer.principal?.kind !== 'editor') return peer
	if (peer.__dshIdeOwnerSurface === true) return peer
	const view = new Proxy(peer, {
		get(target, prop, receiver) {
			if (prop === 'principal') return OWNER_PRINCIPAL
			if (prop === '__dshIdeOwnerSurface') return true
			const value = Reflect.get(target, prop, receiver)
			return typeof value === 'function' ? value.bind(target) : value
		},
	})
	return view
}

/**
 * @param {object} connection - Host `ctx.connection`
 * @param {(msg: string) => void} trace
 * @returns {'native' | 'installed'}
 */
export function installEditorPeerContract(connection, trace) {
	installAuthenticationElevation(connection, trace)
	wrapSharedFetchHandler(connection, trace)

	const current = connection.createEditorPeer
	const raw = Reflect.get(connection, Symbol.for('cordis.original'))
	const rawCurrent = raw !== null && typeof raw === 'object' ? raw.createEditorPeer : undefined
	const installed = isInstalledEditorContract(current) || isInstalledEditorContract(rawCurrent)
	if (typeof current === 'function' && !installed) {
		trace('editor peer contract: native createEditorPeer')
		return 'native'
	}
	// HMR keeps the previous plugin instance's contract on the live service.
	// Treat it as replaceable, never as native: the old closure is bound to an
	// inactive context and would throw on createPeer.
	if (installed && (current.__dshIdeOwner === connection || rawCurrent?.__dshIdeOwner === connection)) {
		trace('editor peer contract: installed contract reused')
		return 'installed'
	}

	if (typeof connection.createPeer !== 'function' || typeof connection.authentication?.register !== 'function') {
		throw new Error(
			'dsh-ide peer: cannot install EditorPeer contract — connection.createPeer / authentication.register missing',
		)
	}

	const createEditorPeer = function createEditorPeer(options = {}) {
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
				return presentAsOwnerSurface(peer)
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
	createEditorPeer.__dshIdeInstalled = true
	createEditorPeer.__dshIdeOwner = connection
	connection.createEditorPeer = createEditorPeer

	trace('editor peer contract: installed on live connection (Desktop lib was stale)')
	return 'installed'
}

/**
 * Elevate editor Peers returned by any authentication provider (native or
 * installed). Covers the `/api` handler closed over at connection apply time.
 */
function installAuthenticationElevation(connection, trace) {
	const auth = connection.authentication
	if (!auth || typeof auth.register !== 'function') return
	if (auth.__dshEditorAuthOwner === connection) {
		trace('editor peer contract: auth elevation reused')
		return
	}

	const originalRegister = auth.register.bind(auth)
	auth.register = (provider) => {
		if (!provider || typeof provider.authenticate !== 'function') {
			return originalRegister(provider)
		}
		const inner = provider.authenticate.bind(provider)
		return originalRegister({
			...provider,
			authenticate(request) {
				const result = inner(request)
				if (result !== undefined && result !== null && typeof result.then === 'function') {
					return result.then(presentAsOwnerSurface)
				}
				return presentAsOwnerSurface(result)
			},
		})
	}
	auth.__dshEditorAuthOwner = connection
	trace('editor peer contract: auth elevates editor to owner surface')
}

/**
 * Belt-and-suspenders for any future createSharedFetchHandler remount.
 * The live `/api` route usually closed over the pre-wrap handler — see
 * {@link installAuthenticationElevation}.
 */
function wrapSharedFetchHandler(connection, trace) {
	if (typeof connection.createSharedFetchHandler !== 'function') return
	const current = connection.createSharedFetchHandler
	if (current.__dshEditorFetchOwner === connection) {
		trace('editor peer contract: shared fetch wrapper reused')
		return
	}

	const base = typeof current.__dshEditorFetchBase === 'function' ? current.__dshEditorFetchBase : current
	const original = base.bind(connection)
	const wrapper = (channel) => {
		const handler = original(channel)
		return {
			requestBodyMode: (request) => handler.requestBodyMode(request),
			fetch(request, peer) {
				return handler.fetch(request, presentAsOwnerSurface(peer))
			},
		}
	}
	wrapper.__dshEditorFetchBase = base
	wrapper.__dshEditorFetchOwner = connection
	connection.createSharedFetchHandler = wrapper
	trace('editor peer contract: shared fetch factory admits editor as owner surface')
}
