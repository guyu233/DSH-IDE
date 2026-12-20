/**
 * PATH-first executable resolution — mirrors DSH Host
 * `subprocess.resolveExecutable(command)` for tools Desktop does not ship
 * (notably `git`). Prefer the first PATH hit; never invent Desktop install paths.
 */
import { existsSync, accessSync, constants } from 'node:fs'
import { delimiter, isAbsolute, join } from 'node:path'

function pathEnvValue(env = process.env) {
	if (process.platform === 'win32') {
		const hit = Object.keys(env).find((k) => k.toLowerCase() === 'path')
		return env[hit ?? 'Path'] ?? ''
	}
	return env.PATH ?? ''
}

function isExecutableFile(file) {
	if (!existsSync(file)) return false
	try {
		accessSync(file, constants.X_OK)
		return true
	} catch {
		// Windows often lacks X_OK semantics; existence of .exe/.cmd is enough.
		return process.platform === 'win32'
	}
}

function winPathext(env = process.env) {
	const raw = env.PATHEXT ?? '.COM;.EXE;.BAT;.CMD'
	return raw.split(';').map((x) => x.trim()).filter(Boolean)
}

/**
 * Resolve `command` to an absolute path using PATH (+ PATHEXT on Windows).
 * @param {string} command bare name (`git`) or absolute path
 * @param {NodeJS.ProcessEnv} [env]
 * @returns {string | null}
 */
export function resolveSystemExecutable(command, env = process.env) {
	if (typeof command !== 'string' || !command.trim()) return null
	const name = command.trim()

	if (isAbsolute(name)) {
		return isExecutableFile(name) ? name : null
	}

	const pathValue = pathEnvValue(env)
	const dirs = pathValue.split(delimiter).filter(Boolean)
	const extensions =
		process.platform === 'win32'
			? name.includes('.')
				? ['']
				: winPathext(env)
			: ['']

	for (const dir of dirs) {
		for (const ext of extensions) {
			const candidate = join(dir, ext ? `${name}${ext}` : name)
			if (isExecutableFile(candidate)) {
				return candidate
			}
		}
	}
	return null
}
