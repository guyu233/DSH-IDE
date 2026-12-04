/**
 * Opt-in Host index.html fallback when `readResource` fails.
 * Off by default (control-plane contract); enable with DSH_IDE_ALLOW_DIST_FALLBACK=1.
 */
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

export function readHostIndexTemplate() {
	if (process.env.DSH_IDE_ALLOW_DIST_FALLBACK !== '1') {
		return undefined
	}
	const resourcesPath = process.resourcesPath ?? join(dirname(process.execPath), 'resources')
	const candidates = [
		join(resourcesPath, 'app.asar', 'dsh', 'node_modules', '@deepseek-ai', 'dsh-web-frontend', 'dist', 'index.html'),
		join(resourcesPath, 'app', 'dsh', 'node_modules', '@deepseek-ai', 'dsh-web-frontend', 'dist', 'index.html'),
		join(process.cwd(), 'node_modules', '@deepseek-ai', 'dsh-web-frontend', 'dist', 'index.html'),
	]
	for (const candidate of candidates) {
		try {
			return readFileSync(candidate, 'utf8')
		} catch {
			// Try the next layout.
		}
	}
	return undefined
}
