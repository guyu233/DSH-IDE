/**
 * W4.1 kernel port contracts — TYPE-ONLY (no runtime imports, no values).
 *
 * Five kernel modules (M1 lifecycle, M2 process ownership, M3 config/state,
 * M4 capability policy, M5 bridge registry) talk to the outside world only
 * through these interfaces. Adapters implement them; the composition root
 * (src/index.ts) constructs them once and injects them via createKernel().
 */

export type TraceSink = (line: string) => void

export interface Clock {
	now(): number
}

export interface ProcessHandle {
	terminate(): void | Promise<void>
	waitForExit(signal?: AbortSignal): Promise<boolean>
}

export interface ProcessRegistryRecord {
	id: string
	kind: string
	pid: number
	label: string
	parentPid: number | null
	source: string
	state: 'live' | 'exited'
	registeredAt: number
	exitedAt: number | null
}

export interface ProcessRegistryInput {
	kind: string
	pid: number
	label?: string
	parentPid?: number | null
	source?: string
	handle?: ProcessHandle
}

export interface ProcessRegistrySnapshot {
	total: number
	live: number
	entries: ProcessRegistryRecord[]
}

export interface ProcessRegistry {
	register(input: ProcessRegistryInput): ProcessRegistryRecord
	noteExit(pid: number): boolean
	noteExitById(id: string): boolean
	list(): ProcessRegistryRecord[]
	snapshot(): ProcessRegistrySnapshot
	terminateRow(id: string, deadlineAt: number): Promise<boolean>
	disposeAll(options?: { deadlineAt?: number; onStage?: (name: string, detail?: string) => void }): Promise<{ terminated: number; forced: number }>
	clear(): void
}

/** Runtime adapter implements: taskkill / SIGKILL / process.once / process.kill(pid,0). */
export interface ProcessControlPort {
	isAlive(pid: number): boolean
	gracefulTerminate(pid: number, reason?: string): boolean
	forceKillTree(pid: number, reason?: string): boolean
	waitForExit(pid: number, signal?: AbortSignal): Promise<boolean>
	createHandle(pid: number): ProcessHandle
	installHostExitHooks(onExit: (signal?: string) => void): () => void
}

export interface InstallOutcome { ok: boolean; stamp?: any; error?: string }
export interface ReadyCheck { ok: boolean; stamp?: any; error?: string }
export interface HostPeersOutcome { ok: boolean; error?: string; linked?: any[] }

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
	launch(input: { stamp: any; extraArgs: string[]; existingIdePid: number | null; kind: OpenKind; editorCredential?: string; trackIde?: (pid: number | null) => void }): Promise<LaunchResult>
}

/** Runtime adapter implements: app-dir candidate resolution (six candidates, FS-checked). */
export interface AppDirPort {
	resolve(input: { configured?: string; pluginRoot: string }): string | null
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

/** Runtime adapter implements: startup-window.json fs reads/writes + state paths. */
export interface StateStorePort {
	readStartupState(): StartupState
	writeStartupState(patch: { target?: StartupTarget | null; lastSurface?: Surface | null }): WriteOutcome
	readBorrowManifest(): any | null
	userDataDir(): string
	borrowManifestPath(): string
}

export interface ResourceLedgerSnapshot {
	diff: any
	samples: any[]
	sampledAt: number
	watermarks: any
	sampleError?: string
}

/** Runtime adapter implements: on-demand RSS/handle sampling (PowerShell // /proc). */
export interface ProcessSamplerPort {
	snapshot(entries: readonly ProcessRegistryRecord[]): Promise<ResourceLedgerSnapshot>
}

export interface RuntimePort {
	process: ProcessControlPort
	install: InstallPort
	launch: LaunchPort
	appDir: AppDirPort
	state: StateStorePort
	sampler: ProcessSamplerPort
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

export interface LifecycleState {
	phase: string
	at: string | null
	reason: string | null
	error: string | null
	runtime: string | null
	userDataDir: string | null
}

export interface StartOptions {
	path?: string
	forceFocus?: boolean
	openSettings?: boolean
	restoreWindows?: string
	editorCredential?: string
}

/** M1 生命周期内核对外接口（D-W4-3：即 Peer 允许面）。 */
export interface LifecycleKernel {
	install(reason?: string): Promise<any>
	start(reason: string, opts?: StartOptions): Promise<any>
	teardown(reason: string): any
	onPeerReady(): void
	noteIdeSurfaceClosed(): any
	getState(): any
	getShutdown(): any
	getStartup(): StartupView
	setStartup(value: unknown): any
	getIdePid(): number | null
	getIdeSurfaceClosed(): boolean
	reportProcess(body: unknown): any
	getResourceLedger(shutdownDone?: boolean): any
	snapshotResourceLedger(): Promise<any>
	readonly appDir: string | null
	borrowManifestPath(): string
	installHostExitHooks: (onExit: (signal?: string) => void) => () => void
	lifecycle: any
}
