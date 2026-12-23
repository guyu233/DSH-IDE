/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { FileAccess } from '../../../../base/common/network.js';
import { dirname, join } from '../../../../base/common/path.js';
import { URI } from '../../../../base/common/uri.js';
import { process } from '../../../../base/parts/sandbox/electron-browser/globals.js';
import { type DshIndexInjection, type IDshBootPayload } from '../../../../platform/dsh/common/dshProtocol.js';
import { dshTrustedPolicy, type IDshShellAttachment } from '../browser/dshTrustedTypes.js';
import { patchDshBootModuleDrop } from './dshBootModuleDrop.js';
import { createDshShellChrome } from '../browser/dshShellChrome.js';
import { installDshShellFetchBridge } from './dshNativeShellTransport.js';
import { resolveDshClientAssetSource } from '../common/dshClientAssetSource.js';
import {
	dshClientPackageDirName,
	dshInTreeClientEntryCandidates,
	parseDshInTreePluginUrl,
	resolveDshInTreePluginFsPath,
} from '../common/dshClientInTreeAssets.js';
import { checkDshHostRelease, type IDshClientBaseline } from '../common/dshHostRelease.js';
import { rewriteDshShellGlobalSelectors } from '../common/dshShellStyleScope.js';
import { mainWindow } from '../../../../base/browser/window.js';

/**
 * Native DSH shell: load client bundles into the workbench document.
 *
 * - Assets: in-tree candidates are in-tree only (host-asar hybrid removed);
 *   clean packages resolve to the Host HTTP lane, with a baseline release gate.
 * - Layout: ViewPanes register CanvasHosts; ui-layout AppFrame portals main/sidebar
 *   into those canvases (same @deepseek-ai/dsh-client-ui-layout id). The Host
 *   batch keeps its exact combo URL when fully clean; mixed batches are split
 *   per entry so in-tree AppFrame wins.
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
const DSH_FILE_UPLOAD_GLOBAL = '__DSH_FILE_UPLOAD__';
const DSH_DEFER_PLUGINS_GLOBAL = '__DSH_IDE_DEFER_PLUGINS__';
/** BC-1 (AO stage 2): non-first-screen plugins the in-tree modules client creates on idle after boot. */
const DSH_IDE_DEFERRED_PLUGINS = ['@deepseek-ai/dsh-client-ui-plugin-recommendations', '@deepseek-ai/dsh-client-ui-plugin-market'] as const;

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
	// Sandbox renderer has no free `process`; inject vscode.process.env explicitly.
	const borrowEnv: NodeJS.Dict<string> = process.env;
	const assetSource = resolveDshClientAssetSource(borrowEnv);
	container.dataset.dshShellStage = 'surface';
	container.dataset.dshClientAssetSource = assetSource;
	container.dataset.dshComposeRoots = '1';
	const clientRoot = resolveDshClientRoot();
	const uiLayoutClientJs = join(clientRoot, 'ui-layout', 'lib', 'client.js');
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
	const inTreeManifest = await loadInTreeClientManifest(inTreeClientRoot);
	const inTreePackages = inTreeManifest.packages;
	const scripts: HTMLScriptElement[] = [];
	const links: HTMLElement[] = [];
	const originalTransport = Object.getOwnPropertyDescriptor(globalThis, DSH_TRANSPORT_GLOBAL);
	const originalDesktop = (globalThis as Record<string, unknown>)[DSH_DESKTOP_BOOT_GLOBAL];
	const originalBoot = (globalThis as Record<string, unknown>)[DSH_BOOT_GLOBAL];
	const originalReady = (globalThis as Record<string, unknown>)[DSH_BOOT_READY_GLOBAL];
	const originalDeferPlugins = (globalThis as Record<string, unknown>)[DSH_DEFER_PLUGINS_GLOBAL];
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

	/** Serve ui-layout's own built lib (R-16/R-17: no second shell package). */
	const tryUiLayoutUrl = (reference: string): string | undefined => {
		// Multi-module combos are Host resources keyed by their exact list; only a
		// single-package ui-layout request resolves to the in-tree lib.
		if (isMultiModuleCombo(reference)) {
			return undefined;
		}
		if (!isUiLayoutReference(reference)) {
			return undefined;
		}
		return toBrowserFileUrl(uiLayoutClientJs);
	};

	const hasInTreePackage = (dirName: string): boolean => {
		return inTreePackages.has(dirName);
	};

	const tryInTreeUrlCandidates = (reference: string): string[] => {
		const uiLayout = tryUiLayoutUrl(reference);
		if (uiLayout !== undefined) {
			return [uiLayout];
		}
		const ref = parseDshInTreePluginUrl(singlePackageComboReference(reference) ?? reference);
		if (ref === undefined || !hasInTreePackage(ref.dirName)) {
			return [];
		}
		const primary = resolveDshInTreePluginFsPath(inTreeClientRoot, ref);
		return dshInTreeClientEntryCandidates(primary).map(toBrowserFileUrl);
	};

	/** Local candidates: in-tree only (host-asar hybrid lane removed). */
	const tryLocalUrlCandidates = (reference: string): string[] => {
		return tryInTreeUrlCandidates(reference);
	};

	const tryLocalUrl = (reference: string): string | undefined => {
		return tryLocalUrlCandidates(reference)[0];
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
				mainWindow.clearTimeout(timer);
				listener.dispose();
				resolve(ready);
			};
			const listener = chrome.onDidChangeBlocks(blocks => {
				if (hasConversation(blocks)) {
					finish(true);
				}
			});
			const timer = mainWindow.setTimeout(() => finish(false), timeoutMs);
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
		const local = tryLocalUrl(reference);
		if (local !== undefined) {
			return local;
		}
		return toHostAbsolute(reference);
	};

	const loadBundle = async (url: string): Promise<void> => {
		ensureAlive();
		patchModuleLoader();
		const comboEntries = multiModuleComboEntries(url);
		if (comboEntries !== undefined) {
			// A fully clean batch is the Host's own exact combo; load it in one
			// request. Only batches that contain an in-tree package are split into
			// per-entry loads so our built libs win; never rewrite the combo string.
			const containsInTree = comboEntries.some(id => {
				const dirName = dshClientPackageDirName(id);
				return dirName !== undefined && hasInTreePackage(dirName);
			});
			if (!containsInTree) {
				try {
					await loadScript(toHostAbsolute(url), false);
					return;
				} catch (error) {
					throw degrade('DSH_IDE_HOST_ASSET_UNREACHABLE', url, error);
				}
			}
			const loads: Promise<void>[] = [];
			for (const id of comboEntries) {
				const entryUrl = entryUrlById.get(id);
				if (entryUrl === undefined) {
					throw degrade('DSH_IDE_CLIENT_ASSET_MISSING', id, 'Host boot manifest has no entry URL for combo member');
				}
				const candidates = tryLocalUrlCandidates(entryUrl);
				if (candidates.length > 0) {
					loads.push(loadFirstCandidate(candidates, entryUrl));
				} else {
					loads.push(loadScript(toHostAbsolute(entryUrl), false).catch((error: unknown) => {
						throw degrade('DSH_IDE_HOST_ASSET_UNREACHABLE', entryUrl, error);
					}));
				}
			}
			await Promise.all(loads);
			return;
		}
		const candidates = tryLocalUrlCandidates(url);
		if (candidates.length > 0) {
			// An in-tree package must never silently borrow the Host's copy when its
			// local lib is missing/corrupt: that would ship the unmodified upstream UI.
			await loadFirstCandidate(candidates, url);
			return;
		}
		try {
			await loadScript(toHostAbsolute(url), false);
		} catch (error) {
			throw degrade('DSH_IDE_HOST_ASSET_UNREACHABLE', url, error);
		}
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
		throw degrade('DSH_IDE_CLIENT_ASSET_MISSING', originalUrl, lastError ?? 'no local candidate loaded');
	};

	const resolveAsset = (url: string): string => toAbsolute(url);

	const restoreFetch = installDshShellFetchBridge({
		baseUrl: payload.baseUrl,
		initialRoutes: payload.shell.routes,
		tryLocalUrl,
		onMuxState,
	});
	const bridgeFetch = globalThis.fetch;

	// DSH-IDE: the DSH client's file-upload service prefers `__DSH_FILE_UPLOAD__`
	// when a page owns its Host transport, and otherwise falls back to a short-lived
	// Blob Worker. The workbench document runs under `trusted-types` with a CSP that
	// differs from the Desktop shell, so that Worker fallback is the fragile path
	// behind the "surface dies after picking a file" report (IDE-DEF-31, amplifier of
	// IDE-DEF-25). Hand the service the same bridged fetch the rest of the runtime
	// uses, resolved against the Host base so the document-relative upload route
	// works unchanged.
	// IDE-DEF-31: remember the previous value so dispose (and boot failure) restore
	// the global instead of leaking the shell's hook for the rest of the window.
	const originalFileUpload = Object.getOwnPropertyDescriptor(globalThis, DSH_FILE_UPLOAD_GLOBAL);
	const installHostFileUpload = (): void => {
		const base = `${payload.baseUrl.replace(/\/$/, '')}/`;
		(globalThis as { __DSH_FILE_UPLOAD__?: { fetch(input: string | URL, init: RequestInit): Promise<Response> } })
			.__DSH_FILE_UPLOAD__ = {
				fetch(input: string | URL, init: RequestInit): Promise<Response> {
					const url = typeof input === 'string' ? new URL(input, base).href : input;
					return globalThis.fetch(url, init);
				},
			};
	};
	const restoreFileUpload = (): void => {
		if (originalFileUpload === undefined) {
			delete (globalThis as Record<string, unknown>)[DSH_FILE_UPLOAD_GLOBAL];
		} else {
			Object.defineProperty(globalThis, DSH_FILE_UPLOAD_GLOBAL, originalFileUpload);
		}
	};
	installHostFileUpload();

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
		// Product install path: fetch + rewrite globals onto DSH hosts (never raw body/html sheet).
		const style = doc.createElement('style');
		style.dataset.dshNativeShell = '';
		const styleHref = payload.shell.styleUrl;
		try {
			const response = await fetch(styleHref);
			if (!response.ok) {
				throw new Error(`dsh shell style ${response.status}`);
			}
			style.textContent = rewriteDshShellGlobalSelectors(await response.text());
		} catch (error) {
			onFailure?.(error instanceof Error ? error : new Error(String(error)));
			style.textContent = '';
		}
		links.push(style);
		doc.head.append(style);
	}

	try {
		// Hybrid split gate: in-tree forks come from our baseline, clean packages
		// come from the running Host. Refuse to boot when the Host release differs
		// from the baseline our forks were built against.
		const hostRelease = (bootManifest as { readonly release?: unknown } | null)?.release;
		const releaseCheck = checkDshHostRelease(hostRelease, inTreeManifest.baseline);
		if (!releaseCheck.ok) {
			throw degrade(releaseCheck.code, 'host-release', releaseCheck.message);
		}
		// BC-1 (AO stage 2): hand the in-tree modules client the deferred-plugin list
		// before the bootstrap registers it; the Host manifest/batches stay unchanged.
		(globalThis as Record<string, unknown>)[DSH_DEFER_PLUGINS_GLOBAL] = [...DSH_IDE_DEFERRED_PLUGINS];
		// The bootstrap registration must be in the queue before the official
		// shell calls `__ModuleLoader__.create`.
		// BC-1 (AO stage 2): modules is now an in-tree fork; load its local lib so the
		// deferred-plugin policy takes effect, falling back to the Host combo when absent.
		const bootstrapLocalCandidates = tryLocalUrlCandidates(payload.shell.bootstrapUrl);
		if (bootstrapLocalCandidates.length > 0) {
			await loadFirstCandidate(bootstrapLocalCandidates, payload.shell.bootstrapUrl);
		} else {
			await loadScript(payload.shell.bootstrapUrl, false);
		}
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
		restoreFileUpload();
		const message = error instanceof Error ? error.message : String(error);
		onFailure?.(error instanceof Error ? error : new Error(message));
		container.dataset.dshShellStage = 'failed';
		return { dispose, chrome, bootFailed: true };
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
		restoreFileUpload();
		if (originalTransport === undefined) {
			delete global[DSH_TRANSPORT_GLOBAL];
		} else {
			Object.defineProperty(globalThis, DSH_TRANSPORT_GLOBAL, originalTransport);
		}
		restoreGlobal(global, DSH_DESKTOP_BOOT_GLOBAL, originalDesktop);
		restoreGlobal(global, DSH_BOOT_GLOBAL, originalBoot);
		restoreGlobal(global, DSH_BOOT_READY_GLOBAL, originalReady);
		restoreGlobal(global, DSH_DEFER_PLUGINS_GLOBAL, originalDeferPlugins);
	}

	return { dispose, chrome, bootFailed: false };
}

/**
 * `<repo>/dsh/client` — `FileAccess` roots at the compile `out/` directory in
 * OSS/dev builds, so one `dirname` reaches the repository root.
 */
function resolveDshClientRoot(): string {
	const outRoot = FileAccess.asFileUri('').fsPath;
	return join(dirname(outRoot), 'dsh', 'client');
}

interface IInTreeClientManifest {
	readonly packages: ReadonlySet<string>;
	readonly baseline?: IDshClientBaseline;
}

/** Package dirs listed by `scripts/build-dsh-client.mjs` (`lib-manifest.json`). */
async function loadInTreeClientManifest(clientRoot: string): Promise<IInTreeClientManifest> {
	const url = FileAccess.uriToBrowserUri(URI.file(join(clientRoot, 'lib-manifest.json'))).toString(true);
	const response = await fetch(url);
	if (!response.ok) {
		throw new Error(`dsh native shell: in-tree requires ${join(clientRoot, 'lib-manifest.json')} (run node scripts/build-dsh-client.mjs); HTTP ${response.status}`);
	}
	const body = await response.json() as { packages?: unknown; baseline?: unknown };
	if (!Array.isArray(body.packages) || body.packages.length === 0) {
		throw new Error(`dsh native shell: in-tree lib-manifest.json has no packages[]; run node scripts/build-dsh-client.mjs`);
	}
	const packages = body.packages.filter((p): p is string => typeof p === 'string');
	if (packages.length === 0) {
		throw new Error(`dsh native shell: in-tree lib-manifest.json packages[] has no string entries`);
	}
	const baseline = typeof body.baseline === 'object' && body.baseline !== null
		? body.baseline as IDshClientBaseline
		: undefined;
	return { packages: new Set(packages), baseline };
}

/**
 * Stable degradation codes for the R-19 host-read lane. `code` is what the UI
 * and the ledger quote; the wrapped message keeps the original cause for logs.
 */
export type DshShellDegradationCode =
	/** A clean package could not be fetched from the Host (upgrade or retry). */
	| 'DSH_IDE_HOST_ASSET_UNREACHABLE'
	/** Neither in-tree nor Host could satisfy the entry (inconsistent install). */
	| 'DSH_IDE_CLIENT_ASSET_MISSING'
	/** Host boot manifest did not carry a comparable release identity. */
	| 'DSH_IDE_HOST_VERSION_UNVERIFIED'
	/** Host frontend release differs from the baseline our in-tree forks target. */
	| 'DSH_IDE_HOST_VERSION_MISMATCH';

function degrade(code: DshShellDegradationCode, reference: string, cause: unknown): Error {
	const detail = cause instanceof Error ? cause.message : String(cause);
	const error = new Error(`${code}: ${reference} — ${detail}`);
	error.name = code;
	return error;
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
