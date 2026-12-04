/**
 * Launch env for the IDE process.
 *
 * Prefer `@deepseek-ai/dsh-subprocess.scrubbedParentEnv` (credentials + DSH_*).
 * Official open-in-app still leaks ELECTRON_RUN_AS_NODE into GUI children
 * (deepseek-harness discussions); we always strip Electron identity markers
 * here, then stamp DSH_PARENT_PID for IDE ↔ Host lifetime binding.
 */

const SENSITIVE_ENV_PATTERN = /KEY|PASSWORD|SECRET|TOKEN/i
const DSH_ENV_PREFIX = 'DSH_'
/** Markers that make Electron binaries start as Node (must not reach IDE GUI). */
const ELECTRON_IDENTITY = new Set([
	'ELECTRON_RUN_AS_NODE',
	'ELECTRON_NO_ATTACH_CONSOLE',
	'ELECTRON_FORCE_IS_PACKAGED',
])

/** Same filters as dsh-subprocess scrubbedParentEnv. */
function localScrubbedParentEnv() {
	const out = {}
	for (const [name, value] of Object.entries(process.env)) {
		if (value === undefined) continue
		if (SENSITIVE_ENV_PATTERN.test(name)) continue
		if (name.toUpperCase().startsWith(DSH_ENV_PREFIX)) continue
		out[name] = value
	}
	return out
}

/** @returns {() => Record<string, string>} */
export async function loadScrubbedParentEnv() {
	try {
		const mod = await import('@deepseek-ai/dsh-subprocess')
		if (typeof mod.scrubbedParentEnv === 'function') {
			return mod.scrubbedParentEnv
		}
	} catch {
		// Plugin may resolve outside the Host module graph.
	}
	return localScrubbedParentEnv
}

/** Scrub → drop Electron identity → stamp parent pid. */
export function ideLaunchEnv(scrubbedParentEnv, parentPid) {
	const base = {}
	for (const [name, value] of Object.entries(scrubbedParentEnv())) {
		if (ELECTRON_IDENTITY.has(name.toUpperCase())) continue
		base[name] = value
	}
	base.DSH_PARENT_PID = String(parentPid)
	// The IDE runs from the source checkout (`out/`), not a packaged asar:
	// dev mode maps `vs/../../node_modules` to the real tree and enables the
	// per-file CSS import map that the transpiled layout depends on.
	base.VSCODE_DEV = '1'
	return base
}
