/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { createDecorator } from '../../instantiation/common/instantiation.js';

/**
 * The whole DSH-IDE ↔ DSH contract lives in this file.
 *
 * Scheme D: one EditorPeer session, ticketless product discovery, editor
 * credential held only in the IDE main process. If something here changes, it
 * changes for both sides at once.
 */

/** Main-process channel that the workbench calls for DSH traffic. */
export const DSH_CHANNEL_NAME = 'dsh';

/** Channel that hands the renderer a replayable boot table. */
export const DSH_BOOT_CHANNEL = 'dsh-ide:boot';

/**
 * Channel the renderer uses to ask the main process to bring the IDE window
 * up. Renderers do not hold the endpoint, so they cannot call the peer
 * session directly; this is the one exception, and it only launches.
 */
export const DSH_LAUNCH_CHANNEL = 'dsh-ide:launch';

/**
 * Main → renderer: endpoint file appeared / changed / vanished.
 * Payload: `{ reachable: boolean }` (no credential).
 */
export const DSH_ENDPOINT_CHANNEL = 'dsh-ide:endpoint';

/**
 * AO-17 P0: main → target renderer capability job (plan 33 §5.3 centralized dispatcher).
 * Payload: `{ id, capability, args, correlationId }`.
 */
export const DSH_CAPABILITY_DISPATCH_CHANNEL = 'dsh-ide:capability-dispatch';

/** AO-17 P0: renderer → main capability result for one dispatched job. */
export const DSH_CAPABILITY_RESULT_CHANNEL = 'dsh-ide:capability-result';

/** AO-17 P0: renderer → main announcement that a window can accept dispatched jobs. */
export const DSH_CAPABILITY_WORKER_READY_CHANNEL = 'dsh-ide:capability-worker-ready';

/** AO-17 P1: renderer → main editor-buffer snapshot handed over before the last window closes (plan 33 ide.buffers). */
export const DSH_BUFFERS_SNAPSHOT_CHANNEL = 'dsh-ide:buffers-snapshot';

/** EditorPeer control URL prefix (on-wire paths under `/dsh-ide`). */
export const DSH_SESSION_ROOT = '/dsh-ide';

/**
 * EditorPeer control methods (C1 EditorPeer Contract). This table is the ONE
 * source: `node scripts/gen-peer-paths.mjs` generates the Host-side
 * `packages/host/src/adapters/dsh-channel/paths.ts` (`SESSION_PATHS`) from it
 * (drift gate: `gen-peer-paths.mjs --check`). Data plane (`/api`, `/assets`,
 * mux) is Host-native — Origin forwards directly.
 */
export const DSH_SESSION = {
	hello: `${DSH_SESSION_ROOT}/hello`,
	render: `${DSH_SESSION_ROOT}/render`,
	routes: `${DSH_SESSION_ROOT}/routes`,
	apps: `${DSH_SESSION_ROOT}/apps`,
	launch: `${DSH_SESSION_ROOT}/launch`,
	/** Startup-window policy (which surface opens when DSH starts). */
	startup: `${DSH_SESSION_ROOT}/startup`,
	/** Tab / Inline Edit model slots (editor AI; not session model). */
	editorAi: `${DSH_SESSION_ROOT}/editor-ai`,
	inbox: `${DSH_SESSION_ROOT}/ide/inbox`,
	result: `${DSH_SESSION_ROOT}/ide/result`,
	/** IDE→Host fire-and-forget (e.g. editor context dirty). */
	notify: `${DSH_SESSION_ROOT}/ide/notify`,
	/** W2 process ownership: IDE main reports its child processes to the host fiber registry. */
	process: `${DSH_SESSION_ROOT}/ide/process`,
	/** W3 bridge bus: clientRequestSchema envelope in, serverResponseSchema envelope out. */
	bus: `${DSH_SESSION_ROOT}/ide/bus`,
	/** IDE document preview -> DSH Host officeKit conversion (render/generation); additive bridge, TF-10. */
	office: `${DSH_SESSION_ROOT}/ide/office`,
	/** AO-17 P0 window registry: IDE main reports per-window lifecycle (POST). */
	windowEvent: `${DSH_SESSION_ROOT}/ide/window`,
	/** AO-17 P0 window registry diagnostics (GET). */
	windowList: `${DSH_SESSION_ROOT}/ide/windows`,
} as const;

/** IDE→Host: editor buffers changed state (auto-context refresh). */
export const DSH_IDE_NOTIFY_CONTEXT_DIRTY = 'ide.context.dirty';

/**
 * IDE→Host: the IDE closed its last window, so the editor surface is gone.
 * The Host records it for the `startupWindow: last` policy — on macOS the IDE
 * process survives its last window, so process exit cannot carry this fact.
 */
export const DSH_IDE_NOTIFY_SURFACE_CLOSED = 'ide.surface.closed';

/** AO-17 P1 crash recovery: an intentional IDE exit (explicit quit). The Host must not treat the following process exit as a crash. */
export const DSH_IDE_NOTIFY_EXPECTED_EXIT = 'ide.expected.exit';

/** One IDE→Host notify posted to `POST /dsh-ide/ide/notify`. */
export interface IDshIdeNotifyEvent {
	readonly kind: typeof DSH_IDE_NOTIFY_CONTEXT_DIRTY | typeof DSH_IDE_NOTIFY_SURFACE_CLOSED | string;
	/** AO-17 P0: which window sent the notify (renderer vscodeWindowId = BrowserWindow id). */
	readonly windowId?: number;
	/** AO-17 P0: workspace root of the sender, for cross-window context routing. */
	readonly workspace?: string;
}

/**
 * Host→IDE capability names (inbox).
 * These are capabilities, **not** model tools: the `tools.register` surface is
 * empty until capability catalog §2 is implemented (probe-ide-tools-contract).
 * diagnostics / openFile / showDiff / buffers are IDE-side handlers; context
 * and format are Host-internal hooks.
 * Explicit attach (@Diff / @Terminal) is F1 compose — not inbox.
 */
export type DshIdeCapabilityName =
	| 'ide.diagnostics'
	| 'ide.openFile'
	| 'ide.showDiff'
	| 'ide.buffers'
	| 'ide.context'
	| 'ide.format'
	// §2 model tools (M4). All read-only projections; none can execute.
	| 'ide.testFailures'
	| 'ide.searchView'
	| 'ide.scmStatus'
	| 'ide.terminalTail'
	// W3 bridge bus job carrier (payload = {rpcId, method, payload}).
	| 'ide.bus';

/** One job the IDE takes from `GET /dsh-ide/ide/inbox`. */
export interface IDshIdeCapabilityJob {
	readonly id: string;
	readonly capability: DshIdeCapabilityName | string;
	readonly args: unknown;
	/** AO-17 P0: routing target + capability class (plan 33 §5.3). */
	readonly target?: { readonly windowId?: string; readonly workspace?: string };
	readonly required?: 'ui' | 'headless' | 'any';
}

/** IDE answer posted to `POST /dsh-ide/ide/result`. */
export interface IDshIdeCapabilityResult {
	readonly id: string;
	readonly ok: boolean;
	readonly value?: unknown;
	readonly error?: string;
	/** AO-17 P2 batch 33 (plan 33 §8.4): stable error code + retryable classification on failures. */
	readonly code?: string;
	readonly retryable?: boolean;
}

/** Authorization scheme for EditorPeer session credentials. */
export const DSH_EDITOR_AUTH_SCHEME = 'DshEditor';

/** `Authorization` value EditorPeer expects for IDE traffic. */
export function dshEditorAuthorization(credential: string): string {
	return `${DSH_EDITOR_AUTH_SCHEME} ${credential}`;
}

/** One exact or prefix route registered on the Host web server. */
export interface IDshWebRoute {
	readonly path: string;
	readonly kind: 'exact' | 'prefix';
	readonly resource: boolean;
}

/** Host route tables, published by the EditorPeer session and consumed by the native shell. */
export interface IDshRouteTable {
	readonly exact: readonly IDshWebRoute[];
	readonly prefixes: readonly IDshWebRoute[];
	readonly upgrades: readonly { readonly path: string }[];
	readonly fallback: boolean;
}

/**
 * RPC method names the Host answers on `/api` that the IDE chrome calls.
 * Session CRUD stays with the official DSH client — not listed here.
 */
export const DSH_RPC = {
	/** DeepSeek account projection (Host `/api/account/*`). */
	accountGetState: 'account/getState',
	accountGetProfile: 'account/getProfile',
	accountStartSignIn: 'account/startSignIn',
	accountCancelSignIn: 'account/cancelSignIn',
} as const;

/**
 * Official AccountClientMetadata — caller identity for Host Platform headers.
 * Credentials stay on Host; IDE only sends version / locale / timezone.
 */
export interface IDshAccountClientMetadata {
	readonly version: string;
	readonly locale: string;
	readonly timezoneOffsetSeconds: number;
}

const DSH_IDE_FALLBACK_CLIENT_VERSION = 'dsh-ide';

/** Build AccountClientMetadata for account RPCs. */
export function dshAccountClientMetadata(locale?: string, version?: string): IDshAccountClientMetadata {
	return {
		version: typeof version === 'string' && version !== '' ? version : DSH_IDE_FALLBACK_CLIENT_VERSION,
		locale: typeof locale === 'string' && locale !== '' ? locale : 'zh-CN',
		// Platform wants seconds east of UTC; Date.getTimezoneOffset is minutes west of UTC.
		timezoneOffsetSeconds: -new Date().getTimezoneOffset() * 60,
	};
}

/**
 * Product discovery at `$DSH_HOME/dsh-ide-endpoint.json` (default `~/.dsh/…`).
 * Version 2: **no ticket**. Credential lives in a sibling credential file.
 */
export interface IDshEndpoint {
	readonly version: number;
	readonly host: string;
	readonly port: number;
	readonly peerId?: string;
	readonly authScheme?: string;
	readonly renderPath: string;
	readonly apiBase: string;
	readonly assetBase: string;
	readonly wsPath: string;
	/** DeepSeek Harness (plugin host) process id. */
	readonly pid: number;
	/** IDE Electron root process id, when a window has been launched. */
	readonly idePid?: number | null;
	/** Absolute path to `%LOCALAPPDATA%/dsh-ide/borrow-manifest.json` when published. */
	readonly borrowManifest?: string;
	readonly updatedAt: string;
}

/** Main-process-only EditorPeer credential (`dsh-ide-editor-credential.json`). */
export interface IDshEditorCredential {
	readonly version: number;
	readonly authScheme: string;
	readonly credential: string;
	readonly peerId?: string | null;
	readonly updatedAt: string;
}

/** Answer of `GET /dsh-ide/hello`. */
export interface IDshHello {
	readonly ok: boolean;
	readonly version: number;
	/** Resolved IDE app root when known; null when install incomplete. */
	readonly appDir: string | null;
	/**
	 * Wire alias of {@link IDshHello.startup}`launchIde`.
	 * Not the legacy plugin-row `autoLaunch` config flag.
	 */
	readonly autoLaunch: boolean;
	/** Startup-window policy the Host will honour on peer-ready. */
	readonly startup?: {
		readonly target: string;
		readonly launchIde: boolean;
		readonly source: string;
	};
	readonly state: IDshLaunchState;
	readonly port: number | null;
	readonly renderPath: string;
	readonly apiBase: string;
	readonly wsPath: string;
}

export interface IDshLaunchState {
	readonly phase: string;
	readonly at?: string | null;
	readonly reason?: string | null;
	readonly pid?: number | null;
	readonly error?: string | null;
	/** Ready-stamp gate (γ): true only when installPrepare succeeded. */
	readonly installOk?: boolean;
}

/** Endpoint facts (never includes credential); safe to hand to a renderer or a log. */
export interface IDshEndpointInfo {
	readonly version: number;
	readonly host: string;
	readonly port: number;
	readonly peerId?: string;
	readonly renderPath: string;
	readonly apiBase: string;
	readonly assetBase: string;
	readonly wsPath: string;
	readonly pid: number;
	readonly idePid?: number | null;
	readonly updatedAt: string;
}

/** Reachability summary, used by diagnostics. */
export interface IDshStatus {
	readonly endpoint: IDshEndpointInfo | undefined;
	readonly reachable: boolean;
	readonly detail?: string;
}

/** Outcome of a launch request. The plugin reports the state fields flat. */
export interface IDshLaunchResult {
	readonly ok: boolean;
	readonly phase?: string;
	readonly at?: string | null;
	readonly reason?: string | null;
	readonly pid?: number | null;
	readonly runtime?: string | null;
	readonly userDataDir?: string | null;
	readonly error?: string;
	readonly state?: IDshLaunchState;
}

/**
 * One row of the Host's index-injection table.
 *
 * The official DSH shell consumes this format before it creates the Cordis
 * loader. The IDE passes the rows through unchanged; it does not interpret
 * DSH plugin globals beyond setting them on the workbench document.
 */
export type DshIndexInjection =
	| { readonly kind: 'global'; readonly name: string; readonly value: unknown }
	| { readonly kind: 'script'; readonly text: string; readonly placement?: 'head' | 'body' }
	| { readonly kind: 'script-src'; readonly src: string }
	| { readonly kind: 'script-preload'; readonly src: string }
	| { readonly kind: 'style'; readonly text: string }
	| { readonly kind: 'html'; readonly html: string; readonly placement?: 'head' | 'body' };

/**
 * Assets and data for the native shell.
 *
 * `manifest` is the filtered `__DSH_BOOT__` object. `bootstrapUrl` is the
 * `@deepseek-ai/dsh-client-modules` bundle that registers the module-system
 * factory with `__ModuleLoader__`. `scriptUrl`/`styleUrl` point at the official
 * web shell emitted by the Host. The renderer loads the shell directly instead
 * of replaying the Host's index.html.
 */
export interface IDshShellBoot {
	readonly manifest: unknown;
	readonly injections: readonly DshIndexInjection[];
	readonly bootstrapUrl: string;
	readonly scriptUrl: string;
	readonly styleUrl?: string;
	/** Host HTTP/WS route snapshot; lets the shell match every plugin path. */
	readonly routes?: IDshRouteTable;
}

export interface IDshBootPayload {
	/** Local origin (random port on 127.0.0.1) the renderer may talk to. */
	readonly baseUrl: string;
	/** Path prefix for RPC on that origin (`/api`). */
	readonly apiBase: string;
	/** WebSocket path on that origin (Host mux, e.g. `/api/remote.mux`). */
	readonly wsPath: string;
	/** Native shell inputs, present when the Host emitted the official shell assets. */
	readonly shell?: IDshShellBoot;
}

/**
 * Chrome-side EditorPeer client (pre-boot / accounts). Page traffic after boot uses Origin only.
 * Session CRUD is not here — the official DSH client owns sessions.
 */
export interface IDshMainService {
	readonly _serviceBrand: undefined;

	/** Read the published endpoint and check that it answers. */
	status(): Promise<IDshStatus>;

	/** One unary call through the peer session (account chrome, diagnostics). */
	request(method: string, args: unknown, timeoutMs?: number): Promise<unknown>;

	/**
	 * Ask the Host to bring up (or focus) its IDE window.
	 * Optional absolute workspace folder; omit for focus-only. Never pass appDir.
	 */
	launch(workspacePath?: string): Promise<IDshLaunchResult>;

	/**
	 * Long-poll the peer inbox for one Host→IDE capability job.
	 * Returns `null` when the wait times out empty (keep polling).
	 * Ticket stays in the main process.
	 */
	pollCapability(timeoutMs?: number): Promise<IDshIdeCapabilityJob | null>;

	/** Post the workbench result for a capability job. */
	reportCapabilityResult(result: IDshIdeCapabilityResult): Promise<void>;

	/** AO-17 P0: a renderer window announced it can accept dispatched capability jobs. */
	noteWorkerReady(workerId: string): void;

	/** AO-17 P0: a renderer posted the result of a dispatched job (workerId checked). */
	acceptCapabilityResult(workerId: string, payload: unknown): { ok: boolean; error?: string };

	/**
	 * Fire-and-forget IDE→Host notify (editor context dirty, …).
	 * Does not wait for Host work; failures are swallowed by the caller.
	 */
	notifyIde(event: IDshIdeNotifyEvent): Promise<void>;
}

export const IDshMainService = createDecorator<IDshMainService>('dshMainService');
