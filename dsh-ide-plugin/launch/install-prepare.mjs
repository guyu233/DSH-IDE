/**
 * γ install-time prepare: full borrow + ready stamp.
 *
 * Hot-path start must never materialize — only installPrepare / repairPrepare.
 */
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { isAppDir, resolveAppDir } from './app-dir.mjs'
import {
	EXE_NAME,
	discoverDsh,
	materializeBorrow,
	readyStampPath,
	shimBinDir,
	stateRoot,
} from './borrow/index.mjs'
import { ensureHostPeers } from './host-peers.mjs'

export const READY_STAMP_VERSION = 1
export const INSTALL_INCOMPLETE =
	'dsh-ide install incomplete; reload plugin to repair (or compile out/ + ensure Desktop)'

/**
 * @param {NodeJS.ProcessEnv} [env]
 */
export function readReadyStamp(env = process.env) {
	try {
		const raw = JSON.parse(readFileSync(readyStampPath(env), 'utf8'))
		if (!raw || typeof raw !== 'object') return null
		return raw
	} catch {
		return null
	}
}

/**
 * @param {NodeJS.ProcessEnv} [env]
 */
export function clearReadyStamp(env = process.env) {
	try {
		rmSync(readyStampPath(env), { force: true })
	} catch {
		// ignore
	}
}

/**
 * Validate stamp against live Desktop + disk. Does not materialize.
 * @param {{ stamp?: object | null, env?: NodeJS.ProcessEnv }} [options]
 * @returns {{ ok: true, stamp: object } | { ok: false, error: string }}
 */
export function assertReadyStamp(options = {}) {
	const env = options.env ?? process.env
	const stamp = options.stamp !== undefined ? options.stamp : readReadyStamp(env)
	if (!stamp || stamp.version !== READY_STAMP_VERSION) {
		return { ok: false, error: INSTALL_INCOMPLETE }
	}
	if (typeof stamp.appDir !== 'string' || !isAppDir(stamp.appDir)) {
		return { ok: false, error: `${INSTALL_INCOMPLETE}: appDir invalid` }
	}
	if (typeof stamp.cliJs !== 'string' || !existsSync(stamp.cliJs)) {
		return { ok: false, error: `${INSTALL_INCOMPLETE}: out/cli.js missing` }
	}
	if (typeof stamp.runtimeDir !== 'string' || !existsSync(join(stamp.runtimeDir, EXE_NAME))) {
		return { ok: false, error: `${INSTALL_INCOMPLETE}: borrowed Electron missing` }
	}
	if (typeof stamp.shimIdeCmd !== 'string' || !existsSync(stamp.shimIdeCmd)) {
		return { ok: false, error: `${INSTALL_INCOMPLETE}: dsh-ide.cmd shim missing` }
	}

	const found = discoverDsh()
	if (!found.root) {
		return { ok: false, error: `${INSTALL_INCOMPLETE}: DSH Desktop not found` }
	}
	if (resolve(found.root) !== resolve(stamp.dshRoot) || found.version !== stamp.electronVersion) {
		return { ok: false, error: `${INSTALL_INCOMPLETE}: Desktop version/root changed — repair required` }
	}

	return { ok: true, stamp }
}

/**
 * Full install-time materialize + write ready-stamp.
 * @param {{ pluginRoot: string, appDir?: string, env?: NodeJS.ProcessEnv }} options
 * @returns {{ ok: true, stamp: object, borrow: object } | { ok: false, error: string }}
 */
export function installPrepare(options) {
	const env = options.env ?? process.env
	const appDir = resolveAppDir({
		configured: options.appDir,
		pluginRoot: options.pluginRoot,
		env,
	})
	if (!appDir) {
		return {
			ok: false,
			error: 'IDE application not found (compile out/ with package.json+out/main.js, or set DSH_IDE_APP_DIR)',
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
		borrow = materializeBorrow({
			root: found.root,
			version: found.version,
			appDir,
			env,
		})
	} catch (error) {
		return { ok: false, error: `borrow materialize failed: ${error?.message ?? error}` }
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
	mkdirSync(dirname(stampFile), { recursive: true })
	writeFileSync(stampFile, `${JSON.stringify(stamp, null, 2)}\n`, 'utf8')

	return { ok: true, stamp, borrow }
}

/**
 * Explicit repair: clear stamp then full prepare. Not for hot-path start.
 * @param {{ pluginRoot: string, appDir?: string, env?: NodeJS.ProcessEnv }} options
 */
export function repairPrepare(options) {
	clearReadyStamp(options.env)
	return installPrepare(options)
}
