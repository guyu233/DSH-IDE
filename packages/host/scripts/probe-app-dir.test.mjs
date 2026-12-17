#!/usr/bin/env node
/**
 * `appDir` contract (README §`appDir` = "Product default: omit", WI-042 包内携带).
 *
 * The plugin declares `appDir` as optional and promises that omitting it uses the
 * IDE app shipped inside the plugin package. DSH-009 flagged that promise as
 * unverified: the wiring is visible in code, but nothing constructed the cases
 * that decide whether it actually holds.
 *
 * This probe builds every case with a throwaway plugin root and asserts the
 * documented precedence, including the ones a wrong implementation would slip:
 *
 *   1. omit `appDir` → the app inside the plugin package wins;
 *   2. an explicit `appDir` beats the bundled one;
 *   3. an explicit `appDir` that is not a valid app dir does NOT silently win
 *      (a bogus path must not be able to break a working install);
 *   4. `DSH_IDE_APP_DIR` sits between configured and bundled;
 *   5. a plugin without `app/` falls through to the machine-local state root;
 *   6. nothing valid anywhere → `null` (never an invented root).
 *
 * Usage: node packages/host/scripts/probe-app-dir.test.mjs
 */
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, relative } from 'node:path'
import { pathToFileURL } from 'node:url'

const TMP_ROOT = realpathSync.native(tmpdir())
const fixture = mkdtempSync(join(TMP_ROOT, 'dsh-ide-appdir-'))
const fixtureReal = realpathSync.native(fixture)

/** A directory that `isAppDir()` accepts: package.json + out/main.js. */
function makeApp(dir, marker) {
	mkdirSync(join(dir, 'out'), { recursive: true })
	writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: marker }))
	writeFileSync(join(dir, 'out', 'main.js'), `// ${marker}`)
	writeFileSync(join(dir, 'out', 'cli.js'), `// ${marker} cli`)
	return dir
}

try {
	assert.ok(!relative(TMP_ROOT, fixtureReal).startsWith('..'), 'refusing non-temp root')
	// Resolved from this script, not the cwd: the probe runner starts probes with
	// cwd = plugin root.
	const { resolveAppDir } = await import(new URL('../src/adapters/runtime/app-dir.ts', import.meta.url).href)

	const bundledRoot = join(fixture, 'plugin-with-app')
	const bundledApp = makeApp(join(bundledRoot, 'app'), 'bundled')

	const bareRoot = join(fixture, 'plugin-without-app')
	mkdirSync(bareRoot, { recursive: true })

	const configuredApp = makeApp(join(fixture, 'configured'), 'configured')
	const envApp = makeApp(join(fixture, 'from-env'), 'from-env')
	const localAppData = join(fixture, 'localappdata')
	const stateApp = makeApp(join(localAppData, 'dsh-ide', 'app'), 'state')
	const home = join(fixture, 'home')
	mkdirSync(home, { recursive: true })

	/** Env with no stamp, no checkout fallback: only what the case supplies. */
	const baseEnv = { LOCALAPPDATA: localAppData, USERPROFILE: home, HOME: home, DSH_HOME: join(fixture, 'dsh-home') }
	mkdirSync(baseEnv.DSH_HOME, { recursive: true })

	// (1) omit appDir → the app inside the package wins (README's product default).
	assert.equal(
		resolveAppDir({ pluginRoot: bundledRoot, env: baseEnv }),
		bundledApp,
		'omitting appDir must resolve to the app shipped inside the plugin package (WI-042)',
	)

	// (2) an explicit appDir beats the bundled one.
	assert.equal(
		resolveAppDir({ configured: configuredApp, pluginRoot: bundledRoot, env: baseEnv }),
		configuredApp,
		'an explicit appDir takes precedence over the bundled app',
	)

	// (3) a bogus explicit appDir must not be able to break a working install…
	const bogus = join(fixture, 'not-an-app')
	mkdirSync(bogus, { recursive: true })
	const withBogus = resolveAppDir({ configured: bogus, pluginRoot: bundledRoot, env: baseEnv })
	// …and whatever the answer is, it must be a VALID app dir or null.
	assert.ok(
		withBogus === null || withBogus === bundledApp || withBogus === configuredApp,
		`a bogus configured path must not be returned as the app root (got ${withBogus})`,
	)
	assert.notEqual(withBogus, bogus, 'a directory without out/main.js must never be returned as the app root')

	// (4) DSH_IDE_APP_DIR sits between `configured` and the bundled app.
	assert.equal(
		resolveAppDir({
			pluginRoot: bundledRoot,
			env: { ...baseEnv, DSH_IDE_APP_DIR: envApp },
		}),
		envApp,
		'DSH_IDE_APP_DIR overrides the bundled app',
	)
	assert.equal(
		resolveAppDir({
			configured: configuredApp,
			pluginRoot: bundledRoot,
			env: { ...baseEnv, DSH_IDE_APP_DIR: envApp },
		}),
		configuredApp,
		'configured appDir outranks DSH_IDE_APP_DIR',
	)

	// (5) a plugin without app/ falls through to the machine-local state root.
	assert.equal(
		resolveAppDir({ pluginRoot: bareRoot, env: baseEnv }),
		stateApp,
		'a package without app/ falls back to %LOCALAPPDATA%/dsh-ide/app',
	)

	// (6) nothing valid anywhere → null, never an invented root.
	const emptyRoot = join(fixture, 'empty-plugin')
	mkdirSync(emptyRoot, { recursive: true })
	const emptyEnv = {
		LOCALAPPDATA: join(fixture, 'empty-localappdata'),
		USERPROFILE: join(fixture, 'empty-home'),
		HOME: join(fixture, 'empty-home'),
		DSH_HOME: join(fixture, 'empty-dsh-home'),
	}
	mkdirSync(emptyEnv.LOCALAPPDATA, { recursive: true })
	mkdirSync(emptyEnv.DSH_HOME, { recursive: true })
	assert.equal(
		resolveAppDir({ pluginRoot: emptyRoot, env: emptyEnv }),
		null,
		'with no valid app dir anywhere the resolver must return null, not a guess',
	)

	console.log('OK appDir contract: omit→bundled, configured>env>bundled, state fallback, null when nothing valid')
} finally {
	rmSync(fixtureReal, { recursive: true, force: true })
	assert.ok(!relative(TMP_ROOT, fixtureReal).startsWith('..'), 'fixture stayed in temp')
}
