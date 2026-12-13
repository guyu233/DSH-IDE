/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { $, append, clearNode } from '../../../../../base/browser/dom.js';
import { Orientation, Sash } from '../../../../../base/browser/ui/sash/sash.js';
import { Emitter, Event } from '../../../../../base/common/event.js';
import { DisposableStore, MutableDisposable } from '../../../../../base/common/lifecycle.js';
import { IConfigurationService } from '../../../../../platform/configuration/common/configuration.js';
import { IContextKeyService } from '../../../../../platform/contextkey/common/contextkey.js';
import { IContextMenuService } from '../../../../../platform/contextview/browser/contextView.js';
import { IHoverService } from '../../../../../platform/hover/browser/hover.js';
import { IInstantiationService } from '../../../../../platform/instantiation/common/instantiation.js';
import { IKeybindingService } from '../../../../../platform/keybinding/common/keybinding.js';
import { IOpenerService } from '../../../../../platform/opener/common/opener.js';
import { IStorageService, StorageScope, StorageTarget } from '../../../../../platform/storage/common/storage.js';
import { IThemeService } from '../../../../../platform/theme/common/themeService.js';
import { IViewDescriptorService } from '../../../../common/views.js';
import { IViewPaneOptions, ViewPane } from '../../../../browser/parts/views/viewPane.js';
import {
	DSH_CHAT_MIN_WIDTH,
	DSH_CHAT_MIN_HEIGHT,
	DSH_SIDEBAR_DEFAULT_WIDTH,
	DSH_SIDEBAR_SNAP_WIDTH,
	DSH_SIDE_BY_SIDE_MIN_WIDTH,
	DSH_SIDE_BY_SIDE_SHOW_WIDTH,
	computeDshSideBySideSidebarWidth,
} from '../../../../services/dshShell/common/dshSidebarLayout.js';
import { createDshBootSkeleton } from '../../../../services/dshShell/browser/dshShellChrome.js';
import {
	DSH_MAIN_SLOT,
	DSH_SIDEBAR_SLOT,
	DshSurfaceStatus,
	IDshSurfaceService,
} from '../../../../services/dshSurface/common/dshSurface.js';
import '../media/dshChatViewPane.css';

const SIDEBAR_WIDTH_STORAGE_KEY = 'dsh.chat.sessionsSidebarWidth';
const SIDEBAR_BORDER_WIDTH = 1;

/**
 * Single AuxBar Chat ViewPane (stock-aligned ownership).
 *
 * Hosts both CanvasHosts — compose `main` and `sidebar` — with an in-pane
 * sash. Official rightbar stays a separate editor/dock host.
 */
export class DshChatViewPane extends ViewPane {

	private split: HTMLElement | undefined;
	private mainColumn: HTMLElement | undefined;
	private sidebarColumn: HTMLElement | undefined;
	private mainCanvas: HTMLElement | undefined;
	private sidebarCanvas: HTMLElement | undefined;

	private lastDimensions: { height: number; width: number } | undefined;
	private layoutingBody = false;

	private sessionsVisible = false;
	private userHidden = false;
	private preferredSidebarWidth = DSH_SIDEBAR_DEFAULT_WIDTH;

	private readonly sashDisposables = this._register(new MutableDisposable<DisposableStore>());
	private sash: Sash | undefined;

	private readonly listeners = this._register(new DisposableStore());

	private readonly _onDidChangeSessionsSidebarVisibility = this._register(new Emitter<boolean>());
	readonly onDidChangeSessionsSidebarVisibility: Event<boolean> = this._onDidChangeSessionsSidebarVisibility.event;

	constructor(
		options: IViewPaneOptions,
		@IKeybindingService keybindingService: IKeybindingService,
		@IContextMenuService contextMenuService: IContextMenuService,
		@IConfigurationService configurationService: IConfigurationService,
		@IContextKeyService contextKeyService: IContextKeyService,
		@IViewDescriptorService viewDescriptorService: IViewDescriptorService,
		@IInstantiationService instantiationService: IInstantiationService,
		@IOpenerService openerService: IOpenerService,
		@IThemeService themeService: IThemeService,
		@IHoverService hoverService: IHoverService,
		@IDshSurfaceService private readonly dshSurfaceService: IDshSurfaceService,
		@IStorageService private readonly storageService: IStorageService,
	) {
		super(options, keybindingService, contextMenuService, configurationService, contextKeyService, viewDescriptorService, instantiationService, openerService, themeService, hoverService);
		// `minimumBodySize` is along the pane's layout axis: height in the vertical
		// AuxBar, width in a horizontal Panel. Use the height floor for the AuxBar
		// so the pane shrinks with its host instead of overflowing at short heights
		// (G14); the conversation width floor is enforced by `layoutSplit` and the
		// AuxBar width policy, not by the body minimum.
		this.minimumBodySize = this.orientation === Orientation.VERTICAL ? DSH_CHAT_MIN_HEIGHT : DSH_CHAT_MIN_WIDTH;
		const stored = this.storageService.getNumber(SIDEBAR_WIDTH_STORAGE_KEY, StorageScope.PROFILE, DSH_SIDEBAR_DEFAULT_WIDTH);
		this.preferredSidebarWidth = Math.max(DSH_SIDEBAR_DEFAULT_WIDTH / 2, stored);
	}

	isSessionsSidebarVisible(): boolean {
		return this.sessionsVisible;
	}

	toggleSessionsSidebar(): void {
		this.setSessionsSidebarVisible(!this.sessionsVisible);
	}

	/**
	 * Show/hide the in-pane session column. When showing, the AuxBar may need
	 * a one-shot widen from the layout contribution — this method only owns
	 * column visibility inside the pane.
	 */
	setSessionsSidebarVisible(visible: boolean): void {
		if (visible) {
			this.userHidden = false;
			const width = this.lastDimensions?.width ?? 0;
			if (width > 0 && width < DSH_SIDE_BY_SIDE_MIN_WIDTH) {
				// Caller should widen AuxBar first; still mark intent so the
				// next layout that clears the band can show the column.
				this.sessionsVisible = true;
			} else {
				this.sessionsVisible = true;
			}
		} else {
			this.userHidden = true;
			this.sessionsVisible = false;
		}
		this.applySessionsVisibility();
		this.relayoutBody();
		this._onDidChangeSessionsSidebarVisibility.fire(this.sessionsVisible);
	}

	/** Used when AuxBar grew enough and the user did not hide the sidebar. */
	revealSessionsSidebarIfAllowed(): void {
		if (this.userHidden || this.sessionsVisible) {
			return;
		}
		const width = this.lastDimensions?.width ?? 0;
		if (width < DSH_SIDE_BY_SIDE_SHOW_WIDTH) {
			return;
		}
		this.sessionsVisible = true;
		this.applySessionsVisibility();
		this.relayoutBody();
		this._onDidChangeSessionsSidebarVisibility.fire(true);
	}

	/**
	 * AuxBar sash / window resize may outrun ViewPane's layout pass — keep the
	 * in-pane columns in sync with the measured host width.
	 */
	syncToHostWidth(width: number): void {
		if (width <= 0) {
			return;
		}
		const height = this.lastDimensions?.height ?? this.split?.clientHeight ?? 0;
		this.lastDimensions = { height, width };
		this.layoutSplit(height, width);
	}

	wasSessionsSidebarUserHidden(): boolean {
		return this.userHidden;
	}

	protected override renderBody(parent: HTMLElement): void {
		super.renderBody(parent);

		clearNode(parent);
		parent.classList.add('chat-viewpane', 'dsh-hosted', 'dsh-compose', 'dsh-canvas-host');

		const split = this.split = append(parent, $('.dsh-chat-split'));
		const mainColumn = this.mainColumn = append(split, $('.dsh-chat-main-column'));
		const sidebarColumn = this.sidebarColumn = append(split, $('.dsh-chat-sidebar-column'));

		const mainCanvas = this.mainCanvas = this.dshSurfaceService.getMainCanvas();
		const sidebarCanvas = this.sidebarCanvas = this.dshSurfaceService.getSidebarCanvas();
		append(mainColumn, mainCanvas);
		append(sidebarColumn, sidebarCanvas);

		void this.dshSurfaceService.ensureBooted();

		this.listeners.clear();
		this.listeners.add(this.dshSurfaceService.onDidChangeState(() => this.renderPlaceholders()));
		this.listeners.add(this.dshSurfaceService.onDidChangeBlocks(() => this.renderPlaceholders()));
		this.listeners.add(this.dshSurfaceService.onDidChangeCanvases(() => this.renderPlaceholders()));
		this.listeners.add(this.onDidChangeBodyVisibility(visible => {
			if (visible) {
				this.mountCanvases();
			}
		}));

		this.mountCanvases();
		this.renderPlaceholders();

		// Default: show sidebar when the pane is already wide enough.
		const initialWidth = parent.clientWidth;
		if (initialWidth >= DSH_SIDE_BY_SIDE_SHOW_WIDTH && !this.userHidden) {
			this.sessionsVisible = true;
		}
		this.applySessionsVisibility();
		this.ensureSash(split);
	}

	protected override layoutBody(height: number, width: number): void {
		if (this.layoutingBody) {
			return;
		}
		this.layoutingBody = true;
		try {
			super.layoutBody(height, width);
			this.lastDimensions = { height, width };
			this.layoutSplit(height, width);
		} finally {
			this.layoutingBody = false;
		}
	}

	private relayoutBody(): void {
		if (!this.lastDimensions) {
			return;
		}
		this.layoutBody(this.lastDimensions.height, this.lastDimensions.width);
	}

	private layoutSplit(height: number, width: number): void {
		const split = this.split;
		const mainColumn = this.mainColumn;
		const sidebarColumn = this.sidebarColumn;
		if (!split || !mainColumn || !sidebarColumn) {
			return;
		}

		// Auto policy: hide when too narrow; soft-show above hysteresis when allowed.
		if (this.sessionsVisible && width < DSH_SIDE_BY_SIDE_MIN_WIDTH) {
			this.sessionsVisible = false;
			this.applySessionsVisibility();
			this._onDidChangeSessionsSidebarVisibility.fire(false);
		} else if (!this.sessionsVisible && !this.userHidden && width >= DSH_SIDE_BY_SIDE_SHOW_WIDTH) {
			this.sessionsVisible = true;
			this.applySessionsVisibility();
			this._onDidChangeSessionsSidebarVisibility.fire(true);
		}

		if (!this.sessionsVisible || width < DSH_SIDE_BY_SIDE_MIN_WIDTH) {
			mainColumn.style.width = '100%';
			mainColumn.style.height = `${height}px`;
			sidebarColumn.style.width = '0';
			sidebarColumn.style.height = `${height}px`;
			this.sashDisposables.clear();
			this.sash = undefined;
			return;
		}

		const sidebarWidth = computeDshSideBySideSidebarWidth(width, this.preferredSidebarWidth);
		const mainWidth = Math.max(DSH_CHAT_MIN_WIDTH, width - sidebarWidth - SIDEBAR_BORDER_WIDTH);

		mainColumn.style.width = `${mainWidth}px`;
		mainColumn.style.height = `${height}px`;
		sidebarColumn.style.width = `${sidebarWidth}px`;
		sidebarColumn.style.height = `${height}px`;

		this.ensureSash(split);
		this.sash?.layout();
	}

	private applySessionsVisibility(): void {
		this.split?.classList.toggle('dsh-sessions-hidden', !this.sessionsVisible);
	}

	private ensureSash(container: HTMLElement): void {
		if (this.sash || !this.sessionsVisible) {
			return;
		}
		const disposables = this.sashDisposables.value = new DisposableStore();
		const sash = this.sash = disposables.add(new Sash(container, {
			getVerticalSashLeft: () => {
				const width = this.lastDimensions?.width ?? container.clientWidth;
				const sidebarWidth = computeDshSideBySideSidebarWidth(width, this.preferredSidebarWidth);
				return Math.max(0, width - sidebarWidth - SIDEBAR_BORDER_WIDTH);
			}
		}, { orientation: Orientation.VERTICAL }));

		let sashStartWidth: number | undefined;
		disposables.add(sash.onDidStart(() => {
			sashStartWidth = this.preferredSidebarWidth;
			this.split?.classList.add('dsh-sash-dragging');
		}));
		disposables.add(sash.onDidEnd(() => {
			sashStartWidth = undefined;
			this.split?.classList.remove('dsh-sash-dragging');
		}));
		disposables.add(sash.onDidChange(e => {
			if (sashStartWidth === undefined || !this.lastDimensions) {
				return;
			}
			// Sidebar is on the right: drag left (negative delta on currentX-startX from left edge)
			// increases sidebar when currentX moves left of the sash start.
			const delta = e.startX - e.currentX;
			const newWidth = sashStartWidth + delta;

			if (newWidth < DSH_SIDEBAR_SNAP_WIDTH) {
				// Defer: disposing the sash from inside onDidChange is unsafe.
				void Promise.resolve().then(() => {
					this.userHidden = true;
					this.sessionsVisible = false;
					this.applySessionsVisibility();
					this.relayoutBody();
					this._onDidChangeSessionsSidebarVisibility.fire(false);
				});
				return;
			}

			this.preferredSidebarWidth = computeDshSideBySideSidebarWidth(this.lastDimensions.width, newWidth);
			this.storageService.store(SIDEBAR_WIDTH_STORAGE_KEY, this.preferredSidebarWidth, StorageScope.PROFILE, StorageTarget.USER);
			this.layoutSplit(this.lastDimensions.height, this.lastDimensions.width);
		}));
		disposables.add(sash.onDidReset(() => {
			this.preferredSidebarWidth = DSH_SIDEBAR_DEFAULT_WIDTH;
			this.storageService.store(SIDEBAR_WIDTH_STORAGE_KEY, this.preferredSidebarWidth, StorageScope.PROFILE, StorageTarget.USER);
			this.relayoutBody();
		}));
	}

	private mountCanvases(): void {
		if (this.mainCanvas) {
			this.dshSurfaceService.mountMainCanvas(this.mainCanvas);
		}
		if (this.sidebarCanvas) {
			this.dshSurfaceService.mountSidebarCanvas(this.sidebarCanvas);
		}
		this.renderPlaceholders();
	}

	private renderPlaceholders(): void {
		this.renderPlaceholder(this.mainCanvas, DSH_MAIN_SLOT, 'main', 'dsh-main-placeholder');
		this.renderPlaceholder(this.sidebarCanvas, DSH_SIDEBAR_SLOT, 'sidebar', 'dsh-sidebar-placeholder');
	}

	private renderPlaceholder(
		host: HTMLElement | undefined,
		slot: string,
		skeleton: 'main' | 'sidebar',
		className: string,
	): void {
		if (!host) {
			return;
		}
		host.querySelector(`.${className}`)?.remove();
		if (this.dshSurfaceService.getBlock(slot)) {
			return;
		}
		const status = this.dshSurfaceService.state.status;
		if (status === DshSurfaceStatus.Error) {
			const placeholder = append(host, $(`.${className}`));
			placeholder.style.cssText = 'position:relative;flex:1 1 auto;min-height:0;width:100%;height:100%;overflow:hidden;display:flex;align-items:center;justify-content:center;opacity:0.55;font-size:12px;';
			placeholder.textContent = this.dshSurfaceService.state.message ?? 'DSH';
			return;
		}
		const placeholder = append(host, $(`.${className}`));
		placeholder.style.cssText = 'position:relative;flex:1 1 auto;min-height:0;width:100%;height:100%;overflow:hidden;';
		append(placeholder, createDshBootSkeleton(host.ownerDocument, skeleton, { flow: true }));
	}

	override dispose(): void {
		this.listeners.clear();
		this.sashDisposables.clear();
		this.sash = undefined;
		this.dshSurfaceService.parkMainCanvas();
		this.dshSurfaceService.parkSidebarCanvas();
		this.split = undefined;
		this.mainColumn = undefined;
		this.sidebarColumn = undefined;
		this.mainCanvas = undefined;
		this.sidebarCanvas = undefined;
		super.dispose();
	}
}

/** Narrow helper for commands / layout bridge without importing ViewPane guts. */
export function asDshChatViewPane(view: unknown): DshChatViewPane | undefined {
	return view instanceof DshChatViewPane ? view : undefined;
}
