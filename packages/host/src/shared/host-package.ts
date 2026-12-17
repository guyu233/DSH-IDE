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
 *
 * A packaged Desktop install keeps its Host packages *inside* `app.asar`
 * (`resources/app.asar/dsh/node_modules/...`), and only the native/large ones
 * are mirrored under `app.asar.unpacked`. Two readers are therefore needed, in
 * this order:
 *
 *   1. **Inside Electron** (the Host's own process): the uploaded asar `fs`
 *      patch resolves archive members, so the member is imported in place —
 *      zero extraction, zero disk cost. Measured: `import(pathToFileURL(
 *      '<resources>/app.asar/dsh/node_modules/@deepseek-ai/schemastery/
 *      lib/index.js'))` succeeds under the Desktop binary with
 *      `ELECTRON_RUN_AS_NODE=1`.
 *   2. **Plain Node** (offline probes, CLI): members are invisible, so the
 *      package's dependency closure is extracted into a temp module root keyed
 *      by the archive identity. Only the closure is copied — never the whole
 *      packed `node_modules`, which carries a 189 MiB LibreOffice payload and
 *      measures 474 MiB / 21 984 files in total.
 */
import {
	closeSync,
	existsSync,
	mkdirSync,
	openSync,
	readFileSync,
	readdirSync,
	readSync,
	rmSync,
	statSync,
	writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, isAbsolute, join } from 'node:path'
import { pathToFileURL } from 'node:url'

/** Relative Host package roots inside a Desktop install (extracted layout). */
const HOST_PACKAGE_ROOTS = [
	['resources', 'app.asar', 'dsh', 'node_modules'],
	['resources', 'app.asar.unpacked', 'dsh', 'node_modules'],
]

/** The packed archive itself, relative to an install root. */
const ASAR_ARCHIVE = ['resources', 'app.asar']

/** Archive-relative root of the packed module tree. */
const PACKED_NODE_MODULES = ['dsh', 'node_modules']

function installRoots(env = process.env) {
	const roots = []
	const push = (value) => {
		if (typeof value !== 'string' || value.trim() === '') return
		const root = value.trim()
		if (!roots.includes(root)) roots.push(root)
	}
	push(env.DSH_DESKTOP_DSH_DIR)
	if (typeof (process as any).resourcesPath === 'string' && (process as any).resourcesPath.length > 0) {
		push(dirname((process as any).resourcesPath))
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
 * True when this process runs inside Electron, whose `fs` understands asar
 * members. Checked structurally (no `electron` import) so a plain Node process
 * never pays for a failed resolve.
 */
function hasAsarFsPatch() {
	try {
		return typeof process.versions.electron === 'string' && process.versions.electron.length > 0
	} catch {
		return false
	}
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
	const entry = declaredEntry(manifest)
	return entry === null ? null : join(dir, entry)
}

/**
 * Entry path from a parsed package manifest: `exports["."]`, else
 * `module` / `main`, else `index.js`.
 * @param {Record<string, unknown>} manifest
 * @returns {string | null}
 */
function declaredEntry(manifest) {
	const exported = manifest?.exports?.['.']
	const entry = typeof exported === 'string'
		? exported
		: (exported?.import ?? exported?.default ?? manifest?.module ?? manifest?.main ?? 'index.js')
	return typeof entry === 'string' && entry.length > 0 ? entry : null
}

/**
 * Extract the JSON text of an `app.asar` header. The container is a two-level
 * Chromium pickle:
 *
 *   uint32 payloadPickleSize   // fixed: 4 (the header pickle is the payload)
 *   uint32 headerPickleSize    // size of the header pickle, i.e. JSON + 4
 *   uint32 jsonSize            // size of the JSON header
 *   jsonSize bytes of JSON     // the first 4 are pickle padding, the last NULs
 *   payload bytes              // member offsets are relative to here - 4
 *
 * @param {Buffer} header bytes read from the archive start
 * @returns {string | null} the JSON text, or `null` when it is not framed
 */
function asarHeaderText(header) {
	let end = header.length
	while (end > 0 && header[end - 1] === 0) end -= 1
	const start = header.indexOf(0x7b /* { */)
	if (start < 0 || start >= end || header[end - 1] !== 0x7d /* } */) return null
	return header.subarray(start, end).toString('utf8')
}

/** Absolute `app.asar` paths of the installs that ship one, in probe order. */
function asarArchives(env = process.env) {
	const out = []
	for (const root of installRoots(env)) {
		if (isProfileRoot(root, env)) continue
		const file = join(root, ...ASAR_ARCHIVE)
		if (existsSync(file) && statSync(file).isFile()) out.push(file)
	}
	return out
}

/**
 * Parse an `app.asar` header.
 * @param {string} archive
 * @returns {{ root: Record<string, any>, payloadStart: number } | null}
 */
function readAsarHeader(archive) {
	let handle
	try {
		handle = openSync(archive, 'r')
		const head = Buffer.alloc(16)
		if (readSync(handle, head, 0, 16, 0) !== 16) return null
		const headerPickleSize = head.readUInt32LE(4)
		const jsonSize = head.readUInt32LE(8)
		if (jsonSize === 0 || jsonSize + 4 !== headerPickleSize) return null
		const header = Buffer.alloc(jsonSize)
		if (readSync(handle, header, 0, jsonSize, 12) !== jsonSize) return null
		const text = asarHeaderText(header)
		if (text === null) return null
		return { root: JSON.parse(text), payloadStart: 8 + headerPickleSize }
	} catch {
		return null
	} finally {
		if (handle !== undefined) closeSync(handle)
	}
}

/**
 * Read one member out of an `app.asar` archive, or `null` when the archive is
 * absent, not an asar, or does not carry that member.
 *
 * The header is decoded once per call and only the requested member is read,
 * so the cost is two small reads even though the archive is hundreds of MiB.
 * @param {string} archive absolute `app.asar` path
 * @param {string[]} segments member path inside the archive
 * @returns {string | null} the member text
 */
export function asarMember(archive, segments) {
	const header = readAsarHeader(archive)
	if (header === null) return null
	let handle
	try {
		handle = openSync(archive, 'r')
		let node = header.root
		for (const segment of segments) {
			node = node?.files?.[segment]
			if (node === undefined) return null
		}
		const size = Number(node?.size)
		const offset = Number(node?.offset)
		if (!Number.isInteger(size) || !Number.isInteger(offset) || size < 0) return null
		const body = Buffer.alloc(size)
		if (readSync(handle, body, 0, size, header.payloadStart + offset) !== size) return null
		return body.toString('utf8')
	} catch {
		return null
	} finally {
		if (handle !== undefined) closeSync(handle)
	}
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
		// A cold profile resolves nothing at all: the bare specifier fails, or a
		// checked-in ESM shim points into the archive that plain Node cannot read.
		if (!unresolved && !isAsarResolutionError(error)) throw error
	}
	for (const dir of hostPackageDirs(name, env)) {
		if (!existsSync(join(dir, 'package.json'))) continue
		const file = packageEntry(dir)
		if (file === null || !existsSync(file)) continue
		return import(pathToFileURL(file).href)
	}
	for (const archive of asarArchives(env)) {
		const loaded = await loadPackedPackage(archive, name)
		if (loaded !== null) return loaded
	}
	throw new Error(
		`dsh-ide: cannot resolve Host package ${name} from the plugin graph or the Desktop install`,
	)
}

/**
 * Import one package out of an `app.asar` archive.
 *
 * Inside Electron the member is imported in place (the asar `fs` patch makes it
 * readable), which costs no extraction. In plain Node the archive is extracted
 * first, limited to the package's dependency closure.
 *
 * @param {string} archive absolute `app.asar` path
 * @param {string} name package name, e.g. `@deepseek-ai/schemastery`
 * @returns {Promise<Record<string, unknown> | null>}
 */
async function loadPackedPackage(archive, name) {
	const segments = [...PACKED_NODE_MODULES, ...name.split('/').filter(Boolean)]
	const manifestText = asarMember(archive, [...segments, 'package.json'])
	if (manifestText === null) return null
	let entry
	try {
		entry = declaredEntry(JSON.parse(manifestText))
	} catch {
		return null
	}
	if (entry === null) return null

	if (hasAsarFsPatch()) {
		const member = pathToFileURL(join(archive, ...segments, ...entry.split('/'))).href
		try {
			return await import(member)
		} catch {
			// Fall through: an archive that Electron cannot import from reads the
			// same way as plain Node, so the extraction path still applies.
		}
	}

	const modulesRoot = packedModulesDir(archive)
	const file = join(modulesRoot, ...name.split('/').filter(Boolean), ...entry.split('/'))
	if (!existsSync(file) && !extractClosure(archive, name, modulesRoot)) return null
	if (!existsSync(file)) return null
	pruneExtractionRoots()
	return import(pathToFileURL(file).href)
}

/** Extraction root for a packed module closure, stable across processes. */
function packedModulesDir(archive) {
	let identity = 'unknown'
	try {
		const stats = statSync(archive)
		identity = `${stats.size}-${Math.trunc(stats.mtimeMs)}`
	} catch {
		// Keep the shared fallback bucket; extraction still verifies the entry.
	}
	return join(extractionRoot(), identity, 'node_modules')
}

/** Name of the env var that overrides the extraction root (probe isolation). */
const EXTRACTION_ROOT_ENV = 'DSH_IDE_HOST_PACKAGES_DIR'

/**
 * Parent directory of every extraction identity.
 *
 * `DSH_IDE_HOST_PACKAGES_DIR` overrides it so a probe runner can hand each
 * probe its own tree instead of sharing `%TEMP%/dsh-ide-host-packages`
 * (DSH-013). Anything that is not an absolute path is ignored rather than
 * silently resolving against the cwd.
 */
function extractionRoot(env = process.env) {
	const override = env[EXTRACTION_ROOT_ENV]
	if (typeof override === 'string' && isAbsolute(override.trim())) return override.trim()
	return join(tmpdir(), 'dsh-ide-host-packages')
}

/** How many archive identities stay on disk; older ones are removed. */
const KEEP_EXTRACTIONS = 2

/**
 * Drop extraction roots left by previous Desktop builds.
 *
 * Each archive identity (size + mtime) owns one directory, so every Desktop
 * upgrade would otherwise leave its copy behind forever. Only this plugin's own
 * `dsh-ide-host-packages` root is touched, and the directories are selected by
 * modification time, keeping the newest `KEEP_EXTRACTIONS` (DSH-011).
 *
 * Best-effort by design: a locked or racing directory stays and is retried on
 * the next resolution, never turned into a plugin fault.
 */
function pruneExtractionRoots() {
	const root = extractionRoot()
	try {
		const entries = []
		for (const name of readdirSync(root)) {
			const dir = join(root, name)
			try {
				entries.push({ dir, at: statSync(dir).mtimeMs })
			} catch {
				// Vanished between listing and stat: nothing to prune.
			}
		}
		entries.sort((a, b) => b.at - a.at)
		for (const stale of entries.slice(KEEP_EXTRACTIONS)) {
			try {
				rmSync(stale.dir, { recursive: true, force: true })
			} catch {
				// Locked by another process: retried on the next resolution.
			}
		}
	} catch {
		// No extraction root yet, or unreadable temp: nothing to prune.
	}
}

/**
 * Extract `name` plus its transitive dependency closure under `modulesRoot`.
 *
 * Host peers import each other (`schemastery` needs `@deepseek-ai/cosmokit`,
 * `dsh-tools` needs `@deepseek-ai/dsh-scope`), so a single package would fail
 * Node's resolution for those specifiers. The closure is walked from each
 * extracted manifest's `dependencies` + `peerDependencies`, and a specifier that
 * is neither packed nor already extracted is ignored — the Host guarantees it.
 *
 * @param {string} archive
 * @param {string} name root package
 * @param {string} modulesRoot destination `node_modules`
 * @returns {boolean} whether the root package landed on disk
 */
function extractClosure(archive, name, modulesRoot) {
	const header = readAsarHeader(archive)
	if (header === null) return false
	let packed = header.root
	for (const segment of PACKED_NODE_MODULES) packed = packed?.files?.[segment]
	if (packed?.files === undefined) return false

	const queue = [name]
	const seen = new Set()
	let extractedRoot = false
	const handle = openSync(archive, 'r')
	try {
		while (queue.length > 0) {
			const current = queue.shift()
			if (seen.has(current)) continue
			seen.add(current)
			// Scoped names nest one directory (`@scope/name`); unscoped names are
			// a single segment of the flat packed `node_modules`.
			const node = resolvePacked(packed, current)
			if (node?.files === undefined) continue
			const manifestText = readPackedMember(handle, header, resolvePacked(packed, `${current}/package.json`))
			const target = join(modulesRoot, ...current.split('/'))
			mkdirSync(target, { recursive: true })
			writeAsarTree(handle, header.payloadStart, node, target)
			if (current === name) extractedRoot = true
			if (manifestText === null) continue
			let manifest
			try {
				manifest = JSON.parse(manifestText)
			} catch {
				continue
			}
			for (const dep of dependencyNames(manifest)) queue.push(dep)
		}
	} catch {
		return false
	} finally {
		closeSync(handle)
	}
	return extractedRoot
}

/**
 * Walk the packed `node_modules` tree to one member node.
 * @param {Record<string, any>} modulesRoot the packed `node_modules` node
 * @param {string} path package-relative path, e.g. `@scope/name/package.json`
 * @returns {Record<string, any> | undefined}
 */
function resolvePacked(modulesRoot, path) {
	let node = modulesRoot
	for (const segment of path.split('/').filter(Boolean)) {
		node = node?.files?.[segment]
		if (node === undefined) return undefined
	}
	return node
}

/** Read a file node's bytes from the archive payload. */
function readPackedMember(handle, header, node) {
	if (node?.files !== undefined) return null
	const size = Number(node?.size)
	const offset = Number(node?.offset)
	if (!Number.isInteger(size) || !Number.isInteger(offset) || size < 0) return null
	const body = Buffer.alloc(size)
	if (readSync(handle, body, 0, size, header.payloadStart + offset) !== size) return null
	return body.toString('utf8')
}

/** Dependency specifiers a manifest can import at module load. */
function dependencyNames(manifest) {
	const names = []
	for (const field of ['dependencies', 'optionalDependencies', 'peerDependencies']) {
		const block = manifest?.[field]
		if (block === null || typeof block !== 'object') continue
		for (const name of Object.keys(block)) names.push(name)
	}
	return names
}

/** Recursively write one asar node (directory or file) under `target`. */
function writeAsarTree(handle: any, payloadStart: any, node: any, target: string) {
	if (node?.files !== undefined) {
		for (const [name, child] of Object.entries(node.files) as [string, any][]) {
			if (child?.link !== undefined) continue
			if (child?.files !== undefined) {
				const dir = join(target, name)
				mkdirSync(dir, { recursive: true })
				writeAsarTree(handle, payloadStart, child, dir)
				continue
			}
			const size = Number(child?.size)
			const offset = Number(child?.offset)
			if (!Number.isInteger(size) || !Number.isInteger(offset)) continue
			const body = Buffer.alloc(size)
			if (readSync(handle, body, 0, size, payloadStart + offset) !== size) continue
			writeFileSync(join(target, name), body)
		}
	}
}
