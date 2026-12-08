/**
 * EditorPeer ownership for the IDE session (Scheme D).
 *
 * Fail closed: mount failures throw — never soft-null peer, never borrow owner.
 */
import { randomUUID } from 'node:crypto'
import { credentialsEqual } from './credential.mjs'
import { installEditorPeerContract } from './install-editor-peer-contract.mjs'

/**
 * @param {(msg: string) => void} trace
 */
export function createBridge(trace) {
	// One plugin instance owns one discovery generation. A newer instance may
	// reuse the same webServer port and peer id during HMR, so cleanup must be
	// keyed by this token rather than by port alone.
	const instanceId = randomUUID()
	/** @type {{ id: string, peer: object, credential: string, signal: AbortSignal, dispose: () => Promise<void> } | null} */
	let handle = null

	function credentialMatches(value) {
		if (!handle) return false
		return credentialsEqual(value, handle.credential)
	}

	function ensureMounted(connection) {
		if (handle && handle.signal?.aborted !== true) return handle
		if (handle) {
			trace('editor peer aborted; remounting')
			const previous = handle
			handle = null
			void previous.dispose().catch(() => undefined)
		}
		installEditorPeerContract(connection, trace)
		if (typeof connection.createEditorPeer !== 'function') {
			throw new Error(
				'dsh-ide peer: createEditorPeer unavailable after contract install — Host connection is unusable',
			)
		}
		handle = connection.createEditorPeer({ interactions: 'answer' })
		trace(`editor peer mounted id=${handle?.id ?? 'n/a'}`)
		return handle
	}

	async function dispose() {
		if (!handle) return
		const current = handle
		handle = null
		await current.dispose()
	}

	return {
		get instanceId() {
			return instanceId
		},
		get credential() {
			return handle?.credential
		},
		get peerId() {
			return handle?.id
		},
		credentialMatches,
		ensureMounted,
		dispose,
	}
}
