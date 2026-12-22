/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { $ } from '../../../../base/browser/dom.js';
import { Emitter } from '../../../../base/common/event.js';
import { Disposable, IDisposable, toDisposable } from '../../../../base/common/lifecycle.js';
import { mainWindow } from '../../../../base/browser/window.js';
import { ipcRenderer } from '../../../../base/parts/sandbox/electron-browser/globals.js';
import { DSH_BOOT_CHANNEL, DSH_ENDPOINT_CHANNEL, DSH_LAUNCH_CHANNEL, type IDshBootPayload } from '../../../../platform/dsh/common/dshProtocol.js';
import { IWorkspaceContextService } from '../../../../platform/workspace/common/workspace.js';
import { localize } from '../../../../nls.js';
import { IDshConnectionService } from '../../dshConnection/common/dshConnection.js';
import { getDshClientBridge } from '../common/dshClientBridge.js';
import { DSH_BODY_THEME_ORPHAN_ATTR, DSH_FLOATING_PORTAL_ATTR, DSH_PORTAL_ADOPTED_ATTR, DSH_THEME_HOST_ATTR, DshSurfaceStatus, IDshSurfaceService, IDshSurfaceState } from '../common/dshSurface.js';
import { createDshBlockBridge, installDshBlockBridge, type IDshBlockBridge } from '../common/dshBlockBridge.js';
import { createDshCanvasBridge, installDshCanvasBridge, type IDshCanvasBridge } from '../common/dshCanvasBridge.js';
import {
	decideDshSurfaceBootOutcome,
	dshSurfaceStateFromBootDecision,
	hasDshProductChromeBlocks,
} from '../common/dshSurfaceBootOutcome.js';
import { clearDshShortcutsRegistry } from '../../dshShell/common/dshShortcutInvoke.js';
import { type IDshShellAttachment } from '../../dshShell/browser/dshTrustedTypes.js';
import { mountDshNativeShell } from '../../dshShell/electron-browser/dshNativeShell.js';
import { createDshShellChrome, type IDshShellChrome } from '../../dshShell/browser/dshShellChrome.js';
import { clearDshThemeBridge, createDshThemeBridge, installDshThemeBridge, type IDshThemeBridge } from '../../dshShell/common/dshThemeBridge.js';
import { isDark } from '../../../../platform/theme/common/theme.js';
import { IThemeService } from '../../../../platform/theme/common/themeService.js';

/**
 * Window-level DSH frontend runtime (ModuleLoader / Cordis / slots / React).
 *
 * WB-Q4/Q13: there is ONE embedded DSH host box. The Auxiliary Bar ViewPane
 * mounts `.dsh-surface-host`; the official ui-layout AppFrame renders its real
 * grid (sidebar | conversation) inside that box. Only the `rightbar` slot is
 * portalled into the Workbench editor-tab canvas. Geometry always comes from
 * the real Part / ViewPane / EditorPane boxes — never a fake parked viewport.
 */
export class DshSurfaceService extends Disposable implements IDshSurfaceService {

	declare readonly _serviceBrand: undefined;

	private readonly _onDidChangeState = this._register(new Emitter<IDshSurfaceState>());
	readonly onDidChangeState = this._onDidChangeState.event;

	private readonly _onDidChangeBlocks = this._register(new Emitter<readonly string[]>());
	readonly onDidChangeBlocks = this._onDidChangeBlocks.event;

	private readonly _onDidChangeCanvases = this._register(new Emitter<void>());
	readonly onDidChangeCanvases = this._onDidChangeCanvases.event;

	private _state: IDshSurfaceState = { status: DshSurfaceStatus.Booting };
	get state(): IDshSurfaceState { return this._state; }
	get rightbarTabs() { return this.canvasBridge.rightbarTabs; }

	/** Live shell host (`.dsh-surface-host`), parked until a ViewPane mounts it. */
	private host: HTMLElement | undefined;
	/** Hidden workbench-owned node that keeps the shell alive when no pane is attached. */
	private surfaceParking: HTMLElement | undefined;
	/**
	 * Theme-bearing mount for floating React portals (menus / modals / toasts).
	 * Lives on `document.body` so fixed/anchor UI escapes canvas containment.
	 */
	private floatingPortal: HTMLElement | undefined;
	private chrome: IDshShellChrome | undefined;
	private chromeBlocksListener: IDisposable | undefined;
	private bootAttachment: IDshShellAttachment | undefined;
	private bootStarted = false;
	private launching = false;
	private readonly canvasBridge: IDshCanvasBridge;
	private readonly blockBridge: IDshBlockBridge;
	private readonly themeBridge: IDshThemeBridge;
	/** Window-level editor canvas node for the `rightbar` slot. */
	private rightbarCanvas: HTMLElement | undefined;
	/** Zero-box node inside the Workbench container used when no rightbar tab is open. */
	private rightbarParking: HTMLElement | undefined;
	/** Publishes official `[data-slot]` names from the host subtree. */
	private blockObserver: MutationObserver | undefined;
	private attachWarmth: IDisposable | undefined;
	private workspacePush: IDisposable | undefined;

	/**
	 * Direct body children from third-party portals that skip `getFloatingPortalRoot`
	 * (archive `portalToBody`, fixed cards). ThemePresenter paints these nodes only —
	 * never bare `document.body` (IDE-DEF-04).
	 */
	private readonly bodyThemeOrphans = new Set<HTMLElement>();
	/** Every node stamped by {@link markThemeHost} — the only registration entry. */
	private readonly themeHosts = new Set<HTMLElement>();

	private preexistingPluginStyles = new Set<Element>();
	private preexistingPortals = new Set<Element>();

	constructor(
		@IWorkspaceContextService private readonly workspaceService: IWorkspaceContextService,
		@IDshConnectionService private readonly connectionService: IDshConnectionService,
		@IThemeService private readonly themeService: IThemeService,
	) {
		super();
		this.canvasBridge = createDshCanvasBridge();
		this._register(toDisposable(this.canvasBridge.subscribe(() => this._onDidChangeCanvases.fire())));
		installDshCanvasBridge(this.canvasBridge);
		this.blockBridge = createDshBlockBridge();
		installDshBlockBridge(this.blockBridge);
		this.themeBridge = createDshThemeBridge(
			() => this.collectThemeRoots(),
			() => isDark(this.themeService.getColorTheme().type) ? 'dark' : 'light',
			// Menus / Modals / Toasts / plugin fixed overlays must mount here — never
			// document.body (no tokens) and never under the shell transform CB.
			() => this.floatingPortal ?? this.ensureFloatingPortal(),
		);
		installDshThemeBridge(this.themeBridge);
		this.ensureFloatingPortal();
		this.startBodyThemeOrphanWatch();
		this._register(toDisposable(() => {
			const g = globalThis as Record<string, unknown>;
			if (g.__DSH_IDE_CANVAS__ === this.canvasBridge) {
				delete g.__DSH_IDE_CANVAS__;
			}
			if (g.__DSH_IDE_BLOCKS__ === this.blockBridge) {
				delete g.__DSH_IDE_BLOCKS__;
			}
			for (const node of [...this.themeHosts]) {
				this.unmarkThemeHost(node);
			}
			clearDshThemeBridge(this.themeBridge);
		}));
		this._register(this.themeService.onDidColorThemeChange(() => this.themeBridge.notify()));
		this._register(this.workspaceService.onDidChangeWorkspaceFolders(() => this.pushWorkspace()));
		this.connectionService.bindSurfaceActions({
			retry: () => this.retry(),
			open: () => this.open(),
		});
		// Door reachability: keep the mounted shell (Desktop AppFrame stays up).
		// Outage chrome is the status-bar pill — never Ready → Error for a peer drop.
		const onEndpoint = (_event: unknown, ...args: unknown[]) => {
			const payload = args[0] as { reachable?: boolean } | undefined;
			if (payload?.reachable === false && this.state.status === DshSurfaceStatus.Ready) {
				this.connectionService.notifyDisconnected(
					localize('dshSurface.connectionError', '连接异常，刷新重试'),
				);
				return;
			}
			if (payload?.reachable === true && this.state.status === DshSurfaceStatus.Error && !this.bootStarted) {
				this.retry();
			}
		};
		ipcRenderer.on(DSH_ENDPOINT_CHANNEL, onEndpoint);
		this._register(toDisposable(() => ipcRenderer.removeListener(DSH_ENDPOINT_CHANNEL, onEndpoint)));
	}

	async ensureBooted(): Promise<IDshSurfaceState> {
		if (this._store.isDisposed) {
			return this.state;
		}
		this.ensureSurfaceHost();
		if (this.state.status === DshSurfaceStatus.Ready) {
			return this.state;
		}
		// Failed boot stays Error until retry()/open(); do not loop ensureBooted.
		if (this.state.status === DshSurfaceStatus.Error && !this.bootStarted) {
			return this.state;
		}
		const wait = new Promise<IDshSurfaceState>(resolve => {
			const listener = this.onDidChangeState(state => {
				if (state.status === DshSurfaceStatus.Ready || state.status === DshSurfaceStatus.Error) {
					listener.dispose();
					resolve(state);
				}
			});
		});
		this.startBoot();
		// startBoot mutates status; cast breaks early-return narrowing that hid Ready.
		const after = this.state.status as DshSurfaceStatus;
		if (after === DshSurfaceStatus.Ready || after === DshSurfaceStatus.Error) {
			return this.state;
		}
		return wait;
	}

	listBlocks(): readonly string[] {
		return this.blockBridge.names;
	}

	getBlock(slot: string): HTMLElement | undefined {
		const inHost = this.host?.querySelector<HTMLElement>(`[data-slot="${CSS.escape(slot)}"]`);
		if (inHost) {
			return inHost;
		}
		return this.canvasBridge.rightbar?.querySelector<HTMLElement>(`[data-slot="${CSS.escape(slot)}"]`) ?? undefined;
	}

	/** Stamp the single theme-host marker; never body/documentElement or IDE chrome. */
	markThemeHost(el: HTMLElement): void {
		if (el === document.body || el === document.documentElement) {
			return;
		}
		const newly = !el.hasAttribute(DSH_THEME_HOST_ATTR);
		this.themeHosts.add(el);
		if (newly) {
			el.setAttribute(DSH_THEME_HOST_ATTR, '');
			this.themeBridge.notify();
		}
	}

	unmarkThemeHost(el: HTMLElement): void {
		this.themeHosts.delete(el);
		if (el.hasAttribute(DSH_THEME_HOST_ATTR)) {
			el.removeAttribute(DSH_THEME_HOST_ATTR);
			this.themeBridge.notify();
		}
	}

	getRightbarCanvas(): HTMLElement {
		if (!this.rightbarCanvas) {
			const canvas = $('.dsh-rightbar-canvas');
			canvas.dataset.dshCanvas = 'rightbar';
			// contain:layout only — paint/strict traps position:fixed (IDE-DEF-01).
			canvas.style.cssText = 'width:100%;height:100%;min-width:0;min-height:0;flex:1 1 auto;overflow:hidden;display:flex;flex-direction:column;box-sizing:border-box;contain:layout;';
			this.rightbarCanvas = canvas;
			this.markThemeHost(canvas);
			// Register once. Never call setRightbar(undefined) while the window lives.
			this.canvasBridge.setRightbar(canvas);
		}
		return this.rightbarCanvas;
	}

	mountRightbarCanvas(canvas: HTMLElement): void {
		this.ensureSurfaceHost();
		this.startBoot();
		this.markThemeHost(canvas);
		const changed = this.canvasBridge.rightbar !== canvas;
		if (changed && this.blockObserver) {
			this.blockObserver.observe(canvas, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-slot'] });
		}
		this.canvasBridge.setRightbar(canvas);
		this.chrome?.observeCanvas(canvas);
		this.themeBridge.notify();
		this.refreshBlocks();
	}

	parkRightbarCanvas(): void {
		// Layout refactor §1: the canvas stays registered; only reparent it to
		// the zero-box parking node inside the Workbench container. DSH keeps
		// portalling into it so openTab(kind) / the compass guide remain live.
		const canvas = this.getRightbarCanvas();
		const parking = this.ensureRightbarParking();
		if (canvas.parentElement !== parking) {
			parking.append(canvas);
		}
		this._onDidChangeCanvases.fire();
		this.themeBridge.notify();
	}

	getSurfaceHost(): HTMLElement {
		return this.ensureSurfaceHost();
	}

	mountSurfaceHost(parent: HTMLElement): void {
		const host = this.ensureSurfaceHost();
		if (host.parentElement !== parent) {
			parent.append(host);
		}
		// A real container: the frame's own ResizeObserver measures this box.
		host.style.width = '';
		host.style.height = '';
		host.style.visibility = '';
		host.style.pointerEvents = '';
		this.startBoot();
		this.themeBridge.notify();
		this.refreshBlocks();
	}

	/** Publish official `[data-slot]` names found anywhere under the host tree. */
	private refreshBlocks(): void {
		const host = this.host;
		if (!host) {
			return;
		}
		const names = new Set<string>();
		const roots: ParentNode[] = [host];
		if (this.canvasBridge.rightbar) {
			roots.push(this.canvasBridge.rightbar);
		}
		for (const root of roots) {
			for (const node of root.querySelectorAll<HTMLElement>('[data-slot]')) {
				const name = node.dataset.slot;
				if (name) {
					names.add(name);
				}
			}
		}
		this.blockBridge.setNames([...names]);
	}

	private startBlockObserver(host: HTMLElement): void {
		if (this.blockObserver) {
			return;
		}
		this.blockObserver = new MutationObserver(() => this.refreshBlocks());
		this.blockObserver.observe(host, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-slot'] });
		if (this.canvasBridge.rightbar) {
			this.blockObserver.observe(this.canvasBridge.rightbar, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-slot'] });
		}
		this._register(toDisposable(() => {
			this.blockObserver?.disconnect();
			this.blockObserver = undefined;
		}));
	}

	findDocumentPortal(filter: (portal: HTMLElement) => boolean): HTMLElement | undefined {
		const search = (root: ParentNode): HTMLElement | undefined => {
			for (const node of root.querySelectorAll<HTMLElement>('[data-document-portal]')) {
				if (filter(node)) {
					return node;
				}
			}
			return undefined;
		};
		const onBody = search(document.body);
		if (onBody) {
			return onBody;
		}
		if (this.floatingPortal) {
			const onFloating = search(this.floatingPortal);
			if (onFloating) {
				return onFloating;
			}
		}
		// Also search under adopted portal hosts (already reparented off body).
		for (const host of document.querySelectorAll<HTMLElement>(`[${DSH_PORTAL_ADOPTED_ATTR}]`)) {
			for (const node of host.querySelectorAll<HTMLElement>('[data-document-portal]')) {
				if (filter(node)) {
					return node;
				}
			}
			if (host.matches('[data-document-portal]') && filter(host)) {
				return host;
			}
		}
		return undefined;
	}

	adoptPortal(portal: HTMLElement, target: HTMLElement): boolean {
		if (!portal.isConnected && portal.parentElement === null && !target.contains(portal)) {
			// Allow adopting a just-detached node still held by the caller.
		}
		if (!portal.isConnected && portal.parentElement !== null) {
			return false;
		}
		if (target.contains(portal)) {
			target.setAttribute(DSH_PORTAL_ADOPTED_ATTR, 'true');
			this.markThemeHost(target);
			this.themeBridge.notify();
			return true;
		}
		target.setAttribute(DSH_PORTAL_ADOPTED_ATTR, 'true');
		target.appendChild(portal);
		this.markThemeHost(target);
		this.themeBridge.notify();
		return true;
	}

	isPortalAdopted(portal: HTMLElement): boolean {
		return !!portal.closest(`[${DSH_PORTAL_ADOPTED_ATTR}]`);
	}

	/** Zero-box Workbench-container parking node for the always-registered rightbar canvas. */
	private ensureRightbarParking(): HTMLElement {
		if (!this.rightbarParking) {
			const parking = document.createElement('div');
			parking.className = 'dsh-rightbar-parking';
			parking.setAttribute('data-dsh-rightbar-park', 'true');
			parking.setAttribute('aria-hidden', 'true');
			parking.style.cssText = 'position:absolute;left:0;top:0;width:0;height:0;overflow:hidden;visibility:hidden;pointer-events:none;';
			const workbench = document.querySelector<HTMLElement>('.monaco-workbench') ?? document.body;
			workbench.append(parking);
			this.rightbarParking = parking;
			this._register(toDisposable(() => {
				this.rightbarParking?.remove();
				this.rightbarParking = undefined;
			}));
		}
		return this.rightbarParking;
	}

	private ensureSurfaceParking(): HTMLElement {
		if (!this.surfaceParking) {
			const parking = document.createElement('div');
			parking.className = 'dsh-surface-parking';
			parking.setAttribute('aria-hidden', 'true');
			parking.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;overflow:hidden;visibility:hidden;pointer-events:none;z-index:-1;';
			document.body.append(parking);
			this.surfaceParking = parking;
			this._register(toDisposable(() => {
				this.surfaceParking?.remove();
				this.surfaceParking = undefined;
			}));
		}
		return this.surfaceParking;
	}

	/**
	 * Create the single shell host if needed and park it until a ViewPane mounts
	 * it. The host subtree is observed so official `[data-slot]` names publish
	 * regardless of whether the AppFrame renders inline or via the rightbar portal.
	 */
	private ensureSurfaceHost(): HTMLElement {
		if (this.host === undefined) {
			const host = $('.dsh-surface-host');
			host.style.position = 'relative';
			host.style.overflow = 'hidden';
			this.host = host;
			// IDE-owned chrome/skeleton first — page is visible even before Host
			// assets or Mux come up (parts assembly / offline-friendly).
			this.ensureOfflineChrome();
			this.startBlockObserver(host);
			this.parkSurfaceHost();
			this.connectionService.attachHost(host);
		} else if (!this.host.isConnected) {
			this.parkSurfaceHost();
			this.connectionService.attachHost(this.host);
		}
		this.ensureOfflineChrome();
		this.themeBridge.notify();
		this.refreshBlocks();
		this.markThemeHost(this.host);
		return this.host;
	}

	parkSurfaceHost(): void {
		const host = this.host;
		if (!host) {
			return;
		}
		const parking = this.ensureSurfaceParking();
		if (host.parentElement !== parking) {
			parking.append(host);
		}
		// Zero-box parking: the host is not a layout root while no ViewPane shows
		// it. No fake geometry is handed to the DSH frame (WB-Q4).
		host.style.width = '';
		host.style.height = '';
		host.style.visibility = 'hidden';
		host.style.pointerEvents = 'none';
	}

	private startBoot(): void {
		if (this.bootStarted || this.state.status === DshSurfaceStatus.Ready) {
			// `mountSurfaceHost` is called again whenever the ViewPane re-parents
			// the host while the surface is already Ready; booting again would
			// execute the whole DSH client bundle twice in the same document
			// (client-modules rejects duplicate factory registration).
			return;
		}
		this.bootStarted = true;
		this.setState({ status: DshSurfaceStatus.Booting });
		void this.runBoot();
	}

	private async runBoot(): Promise<void> {
		const doc = document;
		this.preexistingPluginStyles = new Set(doc.head.querySelectorAll('style[data-plugin]'));
		this.preexistingPortals = new Set(doc.body.querySelectorAll('[data-document-portal]'));
		this.connectionService.notifyConnecting(localize('dshSurface.connecting', '重新连接中'));

		try {
			const payload = await ipcRenderer.invoke(DSH_BOOT_CHANNEL) as IDshBootPayload;
			const host = this.requireHost();
			this.connectionService.attachHost(host);
			let softOffline: string | undefined;
			if (payload.shell === undefined) {
				throw new Error('dsh surface: Host boot payload did not publish shell assets');
			}
			// Offline chrome seeds a surface/#root for the connecting skeleton.
			// Native shell creates its own chrome — dispose the offline tree first
			// so the host never stacks two `.dsh-shell-surface` / `#root` nodes
			// (orphan roots leave Cordis fibers disposed and `__DSH_IDE__` gone).
			this.teardownChrome();
			const attachment = await mountDshNativeShell(host, payload, reason => {
				softOffline = reason instanceof Error ? reason.message : String(reason);
			}, state => {
				this.connectionService.notifyHostConnectionState(state);
			});
			if (this._store.isDisposed) {
				attachment.dispose();
				return;
			}
			this.bootAttachment = attachment;
			this.bindChrome(attachment.chrome);
			this.themeBridge.notify();
			this.settleBootOutcome(softOffline, attachment.bootFailed === true);
		} catch (error) {
			this.bootStarted = false;
			const message = error instanceof Error ? error.message : String(error);
			this.ensureOfflineChrome();
			this.settleBootOutcome(message, !hasDshProductChromeBlocks(this.listBlocks()));
		}
	}

	/**
	 * bootFailed → always Error (no Ready+skeleton papering).
	 * softOffline with a mounted shell → Ready surface + disconnected status chrome.
	 */
	private settleBootOutcome(softOffline: string | undefined, bootFailed: boolean): void {
		this.ensureOfflineChrome();
		this.bootStarted = false;
		const decision = decideDshSurfaceBootOutcome(
			softOffline,
			bootFailed,
			localize('dshSurface.shellBootFailed', 'DSH 前端未能加载，请重试'),
		);
		// IDE-DEF-26: project folders[0] onto the bridge *before* Ready→warmAttachReady,
		// so ensureEditableSession sees a real path on the first open attempt.
		this.pushWorkspace();
		this.setState(dshSurfaceStateFromBootDecision(decision));
		if (decision.kind === 'ready' && decision.softOffline !== undefined) {
			this.connectionService.notifyDisconnected(decision.softOffline);
		}
	}

	/** Always keep an IDE-owned shell skeleton so disconnect ≠ blank page. */
	private ensureOfflineChrome(): void {
		if (this.chrome || this.bootStarted) {
			// While the native shell is loading, `runBoot` owns the chrome tree
			// (it tears the offline skeleton down before mounting the official
			// one). Re-creating an offline chrome here would stack a second
			// `.dsh-shell-surface` / `#root` and double-execute the boot manifest
			// (duplicate client-modules factory registration).
			return;
		}
		const host = this.host;
		if (!host) {
			return;
		}
		try {
			this.bindChrome(createDshShellChrome(host));
		} catch {
			// ensureBooted()/canvas mount will retry once host exists.
		}
	}

	private bindChrome(chrome: IDshShellChrome | undefined): void {
		this.chromeBlocksListener?.dispose();
		this.chromeBlocksListener = undefined;
		if (this.chrome !== undefined && this.chrome !== chrome) {
			try {
				this.chrome.dispose();
			} catch {
				/* previous chrome may already be torn down with the host */
			}
		}
		this.chrome = chrome;
		if (!chrome) {
			return;
		}
		this.chromeBlocksListener = chrome.onDidChangeBlocks(blocks => {
			this._onDidChangeBlocks.fire(blocks);
			this.connectionService.notifyBlocks(blocks);
		});
		this._register(toDisposable(() => this.chromeBlocksListener?.dispose()));
		this.refreshBlocks();
	}

	private requireHost(): HTMLElement {
		if (this.host === undefined) {
			throw new Error('dsh surface: ensureBooted() has not created the host node yet');
		}
		return this.host;
	}

	/**
	 * Project workbench folders[0] as this window's DSH workspace identity
	 * (default session cwd / sidebar scope). Not a filesystem jail — absolute
	 * @/read outside the folder remains allowed on the capability path.
	 *
	 * G16: the Host bridge may install a beat after `settleBootOutcome`. When
	 * `setWorkspace` is missing, short-poll like {@link warmAttachReady} so a
	 * folder that never changes again still reaches `getWorkspace() === folders[0]`.
	 */
	private pushWorkspace(): void {
		this.workspacePush?.dispose();
		this.workspacePush = undefined;
		const tryPush = (): boolean => {
			const api = getDshClientBridge();
			if (api === undefined || typeof api.setWorkspace !== 'function') {
				return false;
			}
			const folder = this.workspaceService.getWorkspace().folders[0];
			if (folder === undefined) {
				// Contract §0.1: an empty workbench clears the window's DSH identity.
				// Keep the clear path here (not only in the client API) so a folder close
				// cannot leave a stale workspace on the bridge. probe-attach-p1-gaps pins it.
				api.setWorkspace('');
				return true;
			}
			const path = folder.uri.fsPath;
			// Skip no-op pushes once the bridge already holds this folder.
			if (typeof api.getWorkspace === 'function' && api.getWorkspace() === path) {
				return true;
			}
			api.setWorkspace(path);
			return true;
		};
		if (tryPush()) {
			return;
		}
		const started = Date.now();
		const handle = mainWindow.setInterval(() => {
			if (tryPush() || Date.now() - started > 15_000 || this._store.isDisposed) {
				mainWindow.clearInterval(handle);
				if (this.workspacePush !== undefined) {
					this.workspacePush = undefined;
				}
			}
		}, 200);
		this.workspacePush = this._register(toDisposable(() => mainWindow.clearInterval(handle)));
	}

	retry(): void {
		if (this._store.isDisposed || this.bootStarted) {
			return;
		}
		this.teardownChrome();
		this.bootAttachment?.dispose();
		this.bootAttachment = undefined;
		// Re-seat skeleton immediately so retry does not flash an empty pane.
		this.ensureOfflineChrome();
		this.setState({ status: DshSurfaceStatus.Booting, message: localize('dshSurface.connecting', '重新连接中') });
		this.startBoot();
	}

	open(): void {
		if (this._store.isDisposed || this.launching || this.bootStarted || this.state.status === DshSurfaceStatus.Ready) {
			return;
		}
		this.ensureOfflineChrome();
		this.setState({ status: DshSurfaceStatus.Booting, message: localize('dshSurface.startingDsh', '重新连接中') });
		const folder = this.workspaceService.getWorkspace().folders[0]?.uri.fsPath;
		this.launching = true;
		let launch: Promise<unknown>;
		try {
			launch = ipcRenderer.invoke(DSH_LAUNCH_CHANNEL, folder ?? null);
		} catch (error) {
			this.launching = false;
			this.failLaunch(error);
			return;
		}
		void launch
			.then(result => {
				this.launching = false;
				if (this._store.isDisposed || this.state.status === DshSurfaceStatus.Ready) {
					return;
				}
				const launchResult = result as { ok?: boolean; error?: string } | undefined;
				if (launchResult?.ok === false) {
					this.failLaunch(launchResult.error ?? localize('dshSurface.unknownError', 'Unknown error'));
					return;
				}
				this.startBoot();
			})
			.catch(error => {
				this.launching = false;
				this.failLaunch(error);
			});
	}

	private failLaunch(error: unknown): void {
		if (this._store.isDisposed || this.state.status === DshSurfaceStatus.Ready) {
			return;
		}
		this.bootStarted = false;
		this.ensureOfflineChrome();
		const message = localize('dshSurface.launchFailedWithReason', 'Could not start DSH: {0}', error instanceof Error ? error.message : String(error));
		this.setState({ status: DshSurfaceStatus.Error, message });
	}

	/**
	 * Theme-bearing mount for floating React portals. Lives on `document.body`
	 * so CSS-anchor / fixed menus escape canvas containment, but still
	 * receives ThemePresenter tokens (unlike bare body).
	 */
	private ensureFloatingPortal(): HTMLElement {
		if (!this.floatingPortal) {
			const host = document.createElement('div');
			host.setAttribute(DSH_FLOATING_PORTAL_ATTR, '');
			// Zero box: fixed/anchor-positioned children use the viewport.
			// pointer-events none on the host; children re-enable hit testing.
			host.style.cssText = 'position:absolute;left:0;top:0;width:0;height:0;margin:0;padding:0;border:0;overflow:visible;z-index:2147483000;pointer-events:none;';
			document.body.append(host);
			this.floatingPortal = host;
			this.markThemeHost(host);
			this._register(toDisposable(() => {
				this.unmarkThemeHost(host);
				this.floatingPortal?.remove();
				this.floatingPortal = undefined;
			}));
			this.themeBridge.notify();
		} else if (!this.floatingPortal.isConnected) {
			document.body.append(this.floatingPortal);
		}
		return this.floatingPortal;
	}

	/**
	 * IDE-DEF-04: third-party overlays that `createPortal(..., document.body)`
	 * cannot be reparented without fighting React's portal container. Instead,
	 * register matching body children as ThemePresenter roots (tokens on the
	 * overlay node; bare body stays unthemed).
	 */
	private isBodyThemeOrphanCandidate(node: Node): node is HTMLElement {
		if (!(node instanceof HTMLElement)) {
			return false;
		}
		if (node === this.floatingPortal || node === this.surfaceParking || node === this.host) {
			return false;
		}
		if (node.hasAttribute(DSH_FLOATING_PORTAL_ATTR)) {
			return false;
		}
		if (node.classList.contains('dsh-surface-parking') || node.classList.contains('dsh-surface-host')) {
			return false;
		}
		if (node.classList.contains('monaco-workbench') || node.id === 'workbench.main.container') {
			return false;
		}
		return node.hasAttribute('data-document-portal')
			|| node.classList.contains('dsham_modalRoot')
			|| node.classList.contains('dsham_sidebarCardRoot')
			|| node.classList.contains('dsham_moveSubmenu')
			|| node.querySelector(':scope > .dsham_modalDialog, :scope > .dsham_sidebarCard') !== null;
	}

	private startBodyThemeOrphanWatch(): void {
		const sync = (): void => {
			let changed = false;
			for (const child of Array.from(document.body.children)) {
				if (!this.isBodyThemeOrphanCandidate(child) || this.bodyThemeOrphans.has(child)) {
					continue;
				}
				this.bodyThemeOrphans.add(child);
				child.setAttribute(DSH_BODY_THEME_ORPHAN_ATTR, '');
				this.markThemeHost(child);
				changed = true;
			}
			for (const node of [...this.bodyThemeOrphans]) {
				if (node.isConnected && node.parentElement === document.body) {
					continue;
				}
				this.bodyThemeOrphans.delete(node);
				node.removeAttribute(DSH_BODY_THEME_ORPHAN_ATTR);
				this.unmarkThemeHost(node);
				changed = true;
			}
			if (changed) {
				this.themeBridge.notify();
			}
		};
		const observer = new MutationObserver(sync);
		observer.observe(document.body, { childList: true });
		this._register(toDisposable(() => {
			observer.disconnect();
			for (const node of this.bodyThemeOrphans) {
				node.removeAttribute(DSH_BODY_THEME_ORPHAN_ATTR);
				this.unmarkThemeHost(node);
			}
			this.bodyThemeOrphans.clear();
		}));
		sync();
	}

	private collectThemeRoots(): HTMLElement[] {
		// Single source: the registration set owned exclusively by markThemeHost/unmarkThemeHost
		// (same stamp also drives DSH_THEME_HOST_SELECTOR). Read-only view for the theme bridge.
		return [...this.themeHosts];
	}

	private teardownChrome(): void {
		this.chromeBlocksListener?.dispose();
		this.chromeBlocksListener = undefined;
		if (this.chrome !== undefined) {
			try {
				this.chrome.dispose();
			} catch {
				/* ignore dispose races during boot/retry */
			}
		}
		this.chrome = undefined;
		this.themeBridge.notify();
	}

	private setState(state: IDshSurfaceState): void {
		if (this._store.isDisposed) {
			return;
		}
		this._state = state;
		if (state.status === DshSurfaceStatus.Ready) {
			// SurfaceBooted only — MuxLive comes from Host ConnectionHandle / mux probe.
			this.connectionService.notifySurfaceBooted();
			// Wave3: warm attach path so first Chip/Quote does not pay cold ensureAttachReady.
			this.warmAttachReady();
		} else if (state.status === DshSurfaceStatus.Booting) {
			this.connectionService.notifyConnecting(state.message);
		} else {
			this.attachWarmth?.dispose();
			this.attachWarmth = undefined;
			this.workspacePush?.dispose();
			this.workspacePush = undefined;
			this.connectionService.notifyDisconnected(
				state.message ?? localize('dshSurface.connectionError', '连接异常，刷新重试'),
			);
		}
		this._onDidChangeState.fire(state);
	}

	/**
	 * Fire-and-forget: open/create an editable Session as soon as the Host bridge exists.
	 * Bridge may install a beat after Ready — short-poll, then stop.
	 * Skip when the workbench has no folders[0]: warming must not open a foreign
	 * Host workspace (Desktop registry leftover) in an empty IDE window.
	 */
	private warmAttachReady(): void {
		this.attachWarmth?.dispose();
		this.attachWarmth = undefined;
		if (this.workspaceService.getWorkspace().folders[0] === undefined) {
			return;
		}
		const tryWarm = (): boolean => {
			const api = getDshClientBridge();
			if (api === undefined || typeof api.ensureAttachReady !== 'function') {
				return false;
			}
			void api.ensureAttachReady({ timeoutMs: 8000 }).catch(() => { /* warm is best-effort */ });
			return true;
		};
		if (tryWarm()) {
			return;
		}
		const started = Date.now();
		const handle = mainWindow.setInterval(() => {
			if (tryWarm() || Date.now() - started > 15_000 || this._store.isDisposed) {
				mainWindow.clearInterval(handle);
				if (this.attachWarmth !== undefined) {
					this.attachWarmth = undefined;
				}
			}
		}, 200);
		this.attachWarmth = this._register(toDisposable(() => mainWindow.clearInterval(handle)));
	}

	override dispose(): void {
		this.launching = false;
		this.attachWarmth?.dispose();
		this.attachWarmth = undefined;
		this.workspacePush?.dispose();
		this.workspacePush = undefined;
		this.teardownChrome();
		this.bootAttachment?.dispose();
		this.bootAttachment = undefined;
		// Host ShortcutsService dies with the surface; drop the invoke bridge.
		clearDshShortcutsRegistry();

		for (const style of Array.from(document.head.querySelectorAll('style[data-plugin]'))) {
			if (!this.preexistingPluginStyles.has(style)) {
				style.remove();
			}
		}
		const portalRoots: ParentNode[] = [document.body];
		if (this.floatingPortal) {
			portalRoots.push(this.floatingPortal);
		}
		for (const root of portalRoots) {
			for (const portal of Array.from(root.querySelectorAll('[data-document-portal]'))) {
				if (!this.preexistingPortals.has(portal)) {
					portal.remove();
				}
			}
		}

		this.host?.remove();
		this.host = undefined;
		this.rightbarCanvas?.remove();
		this.rightbarCanvas = undefined;
		this.surfaceParking?.remove();
		this.surfaceParking = undefined;
		for (const node of [...this.themeHosts]) {
			node.removeAttribute(DSH_THEME_HOST_ATTR);
		}
		this.themeHosts.clear();

		super.dispose();
	}
}
