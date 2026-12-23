/**
 * W4.1 kernel port contracts — TYPE-ONLY (no runtime imports, no values).
 *
 * Five kernel modules (M1 lifecycle, M2 process ownership, M3 config/state,
 * M4 capability policy, M5 bridge registry) talk to the outside world only
 * through these interfaces. Adapters implement them; the composition root
 * (src/index.ts) constructs them once and injects them via createKernel().
 *
 * H5=C / H12=B: every port is strongly typed (no loose types); LifecycleKernel
 * is split into LifecycleQueries / LifecycleCommands / LifecycleLedger and the
 * composite is used only at the assembly root / attach.
 */
import type { ProcessLedgerDiff } from './process/ledger.ts'
import type { ShutdownSnapshot } from './lifecycle/shutdown-sequence.ts'

export type TraceSink = (line: string) => void

export interface Clock {
	now(): number
}

import type { ProcessHandle, ProcessRegistry, ProcessRegistryInput, ProcessRegistryRecord, ProcessRegistrySnapshot } from './process/registry.ts'
export type { ProcessHandle, ProcessRegistry, ProcessRegistryInput, ProcessRegistryRecord, ProcessRegistrySnapshot } from './process/registry.ts'

export interface ProcessTreeObservation {
	pid: number
	ppid: number
	name: string
	memory?: number
	commandLine?: string
}

/** Runtime adapter implements: taskkill / SIGKILL / process.once / process.kill(pid,0). */
export interface ProcessControlPort {
	isAlive(pid: number): boolean
	gracefulTerminate(pid: number, reason?: string): boolean
	forceKillTree(pid: number, reason?: string): boolean
	waitForExit(pid: number, signal?: AbortSignal): Promise<boolean>
	createHandle(pid: number): ProcessHandle
	installHostExitHooks(onExit: (signal?: string) => void): () => void
	/** H22 step 1: attach the freshly spawned IDE main to the kill-on-close Job. */
	attachJob?(pid: number): boolean
	/** H22 C observation: live process tree rooted at pid (windows-process-tree). */
	observeTree?(pid: number): Promise<ProcessTreeObservation[]>
}

export interface HostPeerLink {
	name: string
	action: string
	rel?: string
	fromKind?: string
}

export interface ReadyStamp {
	version: number
	at?: string
	appDir: string
	dshRoot: string
	electronVersion: string
	runtimeDir: string
	cliJs: string
	shimIdeCmd: string
	stateRoot?: string
	hostPeers?: HostPeerLink[]
}

export interface InstallOutcome { ok: boolean; stamp?: ReadyStamp; error?: string }
export interface ReadyCheck { ok: boolean; stamp?: ReadyStamp; error?: string }
export interface HostPeersOutcome { ok: boolean; error?: string; linked?: HostPeerLink[] }

/** Runtime adapter implements: install-prepare / ready-stamp / host-peers. */
export interface InstallPort {
	installPrepare(input: { pluginRoot?: string; appDir?: string; signal: AbortSignal }): Promise<InstallOutcome>
	assertReadyStamp(): ReadyCheck
	ensureHostPeers(input: { pluginRoot: string }): HostPeersOutcome
}

export type OpenKind = 'focus' | 'open-folder' | 'cold'

export interface LaunchResult {
	pid: number
	reused?: boolean
	kind?: string
	userDataDir?: string
	borrow?: { runtimeDir?: string; envOverlay?: Record<string, string>; dshRoot?: string; electronVersion?: string }
	earlyExit?: boolean
}

/** Runtime adapter implements: launch / spawn-windows / scrub-env. */
export interface LaunchPort {
	resolveLiveIdePid(userDataDir: string, trackedPid: number | null): number | null
	launch(input: { stamp: ReadyStamp; extraArgs: string[]; existingIdePid: number | null; kind: OpenKind; editorCredential?: string; locale?: string; lsh?: { idleMs?: number; maxServers?: number; startupTimeoutMs?: number }; trackIde?: (pid: number | null) => void }): Promise<LaunchResult>
}

/** Runtime adapter implements: app-dir candidate resolution (six candidates, FS-checked). */
export interface AppDirPort {
	resolve(input: { configured?: string; pluginRoot?: string }): string | null
}

export type StartupTarget = 'ide' | 'desktop' | 'last'
export type Surface = 'ide' | 'desktop'

export interface StartupState {
	target: StartupTarget | null
	lastSurface: Surface | null
	path: string
}

export interface WriteOutcome {
	ok: boolean
	target?: StartupTarget | null
	lastSurface?: Surface | null
	error?: string
	code?: string
}

export interface StartupView {
	target: StartupTarget
	defaultTarget: StartupTarget
	lastSurface: Surface | null
	launchIde: boolean
	source: 'policy' | 'default'
}

/** Borrow manifest shape as written by materializeBorrow (unknown JSON fields allowed). */
export type BorrowManifest = Record<string, unknown>

/** Runtime adapter implements: startup-window.json fs reads/writes + state paths. */
export interface StateStorePort {
	readStartupState(): StartupState
	writeStartupState(patch: { target?: StartupTarget | null; lastSurface?: Surface | null }): WriteOutcome
	readBorrowManifest(): BorrowManifest | null
	userDataDir(): string
	borrowManifestPath(): string
}

export interface ProcessResourceSample {
	pid: number
	rssBytes: number | null
	handles: number | null
	/** H22 step 2: merged C observation fields (windows-process-tree). */
	ppid?: number
	name?: string
	memory?: number
	commandLine?: string
}

export interface ResourceLedgerWatermarks {
	softRssBytes: number | null
	hardRssBytes: number | null
	note: string
}

export interface ResourceLedgerSnapshot {
	diff: ProcessLedgerDiff
	samples: ProcessResourceSample[]
	sampledAt: number
	watermarks: ResourceLedgerWatermarks
	sampleError?: string
}

/** Runtime adapter implements: on-demand RSS/handle sampling (PowerShell // /proc). */
export interface ProcessSamplerPort {
	snapshot(entries: readonly ProcessRegistryRecord[]): Promise<ResourceLedgerSnapshot>
}

export interface NativeGateResult {
	ok: boolean
	code?: 'native-unavailable'
	error?: string
	repair?: string
}

export interface NativePort {
	gate(): NativeGateResult
}

export interface RuntimePort {
	process: ProcessControlPort
	install: InstallPort
	launch: LaunchPort
	appDir: AppDirPort
	state: StateStorePort
	sampler: ProcessSamplerPort
	native?: NativePort
}

/**
 * Host-side delivery surface used by the bridge command registry (M5):
 * DSH channel adapter provides isSurfaceClosed/pollerSnapshot; inbox asks.
 */
export interface CapabilityDeliveryPort {
	isSurfaceClosed(): boolean
	pollerSnapshot(): { pollers: number; live: boolean } | null
	ask(capability: string, args: unknown, opts: { timeoutMs: number }): Promise<unknown>
}

/** H25=A explicit lifecycle phase set (the allowed-transition table lives in controller.ts). */
export type LifecyclePhase =
	| 'idle'
	| 'installing'
	| 'ready'
	| 'launched'
	| 'running'
	| 'stopped'
	| 'install-failed'
	| 'failed'
	| 'closing'
	| 'disposed'

export interface LifecycleState {
	phase: LifecyclePhase
	at: string | null
	reason: string | null
	error: string | null
	runtime: string | null
	userDataDir: string | null
}

export interface LifecycleStateView extends LifecycleState {
	pid: number | null
	appDir: string | null
	installOk: boolean
}

export interface StartOptions {
	path?: string
	forceFocus?: boolean
	openSettings?: boolean
	restoreWindows?: string
	editorCredential?: string
}

export interface LifecycleOutcome extends LifecycleState {
	ok: boolean
	pid?: number | null
	reused?: boolean
	kind?: string
	path?: string | null
	stamp?: ReadyStamp
}

/** H21=A discriminated reportProcess body (fields frozen: register / exit). */
export type ReportProcessBody =
	| { op: 'register'; kind?: string; pid: number; label?: string; parentPid?: number | null }
	| { op: 'exit'; pid: number }

export type ReportProcessResult =
	| { ok: true; op: 'register'; id: string; live: number }
	| { ok: true; op: 'exit'; pid: number; marked: boolean; live: number }
	| { ok: false; error: string }

export interface StartupWriteOutcome {
	ok: boolean
	code?: string
	error?: string
	target?: StartupTarget
	defaultTarget?: StartupTarget
	lastSurface?: Surface | null
	launchIde?: boolean
	source?: 'policy' | 'default'
}

/** H12=B — the read side of the lifecycle kernel (used by attach / session read paths). */
export interface LifecycleQueries {
	getState(): LifecycleStateView
	getShutdown(): ShutdownSnapshot
	getStartup(): StartupView
	getIdePid(): number | null
	getIdeSurfaceClosed(): boolean
	readonly appDir: string | null
	borrowManifestPath(): string
	installHostExitHooks: (onExit: (signal?: string) => void) => () => void
}

/** H12=B — the command side of the lifecycle kernel. */
export interface LifecycleCommands {
	install(reason?: string): Promise<LifecycleOutcome>
	start(reason: string, opts?: StartOptions): Promise<LifecycleOutcome>
	restartForLocale?(reason: string): Promise<LifecycleOutcome>
	teardown(reason: string): ShutdownSnapshot | Promise<ShutdownSnapshot>
	onPeerReady(): void
	noteIdeSurfaceClosed(): WriteOutcome
	/** AO-17 P1 crash recovery: an expected exit (explicit quit / locale restart) must not be treated as a crash. */
	noteExpectedExit?(): void
	setStartup(value: unknown): StartupWriteOutcome
	reportProcess(body: ReportProcessBody): ReportProcessResult
}

/** H12=B — the resource-ledger side of the lifecycle kernel. */
export interface LifecycleLedger {
	getResourceLedger(shutdownDone?: boolean): ProcessLedgerDiff
	snapshotResourceLedger(): Promise<ResourceLedgerSnapshot>
	snapshotProcesses(): ProcessRegistrySnapshot
}

/** Composite type: ONLY used at the assembly root (kernel/create.ts) and attach. */
export type LifecycleKernel = LifecycleQueries & LifecycleCommands & LifecycleLedger
