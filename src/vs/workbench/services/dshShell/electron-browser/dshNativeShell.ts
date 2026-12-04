/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { FileAccess } from '../../../../base/common/network.js';
import { dirname, join } from '../../../../base/common/path.js';
import { URI } from '../../../../base/common/uri.js';
import { isDshRemoteMuxUrl } from '../../../../platform/dsh/common/dshConnectionRecovery.js';
import { DSH_DOOR, type DshIndexInjection, type IDshBootPayload, type IDshRouteTable } from '../../../../platform/dsh/common/dshProtocol.js';
import type { IDshShellAttachment } from './dshTrustedTypes.js';
import { dshTrustedPolicy } from './dshTrustedTypes.js';
import { patchDshBootModuleDrop } from './dshBootModuleDrop.js';
import { createDshShellChrome } from './dshShellChrome.js';
import { rewriteDshFetchTarget, rewriteDshWebSocketTarget } from './dshTransportRewrite.js';
import { DSH_CLIENT_ASSET_SOURCE } from '../common/dshClientAssetSource.js';
import {
	dshInTreeClientEntryCandidates,
	parseDshInTreePluginUrl,
	resolveDshInTreePluginFsPath,
} from '../common/dshClientInTreeAssets.js';

/**
 * Native DSH shell: load client bundles into the workbench document.
 *
 * - Assets: always in-tree dsh/client/<pkg>/lib (see scripts/build-dsh-client.mjs).
 * - Layout: ViewPanes register CanvasHosts; compose-shell portals main/sidebar
 *   into those canvases (same @deepseek-ai/dsh-client-ui-layout id). The Host
 *   batch keeps its exact combo URL; ui-layout's registration is suppressed
 *   during that script and its single-package entry resolves to compose-shell.
 */

interface IModuleRegistration {
	readonly id?: unknown;
	readonly factory?: unknown;
	readonly [key: string]: unknown;
}

interface IModuleCreateOptions {
	readonly staticModules?: readonly unknown[];
	readonly loadBundle?: (url: string) => Promise<void>;
	readonly resolveAsset?: (url: string) => string;
	readonly [key: string]: unknown;
}

interface IModuleLoaderFacade {
	mode: string;
	pendingQueue: unknown[];
	load(registration: unknown): void;
	create(options: IModuleCreateOptions): unknown;
	[key: string]: unknown;
}

interface IDesktopBoot {
	ready(): Promise<{ readonly injections: readonly DshIndexInjection[]; readonly streamBaseUrl: string }>;
	failed(message: string): Promise<void>;
}

interface IDeferred<T> {
	readonly promise: Promise<T>;
	resolve(value: T): void;
	reject(reason: unknown): void;
}

interface ITransportHooks {
	readonly ownsHost: boolean;
	readonly streamBaseUrl: string;
	readonly loadBundle?: (url: string) => Promise<void>;
	readonly resolveAsset?: (url: string) => string;
	readonly fetch?: typeof fetch;
}

const DSH_BOOT_GLOBAL = '__DSH_BOOT__';
const DSH_BOOT_READY_GLOBAL = '__DSH_BOOT_READY__';
const DSH_TRANSPORT_GLOBAL = '__DSH_TRANSPORT__';
const DSH_DESKTOP_BOOT_GLOBAL = 'dshDesktopBoot';
const DSH_MODULES_ID = '@deepseek-ai/dsh-client-modules';

/**
 * Mount the official DSH shell into `container`.
 *
 * @param container - the chat container's host node; its `#root` is the AppWebEntry mount point.
 * @param payload - boot data from `dsh-ide:boot`; `payload.shell` must be present.
 * @param onFailure - optional fatal callback from the shell, used to surface a boot failure.
 * @param onMuxState - optional Host mux lifecycle probe (`/api/remote.mux`) until Cordis ConnectionHandle is discoverable.
 */
export async function mountDshNativeShell(
	container: HTMLElement,
	payload: IDshBootPayload,
	onFailure?: (reason: unknown) => void,
	onMuxState?: (state: 'connected' | 'disconnected' | 'connecting') => void,
): Promise<IDshShellAttachment> {
	if (payload.shell === undefined) {
		throw new Error('dsh native shell: the Host did not publish the official shell assets');
	}

	const doc = container.ownerDocument;
	const chrome = createDshShellChrome(container);
	container.dataset.dshShellStage = 'surface';
	container.dataset.dshClientAssetSource = DSH_CLIENT_ASSET_SOURCE;
	container.dataset.dshComposeRoots = '1';
	const clientRoot = resolveDshClientRoot();
	const composeShellClientJs = join(clientRoot, 'compose-shell', 'lib', 'client.js');
	// Batch URLs are served only as the exact Host-advertised combos; ui-layout
	// is suppressed during the batch script instead (`dshBootModuleDrop`).
	const bootManifest = payload.shell.manifest;
	const entryUrlById = new Map<string, string>();
	if (bootManifest !== null && typeof bootManifest === 'object' && Array.isArray((bootManifest as { entries?: unknown }).entries)) {
		for (const entry of (bootManifest as { entries: unknown[] }).entries) {
			if (entry !== null && typeof entry === 'object') {
				const row = entry as { id?: unknown; url?: unknown };
				if (typeof row.id === 'string' && typeof row.url === 'string') {
					entryUrlById.set(row.id, row.url);
				}
			}
		}
	}
	const inTreeClientRoot = clientRoot;
	const inTreePackages = await loadInTreePackageManifest(inTreeClientRoot);
	const scripts: HTMLScriptElement[] = [];
	const links: HTMLLinkElement[] = [];
	const originalTransport = Object.getOwnPropertyDescriptor(globalThis, DSH_TRANSPORT_GLOBAL);
	const originalDesktop = (globalThis as Record<string, unknown>)[DSH_DESKTOP_BOOT_GLOBAL];
	const originalBoot = (globalThis as Record<string, unknown>)[DSH_BOOT_GLOBAL];
	const originalReady = (globalThis as Record<string, unknown>)[DSH_BOOT_READY_GLOBAL];
	const global = globalThis as Record<string, unknown>;

	let disposed = false;
	let pendingQueue: unknown[] = [];

	const ensureAlive = (): void => {
		if (disposed) {
			throw new Error('dsh native shell: boot replay is disposed');
		}
	};

	const toBrowserFileUrl = (fsPath: string): string => {
		return FileAccess.uriToBrowserUri(URI.file(fsPath)).toString(true);
	};

	/** Compose: serve thin shell that registers as ui-layout. */
	const tryComposeLayoutUrl = (reference: string): string | undefined => {
		// Multi-module combos are Host resources keyed by their exact list; only
		// a single-package ui-layout request may be replaced by compose-shell.
		if (isMultiModuleCombo(reference)) {
			return undefined;
		}
		if (!isUiLayoutReference(reference)) {
			return undefined;
		}
		return toBrowserFileUrl(composeShellClientJs);
	};

	const hasInTreePackage = (dirName: string): boolean => {
		return inTreePackages.has(dirName);
	};

	/** Resolve a single-package `/plugins/@deepseek-ai/dsh-client-*` URL to a local file URI. */
	const tryInTreeUrl = (reference: string): string | undefined => {
		const compose = tryComposeLayoutUrl(reference);
		if (compose !== undefined) {
			return compose;
		}
		const ref = parseDshInTreePluginUrl(singlePackageComboReference(reference) ?? reference);
		if (ref === undefined || !hasInTreePackage(ref.dirName)) {
			return undefined;
		}
		const primary = resolveDshInTreePluginFsPath(inTreeClientRoot, ref);
		// Prefer client.js; connection (and similar) ship client.browser.js only.
		return toBrowserFileUrl(dshInTreeClientEntryCandidates(primary)[0]!);
	};

	const tryInTreeUrlCandidates = (reference: string): string[] => {
		const compose = tryComposeLayoutUrl(reference);
		if (compose !== undefined) {
			return [compose];
		}
		const ref = parseDshInTreePluginUrl(singlePackageComboReference(reference) ?? reference);
		if (ref === undefined || !hasInTreePackage(ref.dirName)) {
			return [];
		}
		const primary = resolveDshInTreePluginFsPath(inTreeClientRoot, ref);
		return dshInTreeClientEntryCandidates(primary).map(toBrowserFileUrl);
	};

	const loadScript = (url: string, module: boolean): Promise<void> => {
		return new Promise<void>((resolve, reject) => {
			const script = doc.createElement('script');
			if (module) {
				script.type = 'module';
			}
			script.src = dshTrustedPolicy !== undefined ? dshTrustedPolicy.createScriptURL(url) : url;
			script.async = false;
			script.onload = () => resolve();
			script.onerror = () => reject(new Error(`dsh native shell: failed to load ${url}`));
			scripts.push(script);
			doc.head.append(script);
		});
	};

	const waitForConversationBlocks = (timeoutMs = 5000): Promise<boolean> => {
		// Conversation slots are portaled into ViewPane canvases, not kept under
		// the parked surface host; ask the chrome's block registry (which scans
		// canvases) instead of querying only `container`.
		const hasConversation = (blocks: readonly string[]): boolean =>
			blocks.includes('main.conversation') && blocks.includes('conversation.composer');
		if (hasConversation(chrome.listBlocks())) {
			return Promise.resolve(true);
		}
		return new Promise<boolean>(resolve => {
			let settled = false;
			const finish = (ready: boolean): void => {
				if (settled) {
					return;
				}
				settled = true;
				window.clearTimeout(timer);
				listener.dispose();
				resolve(ready);
			};
			const listener = chrome.onDidChangeBlocks(blocks => {
				if (hasConversation(blocks)) {
					finish(true);
				}
			});
			const timer = window.setTimeout(() => finish(false), timeoutMs);
		});
	};

	const toHostAbsolute = (reference: string): string => {
		if (reference.startsWith('data:') || reference.startsWith('blob:') || /^https?:\/\//i.test(reference)) {
			return reference;
		}
		return new URL(reference.replace(/^\.\//, ''), `${payload.baseUrl.replace(/\/$/, '')}/`).href;
	};

	const toAbsolute = (reference: string): string => {
		if (reference.startsWith('data:') || reference.startsWith('blob:') || /^https?:\/\//i.test(reference)) {
			return reference;
		}
		const inTree = tryInTreeUrl(reference);
		if (inTree !== undefined) {
			return inTree;
		}
		return toHostAbsolute(reference);
	};

	const loadBundle = async (url: string): Promise<void> => {
		ensureAlive();
		patchModuleLoader();
		const comboEntries = multiModuleComboEntries(url);
		if (comboEntries !== undefined) {
			// The Host advertises one exact combo URL per batch. Split it into
			// per-entry single-package loads so local dsh/client libs (single
			// source of truth) and Host single-package routes can be used.
			const loads: Promise<void>[] = [];
			for (const id of comboEntries) {
				const entryUrl = entryUrlById.get(id);
				if (entryUrl === undefined) {
					continue;
				}
				const candidates = tryInTreeUrlCandidates(entryUrl);
				if (candidates.length > 0) {
					loads.push(loadFirstCandidate(candidates, entryUrl));
				} else {
					loads.push(loadScript(toHostAbsolute(entryUrl), false));
				}
			}
			await Promise.all(loads);
			return;
		}
		const candidates = tryInTreeUrlCandidates(url);
		if (candidates.length > 0) {
			let lastError: unknown;
			for (const candidate of candidates) {
				try {
					await loadScript(candidate, false);
					return;
				} catch (error) {
					lastError = error;
				}
			}
			// Fall through to Host when the local lib is missing (hybrid Phase 1b).
			try {
				await loadScript(toHostAbsolute(url), false);
				return;
			} catch {
				throw lastError instanceof Error ? lastError : new Error(`dsh native shell: in-tree bundle failed for ${url}`);
			}
		}
		await loadScript(toHostAbsolute(url), false);
	};

	const loadFirstCandidate = async (candidates: readonly string[], originalUrl: string): Promise<void> => {
		let lastError: unknown;
		for (const candidate of candidates) {
			try {
				await loadScript(candidate, false);
				return;
			} catch (error) {
				lastError = error;
			}
		}
		try {
			await loadScript(toHostAbsolute(originalUrl), false);
		} catch {
			throw lastError instanceof Error ? lastError : new Error(`dsh native shell: in-tree bundle failed for ${originalUrl}`);
		}
	};

	const resolveAsset = (url: string): string => toAbsolute(url);

	const installFetchBridge = (initialRoutes?: IDshRouteTable): (() => void) => {
		const original = globalThis.fetch;
		const OriginalWebSocket = globalThis.WebSocket;
		const OriginalEventSource = globalThis.EventSource;
		let routes = initialRoutes;
		let routeTimer: number | undefined;
		const bridge: typeof fetch = (input, init) => {
			const raw = typeof input === 'string'
				? input
				: input instanceof URL
					? input.href
					: input instanceof Request
						? input.url
						: undefined;
			if (raw !== undefined) {
				const inTree = tryInTreeUrl(raw);
				if (inTree !== undefined) {
					if (input instanceof Request) {
						return original.call(globalThis, new Request(inTree, input), init);
					}
					return original.call(globalThis, inTree, init);
				}
			}
			const rewritten = rewriteDshFetchTarget(input, payload.baseUrl, routes);
			if (typeof rewritten === 'string' && input instanceof Request) {
				return original.call(globalThis, new Request(rewritten, input), init);
			}
			if (typeof rewritten === 'string') {
				return original.call(globalThis, rewritten, init);
			}
			return original.call(globalThis, input, init);
		};
		globalThis.fetch = bridge;

		// Some third-party plugins use XMLHttpRequest instead of fetch. Apply the
		// same one-origin rewrite so their API calls cannot escape to a CORS
		// surface or a stale plugin port.
		const OriginalXMLHttpRequest = globalThis.XMLHttpRequest;
		if (OriginalXMLHttpRequest !== undefined) {
			const xhrBridge = class extends OriginalXMLHttpRequest {
				override open(method: string, url: string | URL, async = true, user?: string | null, password?: string | null): void {
					const raw = typeof url === 'string' ? url : url.href;
					const rewritten = rewriteDshFetchTarget(raw, payload.baseUrl, routes);
					super.open(method, rewritten ?? url, async, user, password);
				}
			};
			globalThis.XMLHttpRequest = xhrBridge as unknown as typeof XMLHttpRequest;
		}

		// WebSocket/EventSource do not go through fetch. Patch them at the constructor
		// so a plugin's relative URL is resolved against the DSH origin, not the
		// workbench's `vscode-file://` document base.
		const webSocketBridge = class extends OriginalWebSocket {
			constructor(url: string | URL, protocols?: string | string[]) {
				const rewritten = rewriteDshWebSocketTarget(url, payload.baseUrl, routes);
				const finalUrl = rewritten ?? url;
				super(finalUrl, protocols);
				const href = typeof finalUrl === 'string' ? finalUrl : finalUrl.href;
				if (onMuxState && isDshRemoteMuxUrl(href)) {
					onMuxState('connecting');
					this.addEventListener('open', () => onMuxState('connected'));
					this.addEventListener('close', () => onMuxState('disconnected'));
					this.addEventListener('error', () => onMuxState('disconnected'));
				}
			}
		};
		globalThis.WebSocket = webSocketBridge as unknown as typeof WebSocket;

		const eventSourceBridge = OriginalEventSource === undefined
			? undefined
			: class extends OriginalEventSource {
				constructor(url: string | URL, init?: EventSourceInit) {
					const rewritten = rewriteDshFetchTarget(url, payload.baseUrl, routes);
					super(rewritten ?? url, init);
				}
			};
		if (eventSourceBridge !== undefined) {
			globalThis.EventSource = eventSourceBridge as unknown as typeof EventSource;
		}

		// Plugins are allowed to register routes after the first frame. Refresh
		// the Host's route table through the non-bridged fetch so a late plugin
		// path is still recognized without hard-coding its package name.
		const refreshRoutes = async (): Promise<void> => {
			try {
				const response = await original.call(globalThis, new URL(DSH_DOOR.routes, payload.baseUrl).href);
				if (!response.ok) {
					return;
				}
				const value = await response.json() as Partial<IDshRouteTable>;
				if (Array.isArray(value.exact) && Array.isArray(value.prefixes) && Array.isArray(value.upgrades)) {
					routes = {
						exact: value.exact,
						prefixes: value.prefixes,
						upgrades: value.upgrades,
						fallback: value.fallback === true,
					};
				}
			} catch {
				// A route refresh is best-effort; the boot snapshot still works.
			}
		};
		routeTimer = window.setInterval(() => { void refreshRoutes(); }, 4000);

		const originalXhrOpen = typeof XMLHttpRequest !== 'undefined'
			? XMLHttpRequest.prototype.open as (this: XMLHttpRequest, method: string, url: string, async?: boolean, username?: string | null, password?: string | null) => void
			: undefined;
		const xhrBridge = originalXhrOpen === undefined
			? undefined
			: function (this: XMLHttpRequest, method: string, url: string | URL, async?: boolean, username?: string | null, password?: string | null): void {
				const raw = typeof url === 'string' ? url : url.href;
				const rewritten = rewriteDshFetchTarget(raw, payload.baseUrl, routes);
				originalXhrOpen.call(this, method, rewritten ?? raw, async, username, password);
			} as typeof XMLHttpRequest.prototype.open;
		if (xhrBridge !== undefined) {
			XMLHttpRequest.prototype.open = xhrBridge;
		}

		return () => {
			if (routeTimer !== undefined) {
				window.clearInterval(routeTimer);
				routeTimer = undefined;
			}
			if (globalThis.fetch === bridge) {
				globalThis.fetch = original;
			}
			if (globalThis.WebSocket === webSocketBridge) {
				globalThis.WebSocket = OriginalWebSocket;
			}
			if (eventSourceBridge !== undefined && globalThis.EventSource === eventSourceBridge) {
				globalThis.EventSource = OriginalEventSource;
			}
			if (xhrBridge !== undefined && XMLHttpRequest.prototype.open === xhrBridge) {
				XMLHttpRequest.prototype.open = originalXhrOpen!;
			}
		};
	};

	const restoreFetch = installFetchBridge(payload.shell.routes);
	const bridgeFetch = globalThis.fetch;
	let transport: ITransportHooks | undefined;

	const installTransport = (value: unknown): void => {
		const seed = (typeof value === 'object' && value !== null) ? value as Partial<ITransportHooks> : {};
		transport = {
			...seed,
			ownsHost: true,
			streamBaseUrl: payload.baseUrl,
			fetch: bridgeFetch,
			loadBundle,
			resolveAsset,
		};
	};

	try {
		Object.defineProperty(globalThis, DSH_TRANSPORT_GLOBAL, {
			configurable: true,
			enumerable: true,
			get: () => transport,
			set: installTransport,
		});
	} catch {
		// A locked-down embedding may refuse the descriptor; keep the plain property.
		global[DSH_TRANSPORT_GLOBAL] = undefined;
	}

	const facade: IModuleLoaderFacade = {
		mode: 'queue',
		pendingQueue,
		load(registration: unknown): void {
			pendingQueue.push(registration);
		},
		create(options: IModuleCreateOptions): unknown {
			if (facade.mode !== 'queue') {
				throw new Error('client-modules: window.__ModuleLoader__.create called after module-system boot');
			}
			const index = pendingQueue.findIndex(registration => {
				return typeof registration === 'object' && registration !== null
					&& (registration as IModuleRegistration).id === DSH_MODULES_ID;
			});
			const registration = pendingQueue[index] as IModuleRegistration | undefined;
			if (registration === undefined) {
				throw new Error('client-modules: HTML did not preload @deepseek-ai/dsh-client-modules/client.js');
			}
			pendingQueue.splice(index, 1);
			const exports = (registration.factory as (require: (specifier: string) => unknown) => unknown)(
				specifier => {
					throw new Error(`client-modules: @deepseek-ai/dsh-client-modules/client.js requested external "${specifier}" before the module system existed`);
				},
			);
			if (typeof exports !== 'object' || exports === null
				|| typeof (exports as { createClientModuleSystem?: unknown }).createClientModuleSystem !== 'function'
				|| typeof (exports as { apply?: unknown }).apply !== 'function') {
				throw new Error('client-modules: @deepseek-ai/dsh-client-modules/client.js did not export the bootstrap module face');
			}
			const created = (exports as {
				createClientModuleSystem(facade: IModuleLoaderFacade, registration: { id: string; exports: unknown }, options: IModuleCreateOptions): unknown;
			}).createClientModuleSystem(facade, { id: DSH_MODULES_ID, exports }, options);
			facade.mode = 'live';
			return created;
		},
	};

	// Drop boot-stripped modules if a later graph re-registers them.
	patchDshBootModuleDrop(facade);
	pendingQueue = facade.pendingQueue;
	global.__ModuleLoader__ = facade;
	global[DSH_BOOT_GLOBAL] = bootManifest;
	container.dataset.dshShellStage = 'module-loader';

	const ready = deferred<void>();
	global[DSH_BOOT_READY_GLOBAL] = ready;

	const desktopBoot: IDesktopBoot = {
		ready: async () => ({ injections: payload.shell!.injections, streamBaseUrl: payload.baseUrl }),
		failed: async (message: string) => {
			onFailure?.(new Error(message));
		},
	};
	global[DSH_DESKTOP_BOOT_GLOBAL] = desktopBoot;

	if (payload.shell.styleUrl !== undefined) {
		const link = doc.createElement('link');
		link.rel = 'stylesheet';
		link.href = dshTrustedPolicy !== undefined ? dshTrustedPolicy.createScriptURL(payload.shell.styleUrl) : payload.shell.styleUrl;
		link.dataset.dshNativeShell = '';
		links.push(link);
		doc.head.append(link);
	}

	try {
		// The bootstrap registration must be in the queue before the official
		// shell calls `__ModuleLoader__.create`.
		await loadScript(payload.shell.bootstrapUrl, false);
		container.dataset.dshShellStage = 'bootstrap';
		ensureAlive();
		await loadScript(payload.shell.scriptUrl, true);
		container.dataset.dshShellStage = 'shell';
		ensureAlive();
		container.dataset.dshShellStage = (await waitForConversationBlocks()) ? 'blocks' : 'shell';
	} catch (error) {
		// Keep surface/frame/#root + content skeleton so disconnect never blanks
		// the pane. Connection chrome is owned by IDshConnectionService.
		disposeFailedScripts();
		const message = error instanceof Error ? error.message : String(error);
		onFailure?.(error instanceof Error ? error : new Error(message));
		return { dispose, chrome };
	}

	function disposeFailedScripts(): void {
		for (const script of scripts.splice(0)) {
			script.remove();
		}
		for (const link of links.splice(0)) {
			link.remove();
		}
	}

	function dispose(): void {
		if (disposed) {
			return;
		}
		disposed = true;
		disposeFailedScripts();
		chrome.dispose();
		restoreFetch();
		if (originalTransport === undefined) {
			delete global[DSH_TRANSPORT_GLOBAL];
		} else {
			Object.defineProperty(globalThis, DSH_TRANSPORT_GLOBAL, originalTransport);
		}
		restoreGlobal(global, DSH_DESKTOP_BOOT_GLOBAL, originalDesktop);
		restoreGlobal(global, DSH_BOOT_GLOBAL, originalBoot);
		restoreGlobal(global, DSH_BOOT_READY_GLOBAL, originalReady);
	}

	return { dispose, chrome };
}

/**
 * `<repo>/dsh/client` — `FileAccess` roots at the compile `out/` directory in
 * OSS/dev builds, so one `dirname` reaches the repository root.
 */
function resolveDshClientRoot(): string {
	const outRoot = FileAccess.asFileUri('').fsPath;
	return join(dirname(outRoot), 'dsh', 'client');
}

/** Package dirs listed by `scripts/build-dsh-client.mjs` (`lib-manifest.json`). */
async function loadInTreePackageManifest(clientRoot: string): Promise<ReadonlySet<string>> {
	const url = FileAccess.uriToBrowserUri(URI.file(join(clientRoot, 'lib-manifest.json'))).toString(true);
	const response = await fetch(url);
	if (!response.ok) {
		throw new Error(`dsh native shell: in-tree requires ${join(clientRoot, 'lib-manifest.json')} (run node scripts/build-dsh-client.mjs); HTTP ${response.status}`);
	}
	const body = await response.json() as { packages?: unknown };
	if (!Array.isArray(body.packages) || body.packages.length === 0) {
		throw new Error(`dsh native shell: in-tree lib-manifest.json has no packages[]; run node scripts/build-dsh-client.mjs`);
	}
	const packages = body.packages.filter((p): p is string => typeof p === 'string');
	if (packages.length === 0) {
		throw new Error(`dsh native shell: in-tree lib-manifest.json packages[] has no string entries`);
	}
	return new Set(packages);
}

function restoreGlobal(target: Record<string, unknown>, name: string, value: unknown): void {
	if (value === undefined) {
		delete target[name];
	} else {
		target[name] = value;
	}
}

/** A ModuleLoader reference to the official AppFrame package. */
function isUiLayoutReference(raw: string): boolean {
	return /\/plugins\/@deepseek-ai\/dsh-client-ui-layout(?:\/|$|\?)/i.test(raw)
		|| /@deepseek-ai\/dsh-client-ui-layout\/(?:lib\/)?client\.js/i.test(raw);
}

/** True when a `/plugins/??a,b&rev=…` reference lists more than one module. */
function isMultiModuleCombo(reference: string): boolean {
	const marker = reference.indexOf('??');
	if (marker < 0) {
		return false;
	}
	const query = reference.slice(marker + 2);
	const end = query.indexOf('&');
	const list = end < 0 ? query : query.slice(0, end);
	return list.includes(',');
}

/** Module ids in a `/plugins/??a/client.js,b/client.js&rev=…` combo. */
export function multiModuleComboEntries(reference: string): readonly string[] | undefined {
	const marker = reference.indexOf('??');
	if (marker < 0) {
		return undefined;
	}
	const query = reference.slice(marker + 2);
	const end = query.indexOf('&');
	const list = end < 0 ? query : query.slice(0, end);
	if (!list.includes(',')) {
		return undefined;
	}
	return list.split(',').map(entry => entry.endsWith('/client.js') ? entry.slice(0, -'/client.js'.length) : entry);
}

/** `plugins/??@scope/name/client.js&rev=…` → `/plugins/@scope/name/client.js`. */
export function singlePackageComboReference(reference: string): string | undefined {
	const marker = reference.indexOf('??');
	if (marker < 0) {
		return undefined;
	}
	const query = reference.slice(marker + 2);
	const end = query.indexOf('&');
	const entry = end < 0 ? query : query.slice(0, end);
	return entry.includes(',') ? undefined : `/plugins/${entry}`;
}

function deferred<T>(): IDeferred<T> {
	let resolve!: (value: T) => void;
	let reject!: (reason: unknown) => void;
	const promise = new Promise<T>((res, rej) => {
		resolve = res;
		reject = rej;
	});
	return { promise, resolve, reject };
}

function patchModuleLoader(): void {
	const facade = (globalThis as { __ModuleLoader__?: unknown }).__ModuleLoader__;
	if (facade !== undefined) {
		patchDshBootModuleDrop(facade);
	}
}
