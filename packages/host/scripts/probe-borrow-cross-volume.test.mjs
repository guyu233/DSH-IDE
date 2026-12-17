#!/usr/bin/env node
/**
 * Cross-volume borrow materialisation (EXDEV).
 *
 * Windows cannot hardlink across volumes. A checkout on `D:` with the Desktop
 * install on `C:` is ordinary, and the borrow step previously failed the whole
 * install with `EXDEV: cross-device link not permitted` — logged as PLUGIN
 * FAULT on every apply, leaving the ready stamp stale.
 *
 * This probe uses two real volumes (the system temp dir on the system drive and
 * a temp dir beside this repository) to prove:
 *   - same volume still yields a hardlink (no copy degradation),
 *   - a cross-volume link is refused with the typed EXDEV marker,
 *   - `linkOrCopy` falls back to a byte-identical copy that stamps the source
 *     mtime, so a second materialisation reuses it as `present`,
 *   - other link failures stay fail-closed.
 *
 * Skips when the two probes cannot be placed on different volumes.
 */
import assert from 'node:assert/strict'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const { repoRoot } = await import(new URL('../../../scripts/_paths.mjs', import.meta.url).href)
const modulePath = join(repoRoot, 'packages/host/src/adapters/runtime/borrow/fs.ts')
const { CrossDeviceLinkError, hardlinkOnly, linkOrCopy, materializeFile } = await import(pathToFileURL(modulePath).href)

const systemTemp = mkdtempSync(join(tmpdir(), 'dsh-xdev-src-'))
const repoTemp = mkdtempSync(join(repoRoot, '.tmp-xdev-'))
const volume = path => realpathSync(path).slice(0, 2).toUpperCase()

let cleanup = () => {}
try {
	if (volume(systemTemp) === volume(repoTemp)) {
		console.log(`SKIP cross-volume borrow: system temp and repo share volume ${volume(systemTemp)}`)
		process.exit(0)
	}

	// -- same volume: hardlink stays the default -----------------------------
	const sameSrc = join(systemTemp, 'same.txt')
	const sameDst = join(systemTemp, 'same-copy.txt')
	writeFileSync(sameSrc, 'same-volume', 'utf8')
	assert.equal(linkOrCopy(sameSrc, sameDst), 'hardlink', 'same volume must hardlink, not copy')

	// -- cross volume: typed refusal, then explicit copy ----------------------
	const src = join(systemTemp, 'module.node')
	const dst = join(repoTemp, 'module.node')
	writeFileSync(src, Buffer.from([0x4d, 0x5a, 0x90, 0x00, 0x03]))

	assert.throws(
		() => hardlinkOnly(src, dst),
		(error) => error instanceof CrossDeviceLinkError && error.code === 'EXDEV',
		'cross-volume hardlink must surface as a typed EXDEV error',
	)
	assert.equal(existsSync(dst), false, 'a refused hardlink must not leave a partial target')

	assert.equal(linkOrCopy(src, dst), 'copy', 'cross-volume link must fall back to an explicit copy')
	assert.deepEqual(readFileSync(dst), readFileSync(src), 'the copy must be byte-identical')

	// -- second materialisation reuses the stamped copy -----------------------
	const again = materializeFile(src, dst)
	assert.equal(again.action, 'present', 'a stamped copy must be reused, not re-copied on every apply')

	// -- unrelated failures stay fail-closed ----------------------------------
	const missing = join(systemTemp, 'missing.txt')
	assert.throws(
		() => linkOrCopy(missing, join(systemTemp, 'never.txt')),
		/ENOENT|no such file/i,
		'a missing source must still throw instead of degrading',
	)

	console.log(`OK cross-volume borrow: hardlink on ${volume(sameSrc)}:, explicit copy ${volume(src)}:→${volume(dst)}:, reuse as present`)
} finally {
	cleanup()
	for (const dir of [systemTemp, repoTemp]) {
		try { rmSync(dir, { recursive: true, force: true }) } catch { /* temp cleanup */ }
	}
}
