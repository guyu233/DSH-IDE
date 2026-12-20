/**
 * Launch env for the IDE process.
 *
 * Requires `@deepseek-ai/dsh-subprocess.scrubbedParentEnv` (Host module graph).
 * No local dual-path scrub — missing Host scrub fails closed.
 *
 * Official open-in-app still leaks ELECTRON_RUN_AS_NODE into GUI children;
 * Host/Cursor shells also leak VSCODE_* (IPC hook, ESM entrypoint, pid).
 * We strip those here, then stamp DSH_PARENT_PID (+ VSCODE_DEV for checkout).
 */

/** Markers that make Electron binaries start as Node (must not reach IDE GUI). */
const ELECTRON_IDENTITY = new Set([
	'ELECTRON_RUN_AS_NODE',
	'ELECTRON_NO_ATTACH_CONSOLE',
	'ELECTRON_FORCE_IS_PACKAGED',
])

/**
 * Parent-editor / Chromium identity that must not reach the IDE child.
 * Leaking VSCODE_ESM_ENTRYPOINT / VSCODE_IPC_HOOK makes the borrowed Electron
 * load the parent's extension-host entry (or join its IPC) — no code.lock, no window.
 */
const PARENT_EDITOR_IDENTITY = new Set([
	'CHROME_CRASHPAD_PIPE_NAME',
])

/**
 * @param {string} name
 */
function shouldDropParentVar(name) {
	const upper = name.toUpperCase()
	if (ELECTRON_IDENTITY.has(upper)) return true
	if (PARENT_EDITOR_IDENTITY.has(upper)) return true
	// Drop every VSCODE_* from the parent; we re-stamp VSCODE_DEV below when needed.
	if (upper.startsWith('VSCODE_')) return true
	return false
}

/**
 * @returns {Promise<() => Record<string, string>>}
 */
export async function loadScrubbedParentEnv() {
	let mod
	try {
		mod = await import('@deepseek-ai/dsh-subprocess')
	} catch (error) {
		throw /* plain-error: local invariant message text preserved (H21) */ new Error(
			`dsh-ide launch: @deepseek-ai/dsh-subprocess required for scrubbedParentEnv (${error?.message ?? error})`,
		)
	}
	if (typeof mod.scrubbedParentEnv !== 'function') {
		throw /* plain-error: local invariant message text preserved (H21) */ new Error('dsh-ide launch: @deepseek-ai/dsh-subprocess.scrubbedParentEnv missing')
	}
	return mod.scrubbedParentEnv
}

/**
 * Scrub → drop Electron/parent-editor identity → stamp parent pid → merge borrow overlay.
 * @param {() => Record<string, string>} scrubbedParentEnv
 * @param {number|string} parentPid
 * @param {Record<string, string>} [borrowEnv] absolute paths from the borrow layer
 * @param {{ packaged?: boolean, editorCredential?: string }} [opts]
 *   packaged: when true (plugin/app gulp stage), omit VSCODE_DEV.
 *   editorCredential: Scheme D session credential for IDE main process (never renderer).
 */
export function ideLaunchEnv(scrubbedParentEnv: () => Record<string, string>, parentPid: number | string, borrowEnv: Record<string, string> = {}, opts: { packaged?: boolean, editorCredential?: string } = {}) {
	const base: Record<string, string> = {}
	for (const [name, value] of Object.entries(scrubbedParentEnv())) {
		if (shouldDropParentVar(name)) continue
		base[name] = value
	}
	base.DSH_PARENT_PID = String(parentPid)
	// W2.5 closure: the Host may run with a custom DSH_HOME (isolation). Both
	// scrubs drop every DSH_* name, so re-stamp the resolved home explicitly —
	// the IDE main process reads endpoint/credential under it (dshLink.ts).
	const dshHome = process.env['DSH_HOME']
	if (typeof dshHome === 'string' && dshHome.trim().length > 0) {
		base.DSH_HOME = dshHome.trim()
	}
	// Checkout `out/` needs VSCODE_DEV so node_modules + per-file CSS import map resolve.
	// Slim gulp app under plugin/app uses asar layout — do not stamp VSCODE_DEV.
	if (!opts.packaged) {
		base.VSCODE_DEV = '1'
	}
	if (typeof opts.editorCredential === 'string' && opts.editorCredential.length > 0) {
		base.DSH_EDITOR_CREDENTIAL = opts.editorCredential
	}
	for (const [name, value] of Object.entries(borrowEnv)) {
		if (typeof value === 'string' && value) base[name] = value
	}
	return base
}
