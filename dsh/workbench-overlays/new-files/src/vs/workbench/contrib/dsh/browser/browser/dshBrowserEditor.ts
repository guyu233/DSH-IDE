/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import '../media/dshBrowserEditor.css';

import { $, append } from '../../../../../base/browser/dom.js';
import { CancellationToken } from '../../../../../base/common/cancellation.js';
import { Codicon } from '../../../../../base/common/codicons.js';
import { DisposableStore, toDisposable } from '../../../../../base/common/lifecycle.js';
import { IStorageService } from '../../../../../platform/storage/common/storage.js';
import { localize } from '../../../../../nls.js';
import { IContextKeyService } from '../../../../../platform/contextkey/common/contextkey.js';
import { IEditorOptions } from '../../../../../platform/editor/common/editor.js';
import { ITelemetryService } from '../../../../../platform/telemetry/common/telemetry.js';
import { IThemeService } from '../../../../../platform/theme/common/themeService.js';
import { ThemeIcon } from '../../../../../base/common/themables.js';
import { EditorPane } from '../../../../browser/parts/editor/editorPane.js';
import { IEditorOpenContext } from '../../../../common/editor.js';
import { EditorInput } from '../../../../common/editor/editorInput.js';
import { IEditorService } from '../../../../services/editor/common/editorService.js';
import { IWorkspaceContextService } from '../../../../../platform/workspace/common/workspace.js';
import { IEditorGroup } from '../../../../services/editor/common/editorGroupsService.js';
import { browserUrlKey, normalizeBrowserUrl } from '../../../../../platform/dsh/common/dshBrowserPolicy.js';
import { DshBrowserEditorInput } from './dshBrowserEditorInput.js';
import { DSH_BROWSER_EDITOR_ID, DSH_BROWSER_FOCUSED_CONTEXT_KEY, IDshBrowserBridgeReservation } from './dshBrowserIds.js';
import { registerDshBrowserPane } from './dshBrowserCommands.js';

interface IWebviewElement extends HTMLElement {
	src: string;
	partition: string;
	loadURL(url: string): Promise<void>;
	goBack(): Promise<void>;
	goForward(): Promise<void>;
	reload(): Promise<void>;
	stop(): void;
	getURL(): string;
	focus(): void;
}

/** One Workbench browser tab: one native `<webview>` guest and one lease. */
export class DshBrowserEditor extends EditorPane {

	static readonly ID = DSH_BROWSER_EDITOR_ID;

	private container: HTMLElement | undefined;
	private urlInput: HTMLInputElement | undefined;
	private content: HTMLElement | undefined;
	private overlay: HTMLElement | undefined;
	private overlayTitle: HTMLElement | undefined;
	private overlayDetail: HTMLElement | undefined;
	private retryButton: HTMLButtonElement | undefined;
	private reloadButton: HTMLButtonElement | undefined;
	private webview: IWebviewElement | undefined;
	private lease: string | undefined;
	private loading = false;
	private navigationKey: string | undefined;
	private readonly guestListeners = new DisposableStore();

	constructor(
		group: IEditorGroup,
		@ITelemetryService telemetryService: ITelemetryService,
		@IThemeService themeService: IThemeService,
		@IStorageService storageService: IStorageService,
		@IContextKeyService private readonly contextKeyService: IContextKeyService,
		@IWorkspaceContextService private readonly workspaceContextService: IWorkspaceContextService,
		@IEditorService private readonly editorService: IEditorService,
	) {
		super(DSH_BROWSER_EDITOR_ID, group, telemetryService, themeService, storageService);
		this._register(toDisposable(registerDshBrowserPane(this)));
	}

	protected createEditor(parent: HTMLElement): void {
		this.container = append(parent, $('.dsh-browser-editor'));
		const toolbar = append(this.container, $('.dsh-browser-toolbar'));
		this.appendTool(toolbar, Codicon.arrowLeft, localize('dshBrowser.back', 'Back'), () => this.back());
		this.appendTool(toolbar, Codicon.arrowRight, localize('dshBrowser.forward', 'Forward'), () => this.forward());
		this.reloadButton = this.appendTool(toolbar, Codicon.refresh, localize('dshBrowser.reload', 'Reload'), () => this.reload());
		this.urlInput = append(toolbar, $('input.dsh-browser-url-input')) as HTMLInputElement;
		this.urlInput.type = 'text';
		this.urlInput.spellcheck = false;
		this.urlInput.setAttribute('aria-label', localize('dshBrowser.address', 'Address'));
		this.urlInput.addEventListener('keydown', event => {
			if (event.key === 'Enter') {
				this.navigate(this.urlInput!.value);
			}
		});
		this.appendTool(toolbar, Codicon.linkExternal, localize('dshBrowser.openExternal', 'Open Externally'), () => this.openExternal());
		this.content = append(this.container, $('.dsh-browser-content'));
		this.overlay = append(this.content, $('.dsh-browser-overlay'));
		this.overlayTitle = append(this.overlay, $('div'));
		this.overlayDetail = append(this.overlay, $('.dsh-browser-overlay-detail'));
		this.retryButton = append(this.overlay, $('button.dsh-browser-retry')) as HTMLButtonElement;
		this.retryButton.textContent = localize('dshBrowser.retry', 'Retry');
		this.retryButton.addEventListener('click', () => this.reload());
		this.hideOverlay();
	}

	private appendTool(parent: HTMLElement, icon: ThemeIcon, label: string, run: () => void): HTMLButtonElement {
		const button = append(parent, $('button.dsh-browser-tool-button')) as HTMLButtonElement;
		button.type = 'button';
		button.title = label;
		button.setAttribute('aria-label', label);
		button.classList.add(...ThemeIcon.asClassNameArray(icon));
		button.addEventListener('click', run);
		return button;
	}

	override async setInput(input: EditorInput, options: IEditorOptions | undefined, context: IEditorOpenContext, token: CancellationToken): Promise<void> {
		await super.setInput(input, options, context, token);
		if (!(input instanceof DshBrowserEditorInput) || token.isCancellationRequested) {
			return;
		}
		this.updateUrlField(input.url);
		if (this.webview && this.lease) {
			if (this.navigationKey !== browserUrlKey(input.url)) {
				await this.navigate(input.url);
			}
			return;
		}
		await this.createGuest(input);
	}

	private async createGuest(input: DshBrowserEditorInput): Promise<void> {
		const bridge = window.__DSH_IDE_BROWSER__;
		if (!bridge || !this.content) {
			this.showOverlay(localize('dshBrowser.unavailable', 'Browser bridge unavailable'), localize('dshBrowser.unavailableDetail', 'The Workbench native browser bridge is not active.'));
			return;
		}
		const workspace = this.workspaceContextService.getWorkspace().folders[0]?.uri.toString() ?? 'default';
		let reservation: IDshBrowserBridgeReservation;
		try {
			reservation = await bridge.acquire(workspace);
		} catch (error) {
			this.showOverlay(localize('dshBrowser.acquireFailed', 'Browser could not start'), error instanceof Error ? error.message : String(error));
			return;
		}
		this.lease = reservation.lease;
		const webview = document.createElement('webview') as unknown as IWebviewElement;
		this.webview = webview;
		// TF-31: without allowpopups Electron blocks guest window.open() outright (returns null) and the
		// main-process setWindowOpenHandler -> DSH_BROWSER_OPEN_REQUESTED_CHANNEL -> new-tab chain never
		// fires (measured: null, no onOpenRequested; with the attribute: request arrives).
		// Popups stay safe: the main process allows only http(s) URLs and routes them to a new tab.
		webview.setAttribute('allowpopups', '');
		webview.partition = reservation.partition;
		webview.src = `about:blank#${reservation.lease}`;
		webview.style.width = '100%';
		webview.style.height = '100%';
		webview.style.border = '0';
		this.content.insertBefore(webview, this.overlay ?? null);
		this.registerGuestEvents(webview, bridge.onOpenRequested(request => {
			if (request.lease === this.lease) {
				void this.editorService.openEditor(new DshBrowserEditorInput(request.url), { pinned: true });
			}
		}));
		// Load the initial URL once only: `dom-ready` fires after EVERY navigation, so a persistent
		// listener here would call loadUrl() again on each load and start an endless reload loop
		// (measured: 680 dom-ready/did-navigate events in 6 s, overlay stuck on Navigation failed).
		webview.addEventListener('dom-ready', () => {
			if (input.url.length > 0) {
				void this.loadUrl(input.url);
			}
		}, { once: true });
	}

	private registerGuestEvents(webview: IWebviewElement, disposeOpenRequested: () => void): void {
		this.guestListeners.clear();
		this.guestListeners.add({ dispose: disposeOpenRequested });
		const on = (name: string, listener: EventListener) => {
			webview.addEventListener(name, listener);
			this.guestListeners.add({ dispose: () => webview.removeEventListener(name, listener) });
		};
		on('did-start-loading', () => this.setLoading(true));
		on('did-stop-loading', () => this.setLoading(false));
		// Electron <webview> events put their fields directly on the event object (measured: did-navigate has
		// `url`/`httpResponseCode`; there is no `detail`). Reading `event.detail?.url` silently produced
		// undefined, so the address bar, tab title and failure overlay never updated (TF-30).
		type WebviewEvent = Event & { title?: string; url?: string; errorCode?: number; errorDescription?: string; isMainFrame?: boolean };
		on('page-title-updated', event => {
			const title = (event as WebviewEvent).title;
			if (this.input instanceof DshBrowserEditorInput && title) {
				this.input.setTitle(title);
			}
		});
		// The guest boots on the inert `about:blank#<lease>` placeholder. Its did-navigate must NOT overwrite
		// the requested URL (input.url) — otherwise dom-ready loads the placeholder again and the real
		// target is lost (measured: fresh tabs stayed on about:blank#<lease> with the address bar blank-ish).
		const isLeasePlaceholder = (url: string): boolean => url.startsWith('about:blank#');
		on('did-navigate', event => {
			const url = (event as WebviewEvent).url;
			if (typeof url === 'string' && !isLeasePlaceholder(url)) {
				this.setCurrentUrl(url);
			}
		});
		on('did-navigate-in-page', event => {
			const url = (event as WebviewEvent).url;
			if (typeof url === 'string' && !isLeasePlaceholder(url)) {
				this.setCurrentUrl(url);
			}
		});
		on('did-fail-load', event => {
			const failure = event as WebviewEvent;
			if (failure.isMainFrame === false) {
				return;
			}
			this.setLoading(false);
			this.showOverlay(localize('dshBrowser.loadFailed', 'Page failed to load'), `${failure.errorCode ?? ''} ${failure.errorDescription ?? ''}`.trim());
		});
		on('render-process-gone', () => {
			this.setLoading(false);
			this.showOverlay(localize('dshBrowser.crashed', 'Page crashed'), localize('dshBrowser.crashedDetail', 'Reload to create a new guest.'));
		});
	}

	private setCurrentUrl(url: string): void {
		this.updateUrlField(url);
		if (this.input instanceof DshBrowserEditorInput) {
			this.input.setUrl(url);
		}
	}

	private updateUrlField(url: string): void {
		if (this.urlInput && this.urlInput.value !== url) {
			this.urlInput.value = url;
		}
		this.navigationKey = browserUrlKey(url);
	}

	private setLoading(loading: boolean): void {
		this.loading = loading;
		if (this.reloadButton) {
			this.reloadButton.classList.toggle('codicon-loading', loading);
			this.reloadButton.classList.toggle('codicon-refresh', !loading);
		}
	}

	private async loadUrl(url: string): Promise<void> {
		if (!this.webview) {
			return;
		}
		this.hideOverlay();
		this.setLoading(true);
		try {
			await this.webview.loadURL(url);
		} catch (error) {
			this.showOverlay(localize('dshBrowser.navigateFailed', 'Navigation failed'), error instanceof Error ? error.message : String(error));
		}
	}

	async navigate(value: string): Promise<void> {
		const url = normalizeBrowserUrl(value);
		if (!url) {
			this.showOverlay(localize('dshBrowser.invalidUrl', 'Enter an http or https URL'), value);
			return;
		}
		this.updateUrlField(url);
		this.setCurrentUrl(url);
		await this.loadUrl(url);
	}

	back(): void {
		void this.webview?.goBack();
	}

	forward(): void {
		void this.webview?.goForward();
	}

	reload(): void {
		if (this.loading) {
			this.webview?.stop();
			this.setLoading(false);
		} else {
			void this.webview?.reload();
		}
	}

	stop(): void {
		this.webview?.stop();
		this.setLoading(false);
	}

	focusUrlInput(): void {
		this.urlInput?.focus();
		this.urlInput?.select();
	}

	openExternal(): void {
		const url = this.input instanceof DshBrowserEditorInput ? this.input.url : this.urlInput?.value;
		if (url) {
			window.open(url, '_blank', 'noopener,noreferrer');
		}
	}

	private showOverlay(title: string, detail: string): void {
		if (!this.overlay || !this.overlayTitle || !this.overlayDetail || !this.retryButton) {
			return;
		}
		this.overlayTitle.textContent = title;
		this.overlayDetail.textContent = detail;
		this.retryButton.hidden = false;
		this.overlay.hidden = false;
	}

	private hideOverlay(): void {
		if (this.overlay) {
			this.overlay.hidden = true;
		}
	}

	override clearInput(): void {
		this.guestListeners.dispose();
		this.webview?.remove();
		this.webview = undefined;
		const lease = this.lease;
		this.lease = undefined;
		if (lease) {
			void window.__DSH_IDE_BROWSER__?.release(lease).catch(() => undefined);
		}
		super.clearInput();
	}

	override focus(): void {
		this.contextKeyService.createKey(DSH_BROWSER_FOCUSED_CONTEXT_KEY, true);
		if (this.input instanceof DshBrowserEditorInput && !this.input.url) {
			this.focusUrlInput();
		} else {
			this.webview?.focus();
		}
	}

	layout(dimension: { width: number; height: number }): void {
		if (this.container) {
			this.container.style.width = `${dimension.width}px`;
			this.container.style.height = `${dimension.height}px`;
		}
	}
}
