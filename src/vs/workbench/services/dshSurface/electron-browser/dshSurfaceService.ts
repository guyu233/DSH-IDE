/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { $ } from '../../../../base/browser/dom.js';
import { Emitter } from '../../../../base/common/event.js';
import { Disposable, IDisposable, toDisposable } from '../../../../base/common/lifecycle.js';
import { ipcRenderer } from '../../../../base/parts/sandbox/electron-browser/globals.js';
import { DSH_BOOT_CHANNEL, DSH_ENDPOINT_CHANNEL, DSH_LAUNCH_CHANNEL, type IDshBootPayload } from '../../../../platform/dsh/common/dshProtocol.js';
import { IWorkspaceContextService } from '../../../../platform/workspace/common/workspace.js';
import { localize } from '../../../../nls.js';
import { IDshConnectionService } from '../../dshConnection/common/dshConnection.js';
import { getDshClientBridge } from '../common/dshClientBridge.js';
import { DSH_PORTAL_ADOPTED_ATTR, DshSurfaceStatus, IDshSurfaceService, IDshSurfaceState } from '../common/dshSurface.js';
import { createDshCanvasBridge, installDshCanvasBridge, type IDshCanvasBridge } from '../common/dshCanvasBridge.js';
import { clearDshShortcutsRegistry } from '../../dshShell/common/dshShortcutInvoke.js';
import { type IDshShellAttachment } from '../../dshShell/electron-browser/dshTrustedTypes.js';
import { installCanvasLayoutPolicy, type IDshLayoutPolicy } from '../../dshShell/electron-browser/dshLayoutPolicy.js';
import { mountDshNativeShell } from '../../dshShell/electron-browser/dshNativeShell.js';
import { createDshShellChrome, type IDshShellChrome } from '../../dshShell/electron-browser/dshShellChrome.js';

/**
 * Window-level DSH frontend runtime (ModuleLoader / Cordis / slots / React).
 *
 * Product panes register canvases; they do not own document globals or boot.
 * SlotHost DOM-steal (adopt/park/release) was removed — CanvasHost + portals only.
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

	/** Live shell host (`.dsh-surface-host`), parked until canvases / attach need it. */
	private host: HTMLElement | undefined;
	/** Hidden workbench-owned node that keeps the shell alive when no pane is attached. */
	private surfaceParking: HTMLElement | undefined;
	private chrome: IDshShellChrome | undefined;
	private chromeBlocksListener: IDisposable | undefined;
	private layoutPolicy: IDshLayoutPolicy | undefined;
	private bootAttachment: IDshShellAttachment | undefined;
	private bootStarted = false;
	private readonly canvasBridge: IDshCanvasBridge;

	private preexistingPluginStyles = new Set<Element>();
	private preexistingPortals = new Set<Element>();
	private bodyBackgroundColor = '';
	private bodyBackgroundImage = '';

	constructor(
		@IWorkspaceContextService private readonly workspaceService: IWorkspaceContextService,
		@IDshConnectionService private readonly connectionService: IDshConnectionService,
	) {
		super();
		this.canvasBridge = createDshCanvasBridge();
		installDshCanvasBridge(this.canvasBridge);
		this._register(toDisposable(() => {
			const g = globalThis as Record<string, unknown>;
			if (g.__DSH_IDE_CANVAS__ === this.canvasBridge) {
				delete g.__DSH_IDE_CANVAS__;
			}
		}));
		this._register(this.workspaceService.onDidChangeWorkspaceFolders(() => this.pushWorkspace()));
		this.connectionService.bindSurfaceActions({
			retry: () => this.retry(),
			open: () => this.open(),
		});
		// Door reachability: drop Ready → Error when the door dies; retry when it returns.
		const onEndpoint = (_event: unknown, ...args: unknown[]) => {
			const payload = args[0] as { reachable?: boolean } | undefined;
			if (payload?.reachable === false && this.state.status === DshSurfaceStatus.Ready) {
				this.bootStarted = false;
				this.setState({
					status: DshSurfaceStatus.Error,
					message: localize('dshSurface.connectionError', '连接异常，刷新重试'),
				});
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
		return this.chrome?.listBlocks() ?? [];
	}

	getBlock(slot: string): HTMLElement | undefined {
		const canvas = slot === 'main' ? this.canvasBridge.main : slot === 'sidebar' ? this.canvasBridge.sidebar : undefined;
		if (canvas) {
			const inCanvas = canvas.querySelector<HTMLElement>(`[data-slot="${CSS.escape(slot)}"]`);
			if (inCanvas) {
				return inCanvas;
			}
		}
		return this.chrome?.getBlock(slot);
	}

	mountMainCanvas(container: HTMLElement): void {
		this.ensureSurfaceHost();
		this.startBoot();
		this.canvasBridge.setMain(container);
		this.chrome?.observeCanvas(container);
		this._onDidChangeCanvases.fire();
		this._onDidChangeBlocks.fire(this.listBlocks());
	}

	unmountMainCanvas(container?: HTMLElement): void {
		if (container && this.canvasBridge.main !== container) {
			return;
		}
		this.canvasBridge.setMain(undefined);
		this._onDidChangeCanvases.fire();
		this._onDidChangeBlocks.fire(this.listBlocks());
	}

	mountSidebarCanvas(container: HTMLElement): void {
		this.ensureSurfaceHost();
		this.startBoot();
		this.canvasBridge.setSidebar(container);
		this.chrome?.observeCanvas(container);
		this._onDidChangeCanvases.fire();
		this._onDidChangeBlocks.fire(this.listBlocks());
	}

	unmountSidebarCanvas(container?: HTMLElement): void {
		if (container && this.canvasBridge.sidebar !== container) {
			return;
		}
		this.canvasBridge.setSidebar(undefined);
		this._onDidChangeCanvases.fire();
		this._onDidChangeBlocks.fire(this.listBlocks());
	}

	findDocumentPortal(filter: (portal: HTMLElement) => boolean): HTMLElement | undefined {
		for (const node of document.body.querySelectorAll<HTMLElement>('[data-document-portal]')) {
			if (filter(node)) {
				return node;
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
			return true;
		}
		target.setAttribute(DSH_PORTAL_ADOPTED_ATTR, 'true');
		target.appendChild(portal);
		return true;
	}

	isPortalAdopted(portal: HTMLElement): boolean {
		return !!portal.closest(`[${DSH_PORTAL_ADOPTED_ATTR}]`);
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
	 * Create the shell host if needed and keep it under surface parking.
	 * Product UI portals into ViewPane canvases; this host stays parked.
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
			this.parkSurfaceHost();
			this.connectionService.attachHost(host);
		} else if (!this.host.isConnected) {
			this.parkSurfaceHost();
			this.connectionService.attachHost(this.host);
		}
		this.ensureOfflineChrome();
		return this.host;
	}

	private parkSurfaceHost(): void {
		const host = this.host;
		if (!host) {
			return;
		}
		const parking = this.ensureSurfaceParking();
		if (host.parentElement !== parking) {
			parking.append(host);
		}
		// Keep a minimal box so AppFrame can still mount slots while parked.
		host.style.width = '1024px';
		host.style.height = '768px';
		host.style.visibility = 'hidden';
		host.style.pointerEvents = 'none';
	}

	private startBoot(): void {
		if (this.bootStarted) {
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
		this.bodyBackgroundColor = doc.body.style.backgroundColor;
		this.bodyBackgroundImage = doc.body.style.backgroundImage;
		this.connectionService.notifyConnecting(localize('dshSurface.connecting', '重新连接中'));

		try {
			const payload = await ipcRenderer.invoke(DSH_BOOT_CHANNEL) as IDshBootPayload;
			const host = this.requireHost();
			this.connectionService.attachHost(host);
			let softOffline: string | undefined;
			if (payload.shell === undefined) {
				throw new Error('dsh surface: Host boot payload did not publish shell assets');
			}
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
			this.layoutPolicy?.dispose();
			this.layoutPolicy = installCanvasLayoutPolicy(host);
			if (softOffline !== undefined) {
				// Assets/connection soft-failed: keep chrome + skeleton visible;
				// never blank the ViewPane waiting for Mux.
				this.ensureOfflineChrome();
				this.bootStarted = false;
				this.setState({ status: DshSurfaceStatus.Error, message: softOffline });
				return;
			}

			this.setState({ status: DshSurfaceStatus.Ready });
			this.pushWorkspace();
		} catch (error) {
			this.bootStarted = false;
			const message = error instanceof Error ? error.message : String(error);
			this.ensureOfflineChrome();
			this.setState({ status: DshSurfaceStatus.Error, message });
		}
	}

	/** Always keep an IDE-owned shell skeleton so disconnect ≠ blank page. */
	private ensureOfflineChrome(): void {
		if (this.chrome) {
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
		this.chrome = chrome;
		if (!chrome) {
			return;
		}
		this.chromeBlocksListener = chrome.onDidChangeBlocks(blocks => {
			this._onDidChangeBlocks.fire(blocks);
			this.connectionService.notifyBlocks(blocks);
		});
		this._register(toDisposable(() => this.chromeBlocksListener?.dispose()));
		const blocks = chrome.listBlocks();
		this._onDidChangeBlocks.fire(blocks);
		this.connectionService.notifyBlocks(blocks);
	}

	private requireHost(): HTMLElement {
		if (this.host === undefined) {
			throw new Error('dsh surface: ensureBooted() has not created the host node yet');
		}
		return this.host;
	}

	private pushWorkspace(): void {
		const api = getDshClientBridge();
		if (api === undefined || typeof api.setWorkspace !== 'function') {
			return;
		}
		const folder = this.workspaceService.getWorkspace().folders[0];
		if (folder === undefined) {
			return;
		}
		const path = folder.uri.fsPath;
		// Skip no-op pushes once the bridge already holds this folder.
		if (typeof api.getWorkspace === 'function' && api.getWorkspace() === path) {
			return;
		}
		api.setWorkspace(path);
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
		if (this._store.isDisposed || this.state.status === DshSurfaceStatus.Ready) {
			return;
		}
		this.ensureOfflineChrome();
		this.setState({ status: DshSurfaceStatus.Booting, message: localize('dshSurface.startingDsh', '重新连接中') });
		const folder = this.workspaceService.getWorkspace().folders[0]?.uri.fsPath;
		void ipcRenderer.invoke(DSH_LAUNCH_CHANNEL, folder ?? null)
			.then(result => {
				const launch = result as { ok?: boolean; error?: string } | undefined;
				if (launch?.ok === false) {
					this.bootStarted = false;
					this.ensureOfflineChrome();
					const message = localize('dshSurface.launchFailedWithReason', 'Could not start DSH: {0}', launch.error ?? localize('dshSurface.unknownError', 'Unknown error'));
					this.setState({ status: DshSurfaceStatus.Error, message });
					return;
				}
				setTimeout(() => this.retry(), 1500);
			})
			.catch(error => {
				this.bootStarted = false;
				this.ensureOfflineChrome();
				const message = localize('dshSurface.launchFailedWithReason', 'Could not start DSH: {0}', error instanceof Error ? error.message : String(error));
				this.setState({ status: DshSurfaceStatus.Error, message });
			});
	}

	private teardownChrome(): void {
		this.layoutPolicy?.dispose();
		this.layoutPolicy = undefined;
		this.chromeBlocksListener?.dispose();
		this.chromeBlocksListener = undefined;
		this.chrome = undefined;
	}

	private setState(state: IDshSurfaceState): void {
		if (this._store.isDisposed) {
			return;
		}
		this._state = state;
		if (state.status === DshSurfaceStatus.Ready) {
			// SurfaceBooted only — MuxLive comes from Host ConnectionHandle / mux probe.
			this.connectionService.notifySurfaceBooted();
		} else if (state.status === DshSurfaceStatus.Booting) {
			this.connectionService.notifyConnecting(state.message);
		} else {
			this.connectionService.notifyDisconnected(
				state.message ?? localize('dshSurface.connectionError', '连接异常，刷新重试'),
			);
		}
		this._onDidChangeState.fire(state);
	}

	override dispose(): void {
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
		for (const portal of Array.from(document.body.querySelectorAll('[data-document-portal]'))) {
			if (!this.preexistingPortals.has(portal)) {
				portal.remove();
			}
		}
		document.body.style.backgroundColor = this.bodyBackgroundColor;
		document.body.style.backgroundImage = this.bodyBackgroundImage;

		this.host?.remove();
		this.host = undefined;
		this.surfaceParking?.remove();
		this.surfaceParking = undefined;

		super.dispose();
	}
}
