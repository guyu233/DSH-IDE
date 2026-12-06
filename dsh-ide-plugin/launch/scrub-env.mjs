/**
 * Launch env for the IDE process.
 *
 * Requires `@deepseek-ai/dsh-subprocess.scrubbedParentEnv` (Host module graph).
 * No local dual-path scrub — missing Host scrub fails closed.
 *
 * Official open-in-app still leaks ELECTRON_RUN_AS_NODE into GUI children;
 * we always strip Electron identity markers here, then stamp DSH_PARENT_PID.
 */

/** Markers that make Electron binaries start as Node (must not reach IDE GUI). */
const ELECTRON_IDENTITY = new Set([
	'ELECTRON_RUN_AS_NODE',
	'ELECTRON_NO_ATTACH_CONSOLE',
	'ELECTRON_FORCE_IS_PACKAGED',
])

/**
 * @returns {Promise<() => Record<string, string>>}
 */
export async function loadScrubbedParentEnv() {
	let mod
	try {
		mod = await import('@deepseek-ai/dsh-subprocess')
	} catch (error) {
		throw new Error(
			`dsh-ide launch: @deepseek-ai/dsh-subprocess required for scrubbedParentEnv (${error?.message ?? error})`,
		)
	}
	if (typeof mod.scrubbedParentEnv !== 'function') {
		throw new Error('dsh-ide launch: @deepseek-ai/dsh-subprocess.scrubbedParentEnv missing')
	}
	return mod.scrubbedParentEnv
}

/**
 * Scrub → drop Electron identity → stamp parent pid → merge borrow overlay.
 * @param {() => Record<string, string>} scrubbedParentEnv
 * @param {number|string} parentPid
 * @param {Record<string, string>} [borrowEnv] absolute paths from the borrow layer
 * @param {{ packaged?: boolean, editorCredential?: string }} [opts]
 *   packaged: when true (plugin/app gulp stage), omit VSCODE_DEV.
 *   editorCredential: Scheme D session credential for IDE main process (never renderer).
 */
export function ideLaunchEnv(scrubbedParentEnv, parentPid, borrowEnv = {}, opts = {}) {
	const base = {}
	for (const [name, value] of Object.entries(scrubbedParentEnv())) {
		if (ELECTRON_IDENTITY.has(name.toUpperCase())) continue
		base[name] = value
	}
	base.DSH_PARENT_PID = String(parentPid)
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
