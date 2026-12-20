/**
 * Locate a DeepSeek Harness / DSH Desktop install root on this machine.
 */
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { EXE_NAME } from './paths.ts'
import * as nativeBinding from '../../native/index.ts'

const VERSION_FILE = 'version'

/** Walk up from any path until a directory looks like a DSH install root. */
function findInstallRoot(startPath) {
	let dir = resolve(startPath)
	for (let depth = 0; depth < 6; depth += 1) {
		if (existsSync(join(dir, EXE_NAME)) && existsSync(join(dir, VERSION_FILE))) {
			return dir
		}
		const parent = dirname(dir)
		if (parent === dir) break
		dir = parent
	}
	return null
}

function readElectronVersion(root) {
	return readFileSync(join(root, VERSION_FILE), 'utf8').trim().replace(/^v/, '')
}

export interface RegistryDiscoveryLike { appPaths?: string | null; uninstall?: string | null }

/** Probe seam: tests may replace the native registry lookup with a fixture. */
let registryDiscoveryOverride: (() => RegistryDiscoveryLike | null) | null = null

export function setRegistryDiscoveryForProbe(fn: (() => RegistryDiscoveryLike | null) | null): void {
	registryDiscoveryOverride = fn
	discoveryCache.clear()
}

/** R2/H6: Win32 Registry API direct read via the Rust discover module (no reg.exe child). */
function readRegistryDiscovery(): RegistryDiscoveryLike | null {
	if (registryDiscoveryOverride !== null) return registryDiscoveryOverride()
	try {
		return nativeBinding.loadNative(nativeBinding.nativePluginRoot()).discoverRegistry()
	} catch {
		return null
	}
}

function readAppPaths(): string | null {
	const found = readRegistryDiscovery()
	return found?.appPaths ?? null
}

function readUninstallLocation(): string | null {
	const found = readRegistryDiscovery()
	return found?.uninstall ?? null
}

/**
 * Probe for a DSH installation. Never assumes a fixed path:
 * environment → Programs → process location → registry.
 */
/** H20=A P1 — same fingerprint cache policy as ready-stamp: keyed on the candidate env. */
const discoveryCache = new Map<string, ReturnType<typeof discoverDsh>>()

function discoveryEnvKey(): string {
	return JSON.stringify([
		process.env.DSH_DESKTOP_PRIMARY_RUNTIME_DIR ?? null,
		process.env.DSH_DESKTOP_DSH_DIR ?? null,
		process.env.DSH_DESKTOP_PNPM_ENTRY ?? null,
		process.env.LOCALAPPDATA ?? null,
		process.execPath ?? null,
	])
}

/** Active invalidation: install/start/setState critical actions clear the cache. */
export function invalidateDiscoverCache(): void {
	discoveryCache.clear()
}

export function discoverDsh() {
	const cacheKey = discoveryEnvKey()
	const cached = discoveryCache.get(cacheKey)
	if (cached !== undefined) return cached
	const result = discoverDshUncached()
	if (result.root !== null) discoveryCache.set(cacheKey, result)
	return result
}

function discoverDshUncached() {
	const tried = []
	const candidates = [
		['env:DSH_DESKTOP_PRIMARY_RUNTIME_DIR', process.env.DSH_DESKTOP_PRIMARY_RUNTIME_DIR],
		['env:DSH_DESKTOP_DSH_DIR', process.env.DSH_DESKTOP_DSH_DIR],
		['env:DSH_DESKTOP_PNPM_ENTRY', process.env.DSH_DESKTOP_PNPM_ENTRY],
		['localPrograms', process.env.LOCALAPPDATA ? join(process.env.LOCALAPPDATA, 'Programs', 'DeepSeek Harness') : null],
		['process.execPath', process.execPath],
	]

	for (const [source, value] of candidates) {
		if (!value) continue
		tried.push({ source, value })
		const root = findInstallRoot(value)
		if (root) return { root, version: readElectronVersion(root), source, tried }
	}

	const registry = readAppPaths() ?? readUninstallLocation()
	if (registry) {
		tried.push({ source: 'registry', value: registry })
		const root = findInstallRoot(registry)
		if (root) return { root, version: readElectronVersion(root), source: 'registry', tried }
	}

	return { root: null, version: null, source: null, tried }
}
