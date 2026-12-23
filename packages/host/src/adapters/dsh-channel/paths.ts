/**
 * EditorPeer control URL table (single source of truth for Host + IDE `DSH_SESSION`).
 * Credentials never travel in query strings — only Authorization.
 *
 * Data plane paths (`/api`, `/assets`, mux) are Host-native; Origin forwards them directly.
 *
 * GENERATED FILE — do not edit by hand.
 * Source: src/vs/platform/dsh/common/dshProtocol.ts (DSH_SESSION_ROOT / DSH_SESSION)
 * Regenerate: node scripts/gen-peer-paths.mjs   (drift check: --check)
 */
export const SESSION_ROOT = '/dsh-ide'

export const SESSION_PATHS = Object.freeze({
	hello: `${SESSION_ROOT}/hello`,
	render: `${SESSION_ROOT}/render`,
	routes: `${SESSION_ROOT}/routes`,
	apps: `${SESSION_ROOT}/apps`,
	launch: `${SESSION_ROOT}/launch`,
	/** Startup-window policy (which surface opens when DSH starts). */
	startup: `${SESSION_ROOT}/startup`,
	/** Tab / Inline Edit model slots (editor AI; not session model). */
	editorAi: `${SESSION_ROOT}/editor-ai`,
	inbox: `${SESSION_ROOT}/ide/inbox`,
	result: `${SESSION_ROOT}/ide/result`,
	/** IDE→Host fire-and-forget (e.g. editor context dirty). */
	notify: `${SESSION_ROOT}/ide/notify`,
	/** W2 process ownership: IDE main reports its child processes to the host fiber registry. */
	process: `${SESSION_ROOT}/ide/process`,
	/** W3 bridge bus: clientRequestSchema envelope in, serverResponseSchema envelope out. */
	bus: `${SESSION_ROOT}/ide/bus`,
	/** IDE document preview -> DSH Host officeKit conversion (render/generation); additive bridge, TF-10. */
	office: `${SESSION_ROOT}/ide/office`,
	/** AO-17 P0 window registry: IDE main reports per-window lifecycle (POST). */
	windowEvent: `${SESSION_ROOT}/ide/window`,
	/** AO-17 P0 window registry diagnostics (GET). */
	windowList: `${SESSION_ROOT}/ide/windows`,
})

export function isSessionPath(path) {
	for (const sessionPath of Object.values(SESSION_PATHS)) {
		if (path === sessionPath || path.startsWith(`${sessionPath}/`)) return true
	}
	return false
}
