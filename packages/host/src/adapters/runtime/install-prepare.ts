/**
 * γ install-time prepare: full borrow + ready stamp.
 *
 * Hot-path start must never materialize — only apply-time installPrepare.
 *
 * This module is install-only: the controller imports it dynamically so the
 * apply-time module closure stays free of the borrow materialize machinery.
 * Stamp validation lives in ./ready-stamp.ts.
 */
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { APP_DIR_MISSING_HINT, resolveAppDir } from './app-dir.ts'
import { discoverDsh } from './borrow/discover.ts'
import { EXE_NAME, readyStampPath, shimBinDir, stateRoot, userDataDir } from './borrow/paths.ts'
import { ensureHostPeers } from './host-peers.ts'
import { READY_STAMP_VERSION, invalidateReadyStampCache } from './ready-stamp.ts'
import { invalidateDiscoverCache } from './borrow/discover.ts'
import { seedLanguagePacks } from './locale-mirror.ts'
import { trace } from '../../shared/trace.ts'

/**
 * Full install-time materialize + write ready-stamp.
 * @param {{ pluginRoot: string, appDir?: string, env?: NodeJS.ProcessEnv, signal?: AbortSignal }} options
 * @returns {Promise<{ ok: true, stamp: object, borrow: object } | { ok: false, error: string }>}
 */
export async function installPrepare(options: { pluginRoot: string, appDir?: string, env?: NodeJS.ProcessEnv, signal?: AbortSignal }) {
	const env = options.env ?? process.env
	// Cancellation boundary: plugin unload aborts the in-flight install. Checked
	// before any durable write and again after the async import, so a disposed
	// plugin can never leave a ready stamp pointing at a half-prepared borrow.
	const aborted = () => options.signal?.aborted === true
	if (aborted()) {
		return { ok: false, error: 'install aborted: plugin is unloading' }
	}
	const appDir = resolveAppDir({
		configured: options.appDir,
		pluginRoot: options.pluginRoot,
		env,
	})
	if (!appDir) {
		return {
			ok: false,
			error: APP_DIR_MISSING_HINT,
		}
	}

	const cliJs = join(appDir, 'out', 'cli.js')
	if (!existsSync(cliJs)) {
		return {
			ok: false,
			error: `IDE out/cli.js missing at ${cliJs} (compile required; no GUI handoff fallback)`,
		}
	}

	const found = discoverDsh()
	if (!found.root) {
		return {
			ok: false,
			error: `DSH Desktop runtime not found${found.tried?.length ? ` (tried ${found.tried.length} locations)` : ''}`,
		}
	}

	const peers = ensureHostPeers({ pluginRoot: options.pluginRoot, env })
	if (!peers.ok) {
		return { ok: false, error: `host peers: ${peers.error}` }
	}

	let borrow
	try {
		// Install-only: keeps materialize (+ catalog/electron/shims) out of the
		// plugin's apply-time module closure.
		const { materializeBorrow } = await import('./borrow/materialize.ts')
		if (aborted()) {
			return { ok: false, error: 'install aborted: plugin is unloading' }
		}
		borrow = materializeBorrow({
			root: found.root,
			version: found.version,
			appDir,
			env,
		})
		if (aborted()) {
			return { ok: false, error: 'install aborted: plugin is unloading' }
		}
	} catch (error) {
		return { ok: false, error: `borrow materialize failed: ${error?.message ?? error}` }
	}

	// AO-16: seed languagepacks.json from staged language packs after borrow
	// succeeds. Failure is traced only — never fails installPrepare.
	try {
		const seeded = seedLanguagePacks({ appDir, userDataDir: userDataDir(env) })
		trace(`locale mirror seed ok=${seeded.ok} seeded=${seeded.seeded.join(',') || '(none)'} compat=${seeded.compat.join(',') || '(none)'} rejected=${seeded.rejected.length} error=${seeded.error ?? '(none)'}`)
	} catch (error) {
		trace(`locale mirror seed failed: ${error}`)
	}

	const shimIdeCmd = join(shimBinDir(env), 'dsh-ide.cmd')
	if (!existsSync(shimIdeCmd)) {
		return { ok: false, error: `dsh-ide.cmd shim missing after materialize at ${shimIdeCmd}` }
	}
	if (!existsSync(join(borrow.runtimeDir, EXE_NAME))) {
		return { ok: false, error: `borrowed Electron exe missing under ${borrow.runtimeDir}` }
	}

	const stamp = {
		version: READY_STAMP_VERSION,
		at: new Date().toISOString(),
		appDir: resolve(appDir),
		dshRoot: resolve(found.root),
		electronVersion: found.version,
		runtimeDir: borrow.runtimeDir,
		cliJs: resolve(cliJs),
		shimIdeCmd: resolve(shimIdeCmd),
		stateRoot: stateRoot(env),
		hostPeers: peers.linked,
	}

	const stampFile = readyStampPath(env)
	if (options.signal?.aborted === true) {
		return { ok: false, error: 'install aborted before ready stamp' }
	}
	mkdirSync(dirname(stampFile), { recursive: true })
	writeFileSync(stampFile, `${JSON.stringify(stamp, null, 2)}\n`, 'utf8')
	invalidateReadyStampCache(env)
	invalidateDiscoverCache()

	return { ok: true, stamp, borrow }
}
