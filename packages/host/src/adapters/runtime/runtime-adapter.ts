/**
 * W4.1 Runtime adapter — the one factory that builds the RuntimePort used by
 * createKernel(). Every concrete runtime leaf lives in this directory;
 * the kernel only sees kernel/ports.ts interfaces.
 */
import type {
	AppDirPort,
	InstallPort,
	LaunchPort,
	ProcessSamplerPort,
	RuntimePort,
	StateStorePort,
} from '../../kernel/ports.ts'
import { resolveAppDir } from './app-dir.ts'
import { installPrepare } from './install-prepare.ts'
import { ensureHostPeers } from './host-peers.ts'
import { assertReadyStamp } from './ready-stamp.ts'
import { launch, resolveLiveIdePid } from './launch.ts'
import { createProcessControl } from './process-control.ts'
import { readBorrowManifest } from './borrow/manifest.ts'
import { borrowManifestPath, userDataDir } from './borrow/paths.ts'
import { readStartupState, writeStartupState } from './startup-store.ts'
import { snapshotResourceLedger } from './process-sampler.ts'
import { nativeGate } from '../native/native-gate.ts'
import { trace } from '../../shared/trace.ts'

export function createRuntimeAdapter(options: { pluginRoot: string; configuredAppDir?: string; locale?: { read(): string | undefined }; lsh?: { idleMs?: number; maxServers?: number; startupTimeoutMs?: number; watchdogMs?: number; diagnosticQuietMs?: number; diagnosticMaxMs?: number; languages?: string }; background?: { idleMs?: number; autoOpenWindow?: boolean } }): RuntimePort {
	const pluginRoot = options.pluginRoot
	const configuredAppDir = options.configuredAppDir
	const localeProvider = options.locale
	const lshSettings = options.lsh
	const backgroundSettings = options.background

	const install: InstallPort = {
		async installPrepare(input) {
			const outcome = await installPrepare({
				pluginRoot: input.pluginRoot ?? pluginRoot,
				appDir: input.appDir ?? configuredAppDir,
				signal: input.signal,
			})
			return outcome
		},
		assertReadyStamp() {
			return assertReadyStamp()
		},
		ensureHostPeers(input) {
			return ensureHostPeers({ pluginRoot: input.pluginRoot })
		},
	}

	const launchPort: LaunchPort = {
		resolveLiveIdePid(dataDir, trackedPid) {
			return resolveLiveIdePid(dataDir, trackedPid)
		},
		async launch(input) {
			const locale = input.locale ?? localeProvider?.read()
			trace(`launch locale resolve=${JSON.stringify(locale)} fromInput=${input.locale !== undefined}`)
			return await launch({
				stamp: input.stamp,
				extraArgs: input.extraArgs,
				existingIdePid: input.existingIdePid,
				kind: input.kind,
				editorCredential: input.editorCredential,
				locale,
				lsh: lshSettings,
				background: backgroundSettings,
				trackIde: input.trackIde,
			})
		},
	}

	const appDir: AppDirPort = {
		resolve(input) {
			return resolveAppDir({ configured: input.configured ?? configuredAppDir, pluginRoot: input.pluginRoot || pluginRoot })
		},
	}

	const state: StateStorePort = {
		readStartupState() {
			return readStartupState()
		},
		writeStartupState(patch) {
			return writeStartupState(patch)
		},
		readBorrowManifest() {
			return readBorrowManifest()
		},
		userDataDir() {
			return userDataDir()
		},
		borrowManifestPath() {
			return borrowManifestPath()
		},
	}

	const sampler: ProcessSamplerPort = {
		async snapshot(entries) {
			return (await snapshotResourceLedger(entries))
		},
	}

	const native = { gate: () => nativeGate(pluginRoot) }

	return {
		process: createProcessControl(),
		install,
		launch: launchPort,
		appDir,
		state,
		sampler,
		native,
	}
}
