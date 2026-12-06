/**
 * Filesystem primitives for borrow materialisation (hardlink / junction / copy).
 */
import { copyFileSync, cpSync, existsSync, linkSync, mkdirSync, rmSync, statSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { dirname } from 'node:path'

export function envEnabled(name, env = process.env) {
	if (!name) return true
	const value = env[name]
	return !(value === '0' || value === 'false' || value === 'off')
}

export function linkOrCopy(src, dst) {
	try {
		linkSync(src, dst)
		return 'hardlink'
	} catch {
		copyFileSync(src, dst)
		return 'copy'
	}
}

export function makeJunction(target, linkPath) {
	try {
		execFileSync('cmd', ['/c', 'mklink', '/J', linkPath, target], {
			windowsHide: true,
			stdio: 'ignore',
		})
		return 'junction'
	} catch {
		cpSync(target, linkPath, { recursive: true })
		return 'copy'
	}
}

/**
 * Ensure `dst` is a same-size hardlink/copy of `src`.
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
	const action = linkOrCopy(src, dst)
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
