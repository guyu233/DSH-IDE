/**
 * Resolve a DSH Host package from the plugin's own module graph first, then
 * from the running Desktop install.
 *
 * The Host imports a bundle (and therefore `config.mjs`) before `apply()` can
 * run `ensureHostPeers`. A cold profile has no plugin-local `node_modules`, so a
 * bare `@deepseek-ai/schemastery` import would fail before the plugin ever
 * activates. The installed sibling plugin `dsh-update-checker` solves the same
 * bootstrap with an explicit Desktop fallback; this module is that mechanism,
 * kept in one place for every Host package the plugin imports eagerly.
 */
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { pathToFileURL } from 'node:url'

/** Relative Host package roots inside a Desktop install. */
const HOST_PACKAGE_ROOTS = [
	['resources', 'app.asar', 'dsh', 'node_modules'],
	['resources', 'app.asar.unpacked', 'dsh', 'node_modules'],
]

function installRoots(env = process.env) {
	const roots = []
	const push = (value) => {
		if (typeof value !== 'string' || value.trim() === '') return
		const root = value.trim()
		if (!roots.includes(root)) roots.push(root)
	}
	push(env.DSH_DESKTOP_DSH_DIR)
	if (typeof process.resourcesPath === 'string' && process.resourcesPath.length > 0) {
		push(dirname(process.resourcesPath))
	}
	if (typeof process.execPath === 'string' && process.execPath.length > 0) {
		push(dirname(process.execPath))
	}
	if (env.LOCALAPPDATA) push(join(env.LOCALAPPDATA, 'Programs', 'DeepSeek Harness'))
	// Last resort: an installed profile can carry the Host package as a real
	// directory (pnpm hoists peer deps there). This is also the only source a
	// plain Node process can read — the Desktop install keeps the same files
	// inside app.asar, which needs Electron's fs patch.
	const dshHome = env.DSH_HOME ?? (env.USERPROFILE ? join(env.USERPROFILE, '.dsh') : null)
	push(env.DSH_PROFILE_DIR)
	if (dshHome) {
		push(join(dshHome, 'profiles', 'desktop'))
	}
	return roots
}

/** Roots whose packages live directly under `node_modules`, not inside a Desktop install. */
function isProfileRoot(root, env = process.env) {
	const dshHome = env.DSH_HOME ?? (env.USERPROFILE ? join(env.USERPROFILE, '.dsh') : null)
	return root === env.DSH_PROFILE_DIR?.trim()
		|| (dshHome !== null && root === join(dshHome, 'profiles', 'desktop'))
}

/**
 * True when an unresolved import names a Desktop asar path: the resolver found
 * the package (often a checked-in ESM shim) but plain Node cannot read the
 * asar-packed file. That is the same bootstrap case as an unresolved bare
 * specifier; a missing transitive dependency inside a readable package is not.
 */
function isAsarResolutionError(error) {
	if (error?.code !== 'ERR_MODULE_NOT_FOUND') return false
	const message = String(error.message ?? '')
	return message.includes('app.asar') || message.includes('app.asar.unpacked')
}

/**
 * Candidate package directories, in probe order.
 * @param {string} name package name, e.g. `@deepseek-ai/schemastery`
 * @param {NodeJS.ProcessEnv} [env]
 * @returns {string[]}
 */
function hostPackageDirs(name, env = process.env) {
	const parts = name.split('/').filter(Boolean)
	const out = []
	for (const root of installRoots(env)) {
		if (isProfileRoot(root, env)) {
			out.push(join(root, 'node_modules', ...parts))
			continue
		}
		for (const rel of HOST_PACKAGE_ROOTS) {
			out.push(join(root, ...rel, ...parts))
		}
	}
	return out
}

/**
 * ESM entry declared by a package manifest, or `index.js`.
 * @param {string} dir
 * @returns {string | null}
 */
function packageEntry(dir) {
	let manifest
	try {
		manifest = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'))
	} catch {
		return null
	}
	const exported = manifest?.exports?.['.']
	const entry = typeof exported === 'string'
		? exported
		: (exported?.import ?? exported?.default ?? manifest?.module ?? manifest?.main ?? 'index.js')
	return typeof entry === 'string' && entry.length > 0 ? join(dir, entry) : null
}

/**
 * Import a Host package, falling back to the Desktop install only when the bare
 * specifier itself is unresolved. A missing dependency inside a package that
 * did resolve must surface unchanged.
 * @param {string} name
 * @param {NodeJS.ProcessEnv} [env]
 * @returns {Promise<Record<string, unknown>>}
 */
export async function importHostPackage(name, env = process.env) {
	try {
		return await import(name)
	} catch (error) {
		const unresolved = error?.code === 'ERR_MODULE_NOT_FOUND'
			&& String(error.message).includes(`'${name}'`)
		if (!unresolved && !isAsarResolutionError(error)) throw error
	}
	for (const dir of hostPackageDirs(name, env)) {
		if (!existsSync(join(dir, 'package.json'))) continue
		const file = packageEntry(dir)
		if (file === null || !existsSync(file)) continue
		return import(pathToFileURL(file).href)
	}
	throw new Error(
		`dsh-ide: cannot resolve Host package ${name} from the plugin graph or the Desktop install`,
	)
}
