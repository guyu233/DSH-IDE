/**
 * EditorPeer — Host first-class IDE session principal (Scheme D).
 *
 * Product path: IDE speaks as `principal.kind: 'editor'`, not borrowed owner.
 * Credential stays out of the renderer; only the IDE main process / Host plugin hold it.
 */
import { randomBytes } from 'node:crypto'
import type { PeerId, PeerScope } from '@deepseek-ai/dsh-typert-protocol'
import type { ConnectionInteractions } from './connect-protocol.ts'
import type { ConnectionTrustRequest } from './rpc.ts'

/** Authorization scheme for EditorPeer session credentials. */
export const EDITOR_AUTH_SCHEME = 'DshEditor'

declare module '@deepseek-ai/dsh-typert-protocol' {
  interface PrincipalMap {
    /**
     * IDE window / DSH-IDE Host plugin session.
     * Exact `/api` Fetch routes admit `editor` with the same rights as `owner`
     * for the IDE data plane (mux, resources, handlers) — not a narrowed guest.
     */
    editor: { readonly kind: 'editor' }
  }
}

/** Mount options for {@link HostConnectionHandle.createEditorPeer}. */
export interface CreateEditorPeerOptions {
  /** Default `answer` so L4 inbox / reverse interactions can complete. */
  readonly interactions?: ConnectionInteractions
}

/**
 * Live EditorPeer session handle.
 * `credential` is for main-process Authorization only — never boot HTML / renderer.
 */
export interface EditorPeerHandle {
  readonly id: PeerId
  readonly peer: PeerScope
  readonly credential: string
  readonly signal: AbortSignal
  /** Tear down Peer + withdraw admit. Safe to call more than once. */
  dispose(): Promise<void>
}

/** Parse `Authorization: DshEditor <credential>` from a trust request. */
export function presentedEditorCredential(request: ConnectionTrustRequest): string | undefined {
  const raw = request.headers?.authorization
  const value = Array.isArray(raw) ? raw[0] : raw
  if (typeof value !== 'string') return undefined
  const prefix = `${EDITOR_AUTH_SCHEME} `
  if (!value.startsWith(prefix)) return undefined
  const credential = value.slice(prefix.length).trim()
  return credential.length > 0 ? credential : undefined
}

/** Build the Authorization header value for an editor credential. */
export function editorAuthorization(credential: string): string {
  return `${EDITOR_AUTH_SCHEME} ${credential}`
}

/** Mint a fresh editor session credential (opaque hex). */
export function mintEditorCredential(): string {
  return randomBytes(24).toString('hex')
}

/** Principals admitted to exact `/api` Fetch routes (IDE data plane parity). */
export function admitsExactFetchPrincipal(kind: string): boolean {
  return kind === 'owner' || kind === 'editor'
}
