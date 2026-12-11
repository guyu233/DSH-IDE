import { existsSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { readyStampPath, stateRoot } from './borrow/paths.mjs'

/**
 * Dev checkout: package.json + out/main.js (VSCODE_DEV=1).
 * Slim gulp stage: package.json + out/main.js under plugin/app, optionally
 * stamped with dsh-ide.packaged.json (no VSCODE_DEV).
 * Product (WI-042 C): machine-local stage under %LOCALAPPDATA%/dsh-ide/app —
 * plugin tgz does **not** ship app/; borrow Desktop Electron + local IDE app.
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

function readStampAppDir(env) {
	try {
		const stampFile = readyStampPath(env)
		if (!existsSync(stampFile)) return null
		const stamp = JSON.parse(readFileSync(stampFile, 'utf8'))
		return typeof stamp?.appDir === 'string' && stamp.appDir.length > 0 ? stamp.appDir : null
	} catch {
		return null
	}
}

/**
 * Resolve the compiled IDE application directory on **this machine**.
 *
 * Product order (契约 §0.0 安装可移植 · WI-042 **C** 借用本机):
 * configured → DSH_IDE_APP_DIR → pluginRoot/app → %LOCALAPPDATA%/dsh-ide/app
 * → ready-stamp.appDir (if still valid) → checkout parent (dev last resort).
 *
 * Returns null when none validate — never invents a fake root.
 * Plugin tgz must not embed app/; Desktop Electron is discovered separately.
 */
export function resolveAppDir({ configured, pluginRoot, env = process.env } = {}) {
	const stampAppDir = readStampAppDir(env)
	const candidates = [
		configured ? resolve(configured) : null,
		env.DSH_IDE_APP_DIR ? resolve(env.DSH_IDE_APP_DIR) : null,
		pluginRoot ? join(pluginRoot, 'app') : null,
		join(stateRoot(env), 'app'),
		stampAppDir ? resolve(stampAppDir) : null,
		pluginRoot ? resolve(pluginRoot, '..') : null,
	].filter(Boolean)

	for (const dir of candidates) {
		if (isAppDir(dir)) return dir
	}
	return null
}

/** User-facing install hint when resolveAppDir returns null (no checkout required). */
export const APP_DIR_MISSING_HINT =
	'IDE application not found on this machine. Place a compiled app (package.json + out/main.js + out/cli.js) at %LOCALAPPDATA%/dsh-ide/app, or set DSH_IDE_APP_DIR. The plugin tgz does not ship app/ — it borrows Desktop Electron and the local IDE app (contract §0.0 / WI-042 C).'
