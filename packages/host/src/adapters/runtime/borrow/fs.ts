/**
 * Filesystem primitives for borrow materialisation (hardlink / junction).
 * Fail closed — no silent copy degradation lane.
 */
import { copyFileSync, existsSync, linkSync, lstatSync, mkdirSync, rmSync, rmdirSync, statSync, symlinkSync, unlinkSync, utimesSync } from 'node:fs'
import { dirname } from 'node:path'

/**
 * Remove a directory junction / symlink itself without touching its target.
 * Electron's bundled Node follows junctions during recursive rmSync (system
 * Node does not), so rmSync on a link would delete the whole linked app tree.
 * @param {string} linkPath absolute path of the link
 * @returns {boolean} true when a link was removed
 */
export function removeDirectoryLink(linkPath) {
	let st
	try { st = lstatSync(linkPath) } catch { return false }
	if (!st.isSymbolicLink()) return false
	try { unlinkSync(linkPath) } catch { rmdirSync(linkPath) }
	return true
}

export function envEnabled(name, env = process.env) {
	if (!name) return true
	const value = env[name]
	return !(value === '0' || value === 'false' || value === 'off')
}

/**
 * A hardlink the filesystem refused because source and target live on
 * different volumes (`EXDEV`). Distinct from a permission/IO failure: only
 * this case may fall back to a copy.
 */
export class CrossDeviceLinkError extends /* plain-error: typed error class — it declares code EXDEV itself (H21) */ Error {
	code: string
	src: string
	dst: string
	constructor(src: string, dst: string, cause: any) {
		super(`borrow hardlink refused across volumes ${src} → ${dst}: ${cause?.message ?? cause}`)
		this.name = 'CrossDeviceLinkError'
		this.code = 'EXDEV'
		this.src = src
		this.dst = dst
	}
}

/** Fail-closed hardlink. Throws a typed error when the volumes differ. */
export function hardlinkOnly(src, dst) {
	try {
		linkSync(src, dst)
		return 'hardlink'
	} catch (error) {
		if (error?.code === 'EXDEV') {
			throw new CrossDeviceLinkError(src, dst, error)
		}
		throw /* plain-error: local invariant message text preserved (H21) */ new Error(`borrow hardlink failed ${src} → ${dst}: ${error?.message ?? error}`)
	}
}

/**
 * Hardlink when possible; copy when the target is on another volume.
 *
 * Windows cannot hardlink across volumes, and a checkout on another drive than
 * the Desktop install is ordinary (Host on C:, repository on D:). Failing the
 * whole install there is not "fail closed", it is "fail always". The copy is
 * explicit — callers record `action: 'copy'` — and the destination inherits
 * the source mtime so a later run proves freshness without re-copying. Any
 * other link error still throws.
 */
export function linkOrCopy(src, dst) {
	try {
		return hardlinkOnly(src, dst)
	} catch (error) {
		if (!(error instanceof CrossDeviceLinkError)) {
			throw error
		}
		copyFileSync(src, dst)
		const stat = statSync(src)
		utimesSync(dst, stat.atime, stat.mtime)
		return 'copy'
	}
}

/**
 * True when `dst` already carries `src`'s bytes: same size, and either the
 * same inode (a hardlink) or the same mtime (a copy stamped by {@link linkOrCopy}).
 */
export function sameFile(src, dst) {
	try {
		if (!existsSync(src) || !existsSync(dst)) return false
		const a = statSync(src)
		const b = statSync(dst)
		if (a.size !== b.size) return false
		// Date carries millisecond precision, which is exactly what `utimesSync`
		// can restore on NTFS; `mtimeMs` keeps a sub-millisecond fraction that a
		// copy cannot reproduce.
		return a.ino === b.ino || a.mtime.getTime() === b.mtime.getTime()
	} catch {
		return false
	}
}

export function makeJunction(target, linkPath) {
	try {
		// H27=A: Node's own junction symlink (Windows-only; normalizes to an absolute target, NTFS directory only).
		symlinkSync(target, linkPath, 'junction')
		return 'junction'
	} catch (error) {
		throw /* plain-error: local invariant message text preserved (H21) */ new Error(`borrow junction failed ${linkPath} → ${target}: ${error?.message ?? error}`)
	}
}

/**
 * Ensure `dst` is a same-content link (or stamped copy) of `src`.
 * Optional `backup` keeps the previous file as `<dst>.native` once.
 */
export function materializeFile(src, dst, { backup = false } = {}) {
	const backupPath = `${dst}.native`
	mkdirSync(dirname(dst), { recursive: true })

	if (sameFile(src, dst)) {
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
