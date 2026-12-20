#!/usr/bin/env node
/**
 * Guard: every registered client fork is actually compiled into the `lib/` that
 * ships (R-14, ledger D-04).
 *
 * The shipped surface is `dsh/client/<pkg>/lib`, not `src`. A src edit that is
 * never rebuilt is invisible at runtime, and two write paths used to coexist:
 * `scripts/build-dsh-client.mjs` (rebuild) and the `scripts/_patch-*-libs.mjs`
 * hand patchers (string surgery on emitted JS). Measured 2026-12-13, the result
 * was three packages running code older than their sources — `ui-primitives`
 * shipped an `ideBridge` without `runIdeCommandAwaitAck`, i.e. the IDE-DEF-33
 * receipt fix had never reached a bundle — while the client compiler was
 * simultaneously broken by a type error in `ui-workspace/navigation.ts`, so no
 * rebuild could have succeeded.
 *
 * `scripts/build-dsh-client.mjs` now writes `dsh/client/lib-stamp.json` with the
 * digest of the `src` tree each `lib/` was built from. This probe recomputes it:
 *
 *   - a forked package with no stamp never went through the build pipeline;
 *   - a forked package whose stamp differs has been edited since its last build.
 *
 * Usage: node packages/host/scripts/probe-client-lib-freshness.test.mjs
 */
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join, relative, sep } from 'node:path'

const { repoRoot } = await import(new URL('../../../scripts/_paths.mjs', import.meta.url).href)

const overlaysPath = join(repoRoot, 'dsh', 'ide-overlays', 'client-overlays.json')
const stampPath = join(repoRoot, 'dsh', 'client', 'lib-stamp.json')
const clientRoot = join(repoRoot, 'dsh', 'client')

assert.ok(existsSync(overlaysPath), 'dsh/ide-overlays/client-overlays.json must exist (run scripts/gen-client-overlays.mjs)')
const overlays = JSON.parse(readFileSync(overlaysPath, 'utf8'))
assert.equal(overlays.surface, 'src', 'the overlay registry must describe the src surface')

assert.ok(
	existsSync(stampPath),
	'dsh/client/lib-stamp.json is missing — no lib/ has been produced by scripts/build-dsh-client.mjs yet',
)
const stamp = JSON.parse(readFileSync(stampPath, 'utf8'))

/** Digest one package's src tree: paths plus bytes, in sorted order. */
function srcTreeHash(dir) {
	const files = []
	const walk = (current, base) => {
		for (const entry of readdirSync(current, { withFileTypes: true })) {
			const path = join(current, entry.name)
			if (entry.isDirectory()) walk(path, base)
			else if (entry.isFile()) files.push(relative(base, path).split(sep).join('/'))
		}
	}
	walk(dir, dir)
	const hash = createHash('sha256')
	for (const rel of files.sort()) hash.update(rel).update('\0').update(readFileSync(join(dir, rel))).update('\0')
	return hash.digest('hex')
}

const problems = []
let checked = 0
for (const [pkg, entry] of Object.entries(overlays.packages)) {
	const overlaySrc = join(repoRoot, 'dsh', 'ide-overlays', 'client', pkg)
	if (!existsSync(overlaySrc)) {
		problems.push(`${pkg}: no dsh/ide-overlays/client/${pkg}/ — the overlay layer is incomplete (R-14)`)
		continue
	}
	const libDir = join(clientRoot, pkg, 'lib')
	// Connection ships the dual Node/browser halves (`client.node.js` /
	// `client.browser.js`); static packages ship `index.js`.
	const libEntry = ['client.js', 'client.browser.js', 'index.js'].find((name) => existsSync(join(libDir, name)))
	if (libEntry === undefined) {
		problems.push(`${pkg}: no lib entry (client.js / client.browser.js / index.js) — the package would load from the Host`)
		continue
	}
	// The registry is derived from the live src; a stale row means a fork was
	// edited (or added) without re-running scripts/gen-client-overlays.mjs.
	for (const [rel, row] of Object.entries(entry.files)) {
		const liveFile = join(clientRoot, pkg, rel)
		const overlayFile = join(overlaySrc, rel)
		if (row.class === 'delete') {
			if (existsSync(liveFile)) {
				problems.push(`${pkg}/${rel}: registered as delete but still present in live source`)
				break
			}
			if (existsSync(overlayFile)) {
				problems.push(`${pkg}/${rel}: overlay copy present for deleted file`)
				break
			}
			continue
		}
		if (!existsSync(liveFile)) {
			problems.push(`${pkg}/${rel}: missing live source file`)
			break
		}
		const sha = createHash('sha256').update(readFileSync(liveFile)).digest('hex')
		if (sha !== row.overlaySha256) {
			problems.push(`${pkg}/${rel}: registry overlaySha256 is stale — re-run node scripts/gen-client-overlays.mjs`)
			break
		}
		if (!existsSync(overlayFile)) {
			problems.push(`${pkg}/${rel}: missing from the overlay layer — copy it under dsh/ide-overlays/client/${pkg}/`)
			break
		}
		if (createHash('sha256').update(readFileSync(overlayFile)).digest('hex') !== row.overlaySha256) {
			problems.push(`${pkg}/${rel}: overlay copy differs from the live fork — re-materialize it`)
			break
		}
	}
	const built = stamp.packages?.[pkg]
	if (built === undefined) {
		problems.push(`${pkg}: lib/ predates the stamp protocol or was hand patched — rebuild it (node scripts/build-dsh-client.mjs --only ${pkg})`)
		continue
	}
	const live = srcTreeHash(join(clientRoot, pkg, 'src'))
	if (live !== built.srcHash) {
		problems.push(`${pkg}: src changed after the last lib build (stamped ${built.at}) — rebuild it (node scripts/build-dsh-client.mjs --only ${pkg})`)
		continue
	}
	checked++
}

assert.deepEqual(
	problems,
	[],
	`client lib/ is stale for ${problems.length} forked package(s):\n  ${problems.join('\n  ')}`,
)

console.log(`OK client lib freshness: ${checked} forked package(s) built from their current src`)
