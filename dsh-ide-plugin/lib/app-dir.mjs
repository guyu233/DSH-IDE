import { existsSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

/**
 * Dev checkout: package.json + out/main.js (VSCODE_DEV=1).
 * Slim gulp stage: package.json + out/main.js under plugin/app, optionally
 * stamped with dsh-ide.packaged.json (no VSCODE_DEV).
 */
export function isAppDir(dir) {
	return existsSync(join(dir, 'package.json')) && existsSync(join(dir, 'out', 'main.js'))
}

export function isPackagedAppDir(dir) {
	if (!isAppDir(dir)) {
		return false
	}
	if (existsSync(join(dir, 'dsh-ide.packaged.json'))) {
		return true
	}
	// gulp package lays down asar deps; checkout uses real node_modules.
	return existsSync(join(dir, 'node_modules.asar'))
		|| existsSync(join(dir, 'node_modules.asar.unpacked'))
}

/**
 * Resolve the compiled IDE application directory.
 * Shared by the Host plugin and the PATH-facing `dsh-ide-open` CLI.
 *
 * Preference: configured → env → plugin/app (slim) → checkout parent.
 */
export function resolveAppDir({ configured, pluginRoot, env = process.env } = {}) {
	const candidates = [
		configured ? resolve(configured) : null,
		env.DSH_IDE_APP_DIR ? resolve(env.DSH_IDE_APP_DIR) : null,
		pluginRoot ? join(pluginRoot, 'app') : null,
		pluginRoot ? resolve(pluginRoot, '..') : null,
	].filter(Boolean)

	for (const dir of candidates) {
		if (isAppDir(dir)) return dir
	}
	return candidates[candidates.length - 1]
}

export function readPackagedStamp(appDir) {
	const stampPath = join(appDir, 'dsh-ide.packaged.json')
	if (!existsSync(stampPath)) {
		return null
	}
	try {
		return JSON.parse(readFileSync(stampPath, 'utf8'))
	} catch {
		return null
	}
}
