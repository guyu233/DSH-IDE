import { existsSync } from 'node:fs'
import { join, resolve } from 'node:path'

export function isAppDir(dir) {
	return existsSync(join(dir, 'package.json')) && existsSync(join(dir, 'out', 'main.js'))
}

/**
 * Resolve the compiled IDE application directory.
 * Shared by the Host plugin and the PATH-facing `dsh-ide-open` CLI.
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
