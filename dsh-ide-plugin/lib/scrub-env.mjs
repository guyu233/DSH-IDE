/**
 * Prefer DSH's official credential scrub; fall back to the same pattern if the
 * package is not resolvable from this plugin's load path.
 *
 * Official open-in-app then also drops `ELECTRON_RUN_AS_NODE` so Electron IDEs
 * do not start as plain Node under the Desktop Host.
 */

const SENSITIVE_ENV_PATTERN = /KEY|PASSWORD|SECRET|TOKEN/i

function localScrubbedParentEnv() {
	const out = {}
	for (const [name, value] of Object.entries(process.env)) {
		if (value === undefined) continue
		if (SENSITIVE_ENV_PATTERN.test(name)) continue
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
		// Plugin may resolve outside the Host module graph; local scrub matches the pattern.
	}
	return localScrubbedParentEnv
}

/** Scrub + clear ELECTRON_RUN_AS_NODE + stamp DSH parent pid (open-in-app × our lifecycle). */
export function ideLaunchEnv(scrubbedParentEnv, parentPid) {
	const base = Object.fromEntries(
		Object.entries(scrubbedParentEnv()).filter(([name]) => name.toUpperCase() !== 'ELECTRON_RUN_AS_NODE'),
	)
	base.DSH_PARENT_PID = String(parentPid)
	return base
}
