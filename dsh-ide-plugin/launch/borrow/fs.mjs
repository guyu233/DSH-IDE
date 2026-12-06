/**
 * Filesystem primitives for borrow materialisation (hardlink / junction).
 * Fail closed — no silent copy degradation lane.
 */
import { copyFileSync, existsSync, linkSync, mkdirSync, rmSync, statSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { dirname } from 'node:path'

export function envEnabled(name, env = process.env) {
	if (!name) return true
	const value = env[name]
	return !(value === '0' || value === 'false' || value === 'off')
}

/** Fail-closed hardlink only — never silent-copy. */
export function hardlinkOnly(src, dst) {
	try {
		linkSync(src, dst)
		return 'hardlink'
	} catch (error) {
		throw new Error(`borrow hardlink failed ${src} → ${dst}: ${error?.message ?? error}`)
	}
}

export function makeJunction(target, linkPath) {
	try {
		execFileSync('cmd', ['/c', 'mklink', '/J', linkPath, target], {
			windowsHide: true,
			stdio: 'ignore',
		})
		return 'junction'
	} catch (error) {
		throw new Error(`borrow junction failed ${linkPath} → ${target}: ${error?.message ?? error}`)
	}
}

/**
 * Ensure `dst` is a same-size hardlink of `src`.
 * Optional `backup` keeps the previous file as `<dst>.native` once.
 */
export function materializeFile(src, dst, { backup = false } = {}) {
	const backupPath = `${dst}.native`
	mkdirSync(dirname(dst), { recursive: true })

	if (existsSync(dst) && existsSync(src) && statSync(dst).size === statSync(src).size) {
		return { action: 'present', path: dst, size: statSync(src).size }
	}

	if (backup && existsSync(dst) && !existsSync(backupPath)) {
		copyFileSync(dst, backupPath)
	}
	if (existsSync(dst)) rmSync(dst, { force: true })
	const action = hardlinkOnly(src, dst)
	return { action, path: dst, size: statSync(src).size }
}

export function restoreNativeBackup(dst) {
	const backupPath = `${dst}.native`
	if (!existsSync(backupPath)) return { action: 'disabled', path: dst }
	rmSync(dst, { force: true })
	copyFileSync(backupPath, dst)
	return { action: 'restored', path: dst }
}

export function sameSize(a, b) {
	try {
		return existsSync(a) && existsSync(b) && statSync(a).size === statSync(b).size
	} catch {
		return false
	}
}
