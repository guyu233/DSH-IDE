/**
 * The paged read this type performs, bound to the Client Remote.
 *
 * Content is the consumer's business: the `file` resource carries metadata only,
 * and the text arrives here one page of lines at a time. The endpoint takes a
 * session and a workspace path while a tab carries a `dsh-resource://file/`
 * session address, so this module also owns that translation.
 */
import type { ClientRemote } from '@deepseek-ai/dsh-api-gateway/client';
import type { RemoteResult } from '@deepseek-ai/dsh-api-remotes/client';
import type { SessionId } from '@deepseek-ai/dsh-session/types';
import type { WorkspaceFileBytes, WorkspaceFileText, WorkspaceLocation } from '@deepseek-ai/dsh-api-workspace-files/types';
/** The slice of the Client Remote this package calls: the generated `workspaceFiles.read`, one page of lines per call. */
export interface WorkspaceFilesReadRemote {
    readonly workspaceFiles: Pick<ClientRemote['workspaceFiles'], 'read'>;
}
/**
 * The read one page performs, injected so the face stays host-free.
 * A Remote call does not reject: the result carries the failure.
 */
export type ReadWorkspaceFilePage = (sessionId: SessionId, location: WorkspaceLocation, offset: number, signal: AbortSignal) => Promise<RemoteResult<WorkspaceFileText>>;
/** The file one tab reads: the session, optional execution host, and path handed to the Host. */
export interface SessionFile {
    /** The Session authorizing the read. */
    readonly sessionId: SessionId;
    /** Non-local execution host identifier; absent for the local filesystem. */
    readonly hostId?: string;
    /** Absolute path the Host receives on the addressed host. */
    readonly path: string;
}
/**
 * Build the wire `WorkspaceLocation` for one addressed Session file.
 * @param file - path and optional host identity.
 * @returns wire location carrying `path` and optional `hostId`.
 */
export declare function locationOf(file: Pick<SessionFile, 'hostId' | 'path'>): WorkspaceLocation;
/**
 * The session, optional host, and path one `dsh-resource://file/…` address names.
 *
 * A `session` address names its own session, optional host, and path, so
 * a tab addressed into another session or host reads from that target. An `absolute`
 * address carries no session and cannot be read here. The registry routes only
 * session-scoped `file` addresses to this type, so an address `parseFileAddress`
 * rejects or that carries no session is a programming error and throws.
 * @param address - a tab's `dsh-resource://file/…` address.
 * @returns the session, optional host, and path to hand the endpoint.
 */
export declare function hostFileOf(address: string): SessionFile;
/**
 * Bind the paged read to one Remote face. The page length is the Host's
 * configured cap, so no `limit` travels.
 * @param remote - the Client Remote carrying the `workspaceFiles` namespace.
 * @returns the read the face performs.
 */
export declare function createReadPage(remote: WorkspaceFilesReadRemote): ReadWorkspaceFilePage;
/** Document bytes borrowed read-only by renderers; copy before transferring to a Worker. */
export type DocumentFileBytes = WorkspaceFileBytes<Uint8Array<ArrayBuffer>>;
/**
 * Read a complete file through the Host endpoint.
 * @param file - Session and path decoded from the tab address.
 * @param signal - owning tab lifetime.
 * @returns complete native bytes, including declared failures.
 */
export type ReadDocumentBytes = (file: SessionFile, signal: AbortSignal) => Promise<RemoteResult<DocumentFileBytes>>;
//# sourceMappingURL=rpc.d.ts.map