/**
 * Single entry that materialises every borrow for one cold IDE launch.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve, sep } from 'node:path'
import { LINK_INTO_APP, PATH_ONLY, PRUNE_AFTER_BORROW } from './catalog.mjs'
import { ensureElectronRuntime, ensureVSCodeApp } from './electron.mjs'
import { envEnabled, materializeFile, restoreNativeBackup } from './fs.mjs'
import {
	BORROW_MANIFEST_VERSION,
	borrowManifestPath,
	INSTALL_REL,
	stateRoot,
} from './paths.mjs'
import { ensureToolShimBin } from './shims.mjs'
import { resolveSystemExecutable } from './system-path.mjs'

function joinFrom(root, parts) {
	return join(root, ...parts)
}

/** `node_modules/<pkg>` or `node_modules/@scope/<pkg>` that must already exist. */
function packageRootMarker(appRoot, toParts) {
	const nm = toParts.indexOf('node_modules')
	if (nm < 0) return null
	const first = toParts[nm + 1]
	if (!first) return null
	if (first.startsWith('@')) {
		const scoped = toParts[nm + 2]
		if (!scoped) return null
		return join(appRoot, ...toParts.slice(0, nm + 3))
	}
	return join(appRoot, ...toParts.slice(0, nm + 2))
}

function materializeLinkIntoApp({ root, appDir, env = process.env }) {
	const appRoot = resolve(appDir)
	const results = []

	for (const item of LINK_INTO_APP) {
		const src = joinFrom(root, item.from)
		const dst = joinFrom(appRoot, item.to)

		if (!envEnabled(item.env, env)) {
			results.push({
				id: item.id,
				group: item.group,
				kind: 'link-into-app',
				...(item.backup ? restoreNativeBackup(dst) : { action: 'disabled', path: dst }),
			})
			continue
		}

		if (!existsSync(src)) {
			results.push({
				id: item.id,
				group: item.group,
				kind: 'link-into-app',
				action: 'missing-source',
				path: dst,
				source: src,
			})
			continue
		}

		// Require the npm package root (two levels up from typical bin/native paths)
		// so we never invent empty package trees. Helper subdirs may be created.
		const packageMarker = packageRootMarker(appRoot, item.to)
		if (packageMarker && !existsSync(packageMarker)) {
			results.push({
				id: item.id,
				group: item.group,
				kind: 'link-into-app',
				action: 'missing-target-package',
				path: dst,
			})
			continue
		}

		mkdirSync(dirname(dst), { recursive: true })
		const outcome = materializeFile(src, dst, { backup: !!item.backup })
		results.push({
			id: item.id,
			group: item.group,
			kind: 'link-into-app',
			source: src,
			...outcome,
		})
	}

	return results
}

/**
 * Plain Node cannot `existsSync` inside `app.asar`; Electron can.
 * If the path walks through an `.asar` archive that exists as a file, treat the
 * virtual path as resolved so Host (Electron) and probes (Node) agree.
 */
function pathExistsOrAsarVirtual(absPath) {
	if (existsSync(absPath)) return true
	const parts = absPath.split(/[/\\]/).filter((p, i) => p || i === 0)
	const asarAt = parts.findIndex((p) => p === 'app.asar')
	if (asarAt < 0) return false
	const asarFilePath = parts[0].endsWith(':')
		? `${parts[0]}${sep}${parts.slice(1, asarAt + 1).join(sep)}`
		: parts.slice(0, asarAt + 1).join(sep)
	return existsSync(asarFilePath)
}

function resolvePathOnly({ root, env = process.env }) {
	const results = []
	for (const item of PATH_ONLY) {
		if (item.systemCommand) {
			const resolved = resolveSystemExecutable(item.systemCommand, env)
			results.push({
				id: item.id,
				group: item.group,
				kind: 'path',
				action: resolved ? 'resolved' : 'missing-source',
				path: resolved,
				source: item.systemCommand,
				envKey: item.envKey,
			})
			continue
		}
		const path = joinFrom(root, item.from)
		const ok = pathExistsOrAsarVirtual(path)
		results.push({
			id: item.id,
			group: item.group,
			kind: 'path',
			action: ok ? 'resolved' : 'missing-source',
			path: ok ? path : null,
			source: path,
			envKey: item.envKey,
		})
	}
	return results
}

function pruneRedundant({ appDir, linked }) {
	const appRoot = resolve(appDir)
	const success = new Set(
		linked
			.filter((row) => row.action === 'hardlink' || row.action === 'copy' || row.action === 'present')
			.map((row) => row.id),
	)
	const results = []
	for (const item of PRUNE_AFTER_BORROW) {
		if (!success.has(item.when)) {
			results.push({ id: item.id, kind: 'prune-app', action: 'skipped', reason: `borrow ${item.when} not ready` })
			continue
		}
		const target = joinFrom(appRoot, item.path)
		if (!existsSync(target)) {
			results.push({ id: item.id, kind: 'prune-app', action: 'absent', path: target })
			continue
		}
		if (item.deleteNamed) {
			const deleted = deleteNamedDirs(target, item.deleteNamed)
			results.push({
				id: item.id,
				kind: 'prune-app',
				action: deleted.length ? 'deleted' : 'absent',
				path: target,
				deleted,
			})
			continue
		}
		rmSync(target, { recursive: true, force: true })
		results.push({ id: item.id, kind: 'prune-app', action: 'deleted', path: target })
	}
	return results
}

/** Recursively remove directories whose basename equals `name`. */
function deleteNamedDirs(root, name) {
	const deleted = []
	if (!existsSync(root)) return deleted
	for (const entry of readdirSync(root, { withFileTypes: true })) {
		const full = join(root, entry.name)
		if (!entry.isDirectory()) continue
		if (entry.name === name) {
			rmSync(full, { recursive: true, force: true })
			deleted.push(full)
			continue
		}
		deleted.push(...deleteNamedDirs(full, name))
	}
	return deleted
}

function buildEnvOverlay(pathRows) {
	const env = {}
	for (const row of pathRows) {
		if (row.action === 'resolved' && row.path && row.envKey) {
			env[row.envKey] = row.path
		}
	}
	return env
}

function writeManifest(manifest) {
	const file = borrowManifestPath()
	mkdirSync(dirname(file), { recursive: true })
	writeFileSync(file, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8')
	return file
}

/**
 * @param {{ root: string, version: string, appDir: string, skipMaterialize?: boolean, env?: NodeJS.ProcessEnv }} options
 * `skipMaterialize` = focus-only reuse: refresh path/shim rows + manifest, skip hardlinks/prune.
 */
export function materializeBorrow({ root, version, appDir, skipMaterialize = false, env = process.env }) {
	const electron = ensureElectronRuntime({ root, version })
	const app = ensureVSCodeApp(electron.dir, appDir)

	const linked = skipMaterialize ? [] : materializeLinkIntoApp({ root, appDir, env })
	const paths = resolvePathOnly({ root, env })
	const pruned = skipMaterialize ? [] : pruneRedundant({ appDir, linked })
	const byId = Object.fromEntries(paths.map((row) => [row.id, row]))
	const shims = ensureToolShimBin({
		node: byId.node?.action === 'resolved' ? byId.node.path : null,
		pnpm: byId.pnpm?.action === 'resolved' ? byId.pnpm.path : null,
		pnpx: byId.pnpx?.action === 'resolved' ? byId.pnpx.path : null,
		python: byId.python?.action === 'resolved' ? byId.python.path : null,
		git: byId.git?.action === 'resolved' ? byId.git.path : null,
		env,
	})
	const shimRow = {
		id: 'shimBin',
		group: 'cli',
		kind: 'path',
		action: 'resolved',
		path: shims.dir,
		source: shims.dir,
		envKey: 'DSH_IDE_BORROWED_SHIM_BIN',
	}
	const allPaths = [...paths, shimRow]
	const envOverlay = buildEnvOverlay(allPaths)

	const manifest = {
		version: BORROW_MANIFEST_VERSION,
		updatedAt: new Date().toISOString(),
		dshRoot: root,
		electronVersion: version,
		runtimeDir: electron.dir,
		appDir: resolve(appDir),
		stateRoot: stateRoot(env),
		electron,
		app,
		resources: Object.fromEntries(
			[...linked, ...allPaths]
				.filter((row) => row.path)
				.map((row) => [
					row.id,
					{
						kind: row.kind,
						action: row.action,
						path: row.path,
						source: row.source ?? null,
						envKey: row.envKey ?? null,
						group: row.group,
					},
				]),
		),
		linked,
		paths: allPaths,
		shims,
		pruned,
		envOverlay,
		installLayout: {
			asar: joinFrom(root, INSTALL_REL.asar),
			unpacked: joinFrom(root, INSTALL_REL.unpacked),
			primaryRuntime: joinFrom(root, INSTALL_REL.primaryRuntime),
		},
		/** Compact Desktop toolchain facts for diagnostics / min-version guards. */
		desktopToolchain: readDesktopToolchainSummary(byId),
	}

	const manifestFile = writeManifest(manifest)
	manifest.manifestFile = manifestFile
	return manifest
}

/** Read the last written borrow manifest, if any. */
export function readBorrowManifest(env = process.env) {
	try {
		return JSON.parse(readFileSync(borrowManifestPath(env), 'utf8'))
	} catch {
		return null
	}
}

function readDesktopToolchainSummary(byId) {
	const versionsPath = byId.versionsJson?.action === 'resolved' ? byId.versionsJson.path : null
	const runtimePath = byId.runtimeJson?.action === 'resolved' ? byId.runtimeJson.path : null
	return {
		versionsJson: versionsPath,
		runtimeJson: runtimePath,
		versions: readJsonObject(versionsPath),
		runtime: summarizeRuntimeJson(readJsonObject(runtimePath)),
	}
}

function readJsonObject(file) {
	if (!file) return null
	try {
		const value = JSON.parse(readFileSync(file, 'utf8'))
		return value && typeof value === 'object' ? value : null
	} catch {
		return null
	}
}

function summarizeRuntimeJson(runtime) {
	if (!runtime) return null
	return {
		desktopVersion: runtime.desktopVersion ?? null,
		platform: runtime.platform ?? null,
		arch: runtime.arch ?? null,
		node: runtime.node ?? null,
		pnpm: runtime.pnpm ?? null,
		python: runtime.python ?? null,
		payloadDigest: runtime.payloadDigest ?? null,
	}
}
