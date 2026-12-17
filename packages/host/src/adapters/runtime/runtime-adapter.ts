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

export function createRuntimeAdapter(options: { pluginRoot: string; configuredAppDir?: string }): RuntimePort {
	const pluginRoot = options.pluginRoot
	const configuredAppDir = options.configuredAppDir

	const install: InstallPort = {
		async installPrepare(input) {
			const outcome = await installPrepare({
				pluginRoot: input.pluginRoot ?? pluginRoot,
				appDir: input.appDir ?? configuredAppDir,
				signal: input.signal,
			})
			return outcome as any
		},
		assertReadyStamp() {
			return assertReadyStamp() as any
		},
		ensureHostPeers(input) {
			return ensureHostPeers({ pluginRoot: input.pluginRoot }) as any
		},
	}

	const launchPort: LaunchPort = {
		resolveLiveIdePid(dataDir, trackedPid) {
			return resolveLiveIdePid(dataDir, trackedPid)
		},
		async launch(input) {
			return await launch({
				stamp: input.stamp,
				extraArgs: input.extraArgs,
				existingIdePid: input.existingIdePid,
				kind: input.kind,
				editorCredential: input.editorCredential,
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
			return readStartupState() as any
		},
		writeStartupState(patch) {
			return writeStartupState(patch) as any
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
			return (await snapshotResourceLedger(entries)) as any
		},
	}

	return {
		process: createProcessControl(),
		install,
		launch: launchPort,
		appDir,
		state,
		sampler,
	}
}
