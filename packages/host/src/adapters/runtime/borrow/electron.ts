/**
 * Borrow the Desktop Electron binary tree into `%LOCALAPPDATA%/dsh-ide/runtime/<ver>`.
 */
import { existsSync, mkdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { ELECTRON_RESOURCE_FILES, ELECTRON_RUNTIME_FILES, EXE_NAME, runtimeDir } from './paths.ts'
import { linkOrCopy, makeJunction, removeDirectoryLink, sameFile } from './fs.ts'

function isComplete(dir, root) {
	if (!existsSync(join(dir, EXE_NAME))) return false
	for (const name of ELECTRON_RUNTIME_FILES) {
		const src = join(root, name)
		if (!existsSync(src)) continue
		const dst = join(dir, name)
		if (!sameFile(src, dst)) return false
	}
	return existsSync(join(dir, 'locales'))
}

/**
 * Hardlink Electron files from the Desktop install. Reuses a complete tree.
 */
export function ensureElectronRuntime({ root, version, env = process.env }) {
	const dir = runtimeDir(version, env)
	if (isComplete(dir, root)) {
		const branding = ensureRuntimeBranding(dir, root)
		return { id: 'electron', dir, action: 'reuse', branding }
	}

	mkdirSync(dir, { recursive: true })
	const linked = []
	for (const name of ELECTRON_RUNTIME_FILES) {
		const src = join(root, name)
		if (!existsSync(src)) continue
		const dst = join(dir, name)
		if (sameFile(src, dst)) continue
		if (existsSync(dst)) rmSync(dst, { force: true })
		linked.push({ name, action: linkOrCopy(src, dst) })
	}

	let locales = 'existing'
	const srcLocales = join(root, 'locales')
	const dstLocales = join(dir, 'locales')
	if (existsSync(srcLocales) && !existsSync(dstLocales)) {
		locales = makeJunction(srcLocales, dstLocales)
	}

	const branding = ensureRuntimeBranding(dir, root)

	writeFileSync(
		join(dir, 'adapter-state.json'),
		JSON.stringify(
			{
				version,
				sourceRoot: root,
				files: linked,
				locales,
				branding,
				createdAt: new Date().toISOString(),
			},
			null,
			2,
		),
	)

	return { id: 'electron', dir, action: 'created', linked, locales, branding }
}

/** Hardlink Desktop icon/tray into `<runtime>/resources/` (next to the app junction). */
function ensureRuntimeBranding(runtimeDirectory, installRoot) {
	const resources = join(runtimeDirectory, 'resources')
	mkdirSync(resources, { recursive: true })
	const linked = []
	for (const name of ELECTRON_RESOURCE_FILES) {
		const src = join(installRoot, 'resources', name)
		if (!existsSync(src)) {
			linked.push({ name, action: 'missing-source' })
			continue
		}
		const dst = join(resources, name)
		if (sameFile(src, dst)) {
			linked.push({ name, action: 'present' })
			continue
		}
		if (existsSync(dst)) rmSync(dst, { force: true })
		linked.push({ name, action: linkOrCopy(src, dst) })
	}
	return linked
}

/** Point `<runtime>/resources/app` at the compiled IDE application. */
export function ensureVSCodeApp(runtimeDirectory, appDir) {
	const resources = join(runtimeDirectory, 'resources')
	const appLink = join(resources, 'app')
	mkdirSync(resources, { recursive: true })

	if (existsSync(appLink)) {
		try {
			if (realpathSync(appLink) === realpathSync(resolve(appDir))) {
				return { path: appLink, action: 'existing' }
			}
		} catch {
			// fall through and replace
		}
		// Only remove the link itself. Electron's bundled Node follows junctions
		// during recursive rmSync and would delete the previous app tree.
		if (!removeDirectoryLink(appLink)) {
			rmSync(appLink, { recursive: true, force: true })
		}
	}

	return { path: appLink, action: makeJunction(resolve(appDir), appLink) }
}
