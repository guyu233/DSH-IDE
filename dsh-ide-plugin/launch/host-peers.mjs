/**
 * Install-time Host peer wiring (γ companion to borrow).
 *
 * Reads `peerDependencies` from this plugin's package.json, probes each package
 * under the live Desktop install using INSTALL_REL-style relative segments
 * (never a hardcoded machine path), then connects it into
 * `<pluginRoot>/node_modules/...` so Node can resolve the bare specifier.
 *
 * Connection preference:
 * - real directory: relative symlink → junction → copy
 * - asar package: ESM re-export shim with a **relative** import to the Host
 *   entry (transitive deps keep resolving inside Host `dsh/node_modules`)
 */
import { createRequire } from 'node:module'
import {
	cpSync,
	existsSync,
	mkdirSync,
	readFileSync,
	rmSync,
	symlinkSync,
	writeFileSync,
} from 'node:fs'
import { dirname, isAbsolute, join, relative, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { discoverDsh } from './borrow/discover.mjs'
import { INSTALL_REL } from './borrow/paths.mjs'
import { makeJunction } from './borrow/fs.mjs'

/**
 * Relative locations of a Host-shipped package under a Desktop install root.
 * @param {string[]} nameParts e.g. ['@deepseek-ai', 'dsh-tools']
 * @returns {string[][]}
 */
export function peerRelativeCandidates(nameParts) {
	const out = [
		['resources', 'app.asar', 'dsh', 'node_modules', ...nameParts],
		['resources', 'app.asar.unpacked', 'dsh', 'node_modules', ...nameParts],
		[...INSTALL_REL.unpackedModules, ...nameParts],
	]
	if (nameParts[0] === '@deepseek-ai') {
		out.push([...INSTALL_REL.deepseekModules, ...nameParts.slice(1)])
	}
	return out
}

/** @param {string} name */
export function peerNameParts(name) {
	return name.split('/').filter(Boolean)
}

/** @param {string} absPath */
export function isInsideAsar(absPath) {
	const normalized = absPath.split(/[/\\]/).join('/')
	return normalized.includes('/app.asar/')
}

/**
 * Install roots to probe — derived from the live process / discoverDsh, not literals.
 * @returns {{ kind: string, root: string }[]}
 */
export function peerProbeRoots(env = process.env) {
	const roots = []
	const seen = new Set()
	const push = (kind, root) => {
		if (!root) return
		const abs = resolve(root)
		if (seen.has(abs)) return
		seen.add(abs)
		roots.push({ kind, root: abs })
	}

	if (typeof process.resourcesPath === 'string' && process.resourcesPath.length > 0) {
		push('resourcesPath-parent', dirname(process.resourcesPath))
	}
	if (env.DSH_DESKTOP_DSH_DIR) {
		push('env:DSH_DESKTOP_DSH_DIR', env.DSH_DESKTOP_DSH_DIR)
	}
	const found = discoverDsh()
	if (found.root) push(`discoverDsh:${found.source ?? 'unknown'}`, found.root)

	return roots
}

/**
 * @param {string} pluginRoot
 * @param {string} name
 */
export function peerAlreadyResolvable(pluginRoot, name) {
	try {
		createRequire(join(pluginRoot, 'package.json')).resolve(name)
		return true
	} catch {
		return false
	}
}

/**
 * True when the peer is already wired under this plugin's node_modules
 * (symlink / junction / copy / asar re-export shim). Host asar interception
 * alone must NOT count — that evaporates outside the Desktop loader.
 * @param {string} pluginRoot
 * @param {string} name
 */
export function peerLocallyWired(pluginRoot, name) {
	const dest = peerLinkPath(pluginRoot, name)
	return existsSync(join(dest, 'package.json'))
}

/**
 * @param {string} pluginRoot
 * @param {string} name
 */
export function peerLinkPath(pluginRoot, name) {
	return join(pluginRoot, 'node_modules', ...peerNameParts(name))
}

/**
 * @param {{ root: string, rel: string[] }} candidate
 * @returns {string | null} absolute package dir when package.json exists
 */
export function resolvePeerCandidate(candidate) {
	const abs = join(candidate.root, ...candidate.rel)
	const pkgJson = join(abs, 'package.json')
	if (!existsSync(pkgJson)) return null
	try {
		const pkg = JSON.parse(readFileSync(pkgJson, 'utf8'))
		if (typeof pkg.name === 'string' && pkg.name.length > 0) return abs
	} catch {
		return null
	}
	return abs
}

/**
 * Probe every install root × relative candidate until a package is found.
 * @param {string} name
 * @param {{ env?: NodeJS.ProcessEnv }} [options]
 * @returns {{ source: string, root: string, rel: string[], kind: string } | null}
 */
export function probeHostPeer(name, options = {}) {
	const nameParts = peerNameParts(name)
	const rels = peerRelativeCandidates(nameParts)
	for (const { kind, root } of peerProbeRoots(options.env)) {
		for (const rel of rels) {
			const source = resolvePeerCandidate({ root, rel })
			if (source) return { source, root, rel, kind }
		}
	}
	return null
}

/**
 * @param {string} pkgDir
 * @returns {string} absolute entry file
 */
export function resolvePackageEntry(pkgDir) {
	const pkg = JSON.parse(readFileSync(join(pkgDir, 'package.json'), 'utf8'))
	const exp = pkg.exports?.['.']
	const main = typeof exp === 'string'
		? exp
		: (exp?.default ?? exp?.import ?? pkg.module ?? pkg.main ?? 'index.js')
	return resolve(pkgDir, main)
}

/**
 * Asar packages cannot be junctioned; copying breaks transitive Host deps.
 * Write a tiny ESM package that re-exports the Host entry via a relative path
 * so nested bare imports still resolve under Host `dsh/node_modules`.
 * @param {string} sourcePkgDir
 * @param {string} dest
 * @returns {'asar-reexport' | 'present'}
 */
export function writeAsarReexportShim(sourcePkgDir, dest) {
	const src = resolve(sourcePkgDir)
	const dst = resolve(dest)
	const srcPkg = JSON.parse(readFileSync(join(src, 'package.json'), 'utf8'))
	const entry = resolvePackageEntry(src)

	const specifier = asarReexportSpecifier(dst, entry)

	if (existsSync(join(dst, 'package.json')) && existsSync(join(dst, 'index.js'))) {
		try {
			const existing = JSON.parse(readFileSync(join(dst, 'package.json'), 'utf8'))
			if (existing.name === srcPkg.name && existing.version === srcPkg.version && existing.dshIdePeerShim === true) {
				const body = readFileSync(join(dst, 'index.js'), 'utf8')
				const quoted = JSON.stringify(specifier)
				if (body.includes(`export { default } from ${quoted}`) && body.includes(`export * from ${quoted}`)) {
					return 'present'
				}
			}
		} catch {
			// rewrite
		}
	}

	rmSync(dst, { recursive: true, force: true })
	mkdirSync(dst, { recursive: true })

	writeFileSync(join(dst, 'package.json'), `${JSON.stringify({
		name: srcPkg.name,
		version: srcPkg.version,
		type: 'module',
		main: './index.js',
		exports: { '.': './index.js' },
		dshIdePeerShim: true,
	}, null, 2)}\n`)
	// `export *` does NOT re-export `default`. schemastery (and others) are
	// default-only — without an explicit default re-export, Cordis fails to
	// load config.mjs (`import z from '@deepseek-ai/schemastery'`) and the
	// whole plugin never applies.
	writeFileSync(
		join(dst, 'index.js'),
		`export { default } from ${JSON.stringify(specifier)}\nexport * from ${JSON.stringify(specifier)}\n`,
	)
	return 'asar-reexport'
}

/**
 * Build an ESM import specifier that Node can load.
 * Prefer a relative path when it stays on the same volume and has no spaces /
 * odd characters; otherwise use a file:// URL (required for "DeepSeek Harness"
 * install paths and cross-drive Windows layouts).
 * @param {string} destDir
 * @param {string} entryFile
 */
export function asarReexportSpecifier(destDir, entryFile) {
	const entry = resolve(entryFile)
	const rel = relative(resolve(destDir), entry)
	if (!rel || isAbsolute(rel)) {
		return pathToFileURL(entry).href
	}
	const posix = rel.split('\\').join('/')
	const relativeSpec = posix.startsWith('.') ? posix : `./${posix}`
	// Spaces / quotes / brackets break bare relative import paths in ESM.
	if (/[\s"'<>|]/.test(relativeSpec)) {
		return pathToFileURL(entry).href
	}
	return relativeSpec
}

/**
 * Connect a probed source into plugin node_modules.
 * Prefers a relative symlink so the link itself carries no machine-absolute path.
 * @param {string} source
 * @param {string} dest
 * @returns {'present' | 'symlink-rel' | 'junction' | 'copy' | 'asar-reexport'}
 */
export function connectPeerPackage(source, dest) {
	const src = resolve(source)
	const dst = resolve(dest)
	mkdirSync(dirname(dst), { recursive: true })

	if (isInsideAsar(src)) {
		return writeAsarReexportShim(src, dst)
	}

	if (existsSync(dst)) {
		try {
			const pkg = JSON.parse(readFileSync(join(dst, 'package.json'), 'utf8'))
			const srcPkg = JSON.parse(readFileSync(join(src, 'package.json'), 'utf8'))
			if (pkg.name === srcPkg.name && pkg.version === srcPkg.version && !pkg.dshIdePeerShim) {
				return 'present'
			}
		} catch {
			// replace stale link / partial tree
		}
		rmSync(dst, { recursive: true, force: true })
	}

	const relTarget = relative(dirname(dst), src)
	if (relTarget && relTarget !== '') {
		try {
			symlinkSync(relTarget, dst, 'dir')
			return 'symlink-rel'
		} catch {
			// Windows may require elevation for symlinks — try junction next
		}
	}

	try {
		makeJunction(src, dst)
		return 'junction'
	} catch {
		cpSync(src, dst, { recursive: true })
		return 'copy'
	}
}

/**
 * Ensure every package.json peerDependency is resolvable from pluginRoot.
 * @param {{ pluginRoot: string, env?: NodeJS.ProcessEnv, peers?: Record<string, string> }} options
 * @returns {{ ok: true, linked: object[] } | { ok: false, error: string, linked: object[] }}
 */
export function ensureHostPeers(options) {
	const pluginRoot = resolve(options.pluginRoot)
	const env = options.env ?? process.env
	const pkg = JSON.parse(readFileSync(join(pluginRoot, 'package.json'), 'utf8'))
	const peers = options.peers ?? pkg.peerDependencies ?? {}
	const names = Object.keys(peers)
	const linked = []

	for (const name of names) {
		// Always probe + connect. Do not skip on peerAlreadyResolvable alone:
		// Host's profile-resolution bootstrap makes asar packages look resolvable
		// without a plugin-local link, and a stale asar shim (e.g. spaced
		// relative path) would otherwise be left forever as action=present.
		const probed = probeHostPeer(name, { env })
		if (!probed) {
			if (peerLocallyWired(pluginRoot, name) && peerAlreadyResolvable(pluginRoot, name)) {
				linked.push({ name, action: 'present' })
				continue
			}
			return {
				ok: false,
				error: `Host peer not found: ${name} (probed Desktop install relative paths under resources/app.asar[/unpacked]/dsh/node_modules)`,
				linked,
			}
		}

		const dest = peerLinkPath(pluginRoot, name)
		const action = connectPeerPackage(probed.source, dest)
		linked.push({
			name,
			action,
			rel: probed.rel.join('/'),
			fromKind: probed.kind,
		})

		if (!peerAlreadyResolvable(pluginRoot, name)) {
			return {
				ok: false,
				error: `Host peer linked but still unresolved: ${name} → ${dest}`,
				linked,
			}
		}
	}

	return { ok: true, linked }
}

/**
 * Import a Host peer after ensureHostPeers (or when already resolvable).
 * @param {string} name
 * @param {{ pluginRoot: string, env?: NodeJS.ProcessEnv }} options
 */
export async function importHostPeer(name, options) {
	const ensured = ensureHostPeers({
		pluginRoot: options.pluginRoot,
		env: options.env,
		peers: { [name]: '*' },
	})
	if (!ensured.ok) {
		throw new Error(ensured.error)
	}
	return import(name)
}
