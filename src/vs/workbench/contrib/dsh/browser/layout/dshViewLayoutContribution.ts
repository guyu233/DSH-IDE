/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { Disposable } from '../../../../../base/common/lifecycle.js';
import { RunOnceScheduler } from '../../../../../base/common/async.js';
import { addDisposableListener, getActiveWindow } from '../../../../../base/browser/dom.js';
import { localize } from '../../../../../nls.js';
import { IWorkbenchContribution, registerWorkbenchContribution2, WorkbenchPhase } from '../../../../common/contributions.js';
import { IViewDescriptorService, ViewContainerLocation } from '../../../../common/views.js';
import { ChatViewContainerId, ChatViewId } from '../../../chat/browser/chat.js';
import { DshSidebarViewId } from '../hosts/dshViews.js';
import { IWorkbenchLayoutService, Parts } from '../../../../services/layout/browser/layoutService.js';
import { IEditorService } from '../../../../services/editor/common/editorService.js';
import { IViewsService } from '../../../../services/views/common/viewsService.js';
import { DshSurfaceStatus, IDshSurfaceService } from '../../../../services/dshSurface/common/dshSurface.js';
import {
	DSH_AVAILABLE_RESERVE,
	DSH_CHAT_MIN_WIDTH,
	DSH_SIDE_BY_SIDE_MIN_WIDTH,
	resolveDshSidebarLayout,
} from '../../../../services/dshShell/common/dshSidebarLayout.js';

/**
 * Dual-canvas spacing policy for the DSH ViewContainer (Auxiliary Bar):
 * - keep the container at least `DSH_CHAT_MIN_WIDTH` wide (a 159px chat column
 *   is a layout collapse, not a compact mode);
 * - below `SIDE_BY_SIDE_MIN_WIDTH` hide the chat sidebar so conversation gets the
 *   full width (official AppFrame uses a rail/drawer there; the dual-ViewPane
 *   shell simplifies that to hidden);
 * - above it show the sidebar at its default weight (~30%, official 280px),
 *   unless the user explicitly hid it.
 *
 * Ready signal = surface Ready/Error + canvases may mount; no SlotHost adopt priming.
 */
export class DshViewLayoutContribution extends Disposable implements IWorkbenchContribution {

	static readonly ID = 'workbench.contrib.dshViewLayout';

	/** User hid the sidebar while the container was wide enough. */
	private userHidden = false;
	/** Narrow window: chat and sidebar share the Auxiliary Bar one at a time. */
	private swapped = false;
	private applying = false;
	private viewsPrimed = false;
	private priming: Promise<void> | undefined;
	private readonly evaluateSoon: RunOnceScheduler;

	constructor(
		@IWorkbenchLayoutService private readonly layoutService: IWorkbenchLayoutService,
		@IViewDescriptorService private readonly viewDescriptorService: IViewDescriptorService,
		@IViewsService private readonly viewsService: IViewsService,
		@IDshSurfaceService private readonly dshSurfaceService: IDshSurfaceService,
		@IEditorService private readonly editorService: IEditorService,
	) {
		super();

		// 120ms: sash drag emits layout continuously; avoid toggling sidebar
		// visibility mid-drag more often than needed.
		this.evaluateSoon = this._register(new RunOnceScheduler(() => this.evaluate(), 120));

		this._register(this.layoutService.onDidLayoutMainContainer(() => this.evaluateSoon.schedule()));
		this._register(this.layoutService.onDidLayoutContainer(() => this.evaluateSoon.schedule()));
		this._register(this.layoutService.onDidChangePartVisibility(() => this.evaluateSoon.schedule()));
		this._register(this.dshSurfaceService.onDidChangeState(() => void this.ensureViewsThenEvaluate()));
		this._register(this.dshSurfaceService.onDidChangeCanvases(() => this.evaluateSoon.schedule()));
		this._register(this.dshSurfaceService.onDidChangeBlocks(() => this.evaluateSoon.schedule()));

		this.observeAuxiliaryBar();
		this.observeSidebarTrigger();

		const container = this.viewDescriptorService.getViewContainerById(ChatViewContainerId);
		if (container) {
			const model = this.viewDescriptorService.getViewContainerModel(container);
			this._register(model.onDidChangeActiveViewDescriptors(({ added, removed }) => {
				if (this.applying) {
					this.evaluateSoon.schedule();
					return;
				}
				if (removed.some(d => d.id === DshSidebarViewId)) {
					if (this.containerWidth() >= DSH_SIDE_BY_SIDE_MIN_WIDTH) {
						this.userHidden = true;
					}
				}
				if (added.some(d => d.id === DshSidebarViewId)) {
					this.userHidden = false;
				}
				this.evaluateSoon.schedule();
			}));
		}

		this._register(this.viewsService.onDidChangeViewVisibility(e => {
			if (e.id === DshSidebarViewId) {
				this.evaluateSoon.schedule();
			}
		}));

		queueMicrotask(() => void this.ensureViewsThenEvaluate());
	}

	private observeAuxiliaryBar(): void {
		const win = getActiveWindow();
		const part = this.layoutService.getContainer(win, Parts.AUXILIARYBAR_PART);
		if (!part || typeof ResizeObserver === 'undefined') {
			return;
		}
		const observer = new ResizeObserver(() => this.evaluateSoon.schedule());
		observer.observe(part);
		this._register({ dispose: () => observer.disconnect() });
	}

	/**
	 * The DSH header's right-panel toggle is repurposed as the conversation
	 * sidebar toggle: the right sidebar is not a product surface here, and the
	 * conversation sidebar needs one discoverable control in the header row.
	 */
	private observeSidebarTrigger(): void {
		const win = getActiveWindow();
		this._register(addDisposableListener(win, 'dsh-ide:toggle-sidebar-panel', () => this.toggleSidebarPanel()));
		this._register(addDisposableListener(win.document, 'click', event => {
			const target = event.target as HTMLElement | null;
			const collapse = target?.closest('[data-sidebar-toggle]');
			if (collapse === null || collapse === undefined) {
				return;
			}
			// DSH's own collapse button closes the conversation sidebar pane.
			event.preventDefault();
			event.stopPropagation();
			if (this.swapped) {
				this.swapToChat();
			} else {
				this.userHidden = true;
				this.setSidebarVisible(false);
			}
		}, true));
	}

	private relabelSidebarTrigger(): void {
		const button = getActiveWindow().document.querySelector<HTMLElement>('[data-sidebar-right-expand]');
		if (!button) {
			return;
		}
		const label = localize('dsh.sidebar.toggle', 'Open conversation sidebar');
		if (button.getAttribute('aria-label') === label) {
			return;
		}
		button.setAttribute('aria-label', label);
		button.setAttribute('title', label);
	}

	private toggleSidebarPanel(): void {
		const container = this.viewDescriptorService.getViewContainerById(ChatViewContainerId);
		if (!container) {
			return;
		}
		const model = this.viewDescriptorService.getViewContainerModel(container);
		const win = getActiveWindow();
		const available = Math.max(0, win.innerWidth - 480);
		const width = this.containerWidth();

		if (this.swapped) {
			this.swapToChat();
			return;
		}
		if (this.isSidebarVisible(model)) {
			this.userHidden = true;
			this.setSidebarVisible(false);
			return;
		}

		this.userHidden = false;
		this.layoutService.setPartHidden(false, Parts.AUXILIARYBAR_PART);
		if (available < DSH_SIDE_BY_SIDE_MIN_WIDTH) {
			this.swapToSidebar();
			return;
		}
		const target = Math.min(DSH_SIDE_BY_SIDE_MIN_WIDTH, available);
		if (target > width) {
			this.layoutService.resizePart(Parts.AUXILIARYBAR_PART, target - width, 0);
		}
		this.setSidebarVisible(true);
	}

	/** Too narrow for both columns: show the sidebar in place of the chat. */
	private swapToSidebar(): void {
		this.swapped = true;
		this.applying = true;
		try {
			this.setSidebarVisible(true);
			this.setChatVisible(false);
		} finally {
			this.applying = false;
		}
	}

	private swapToChat(): void {
		this.swapped = false;
		this.applying = true;
		try {
			this.setChatVisible(true);
			this.setSidebarVisible(false);
		} finally {
			this.applying = false;
		}
	}

	private setChatVisible(visible: boolean): void {
		const container = this.viewDescriptorService.getViewContainerById(ChatViewContainerId);
		if (!container) {
			return;
		}
		const model = this.viewDescriptorService.getViewContainerModel(container);
		try {
			model.setVisible(ChatViewId, visible);
			if (visible) {
				void this.viewsService.openView(ChatViewId, false);
			}
		} catch {
			// Chat may be pinned by a single-view container.
		}
	}

	/**
	 * Open Chat + Sidebar once so CanvasHosts can register mount targets.
	 * Does not wait for SlotHost adopt / sentinel.
	 */
	private ensureViewsThenEvaluate(): Promise<void> {
		if (!this.priming) {
			this.priming = this.primeCanvasViews().finally(() => {
				this.priming = undefined;
			});
		}
		return this.priming.then(() => this.evaluate());
	}

	private async primeCanvasViews(): Promise<void> {
		if (this.viewsPrimed) {
			return;
		}
		try {
			await this.dshSurfaceService.ensureBooted();
		} catch {
			return;
		}
		try {
			await this.viewsService.openView(ChatViewId, false);
		} catch {
			// Chat may already be visible.
		}
		this.closeStockWelcomeEditors();
		if (this.containerWidth() >= DSH_SIDE_BY_SIDE_MIN_WIDTH) {
			try {
				await this.viewsService.openView(DshSidebarViewId, false);
			} catch {
				// Sidebar may already be visible or gated.
			}
		}
		this.viewsPrimed = true;
	}

	/**
	 * A restored Welcome tab is a stock second start surface and makes every
	 * Auxiliary Bar resize lay out its Getting Started scroll tree. DSH chat is
	 * the product start surface; close restored Welcome tabs once.
	 */
	private closeStockWelcomeEditors(): void {
		for (const editor of this.editorService.visibleEditors) {
			if (editor.typeId === 'workbench.editors.gettingStartedInput') {
				const resource = editor.resource;
				if (resource === undefined) {
					continue;
				}
				const identifiers = this.editorService.findEditors(resource);
				if (identifiers.length > 0) {
					void this.editorService.closeEditors(identifiers);
				}
			}
		}
	}

	private containerWidth(): number {
		// Measure the rendered part instead of the layout service's cached
		// preference: after a window resize the cached value can still be the
		// pre-resize width while the part is clipped offscreen.
		const part = document.querySelector<HTMLElement>('.part.auxiliarybar');
		const measured = part?.getBoundingClientRect().width ?? 0;
		if (measured > 0) {
			return measured;
		}
		if (!this.layoutService.isVisible(Parts.AUXILIARYBAR_PART)) {
			return 0;
		}
		return this.layoutService.getSize(Parts.AUXILIARYBAR_PART).width;
	}

	private isSidebarVisible(model: { activeViewDescriptors: readonly { id: string }[]; isVisible(id: string): boolean }): boolean {
		try {
			return model.isVisible(DshSidebarViewId);
		} catch {
			return model.activeViewDescriptors.some(d => d.id === DshSidebarViewId);
		}
	}

	private evaluate(): void {
		const container = this.viewDescriptorService.getViewContainerById(ChatViewContainerId);
		if (!container) {
			return;
		}
		this.relabelSidebarTrigger();
		if (this.viewDescriptorService.getViewContainerLocation(container) !== ViewContainerLocation.AuxiliaryBar) {
			return;
		}
		if (!this.layoutService.isVisible(Parts.AUXILIARYBAR_PART)) {
			return;
		}

		const model = this.viewDescriptorService.getViewContainerModel(container);
		const width = this.containerWidth();
		const win = getActiveWindow();
		// Activity bar + a minimal editor column; the rest can belong to the
		// product chat when the user opens its sidebar.
		const available = Math.max(0, win.innerWidth - DSH_AVAILABLE_RESERVE);
		const action = resolveDshSidebarLayout({
			available,
			width,
			sidebarVisible: this.isSidebarVisible(model),
			userHidden: this.userHidden,
			swapped: this.swapped,
		});

		switch (action) {
			case 'grow-chat':
				this.layoutService.resizePart(
					Parts.AUXILIARYBAR_PART,
					Math.min(DSH_CHAT_MIN_WIDTH, available) - width,
					0,
				);
				return;
			case 'grow-side-by-side':
				this.layoutService.resizePart(
					Parts.AUXILIARYBAR_PART,
					Math.min(DSH_SIDE_BY_SIDE_MIN_WIDTH, available) - width,
					0,
				);
				return;
			case 'hide-sidebar':
				this.setSidebarVisible(false);
				return;
			case 'show-sidebar':
				// Soft-offline still shows canvas skeleton.
				if (this.dshSurfaceService.state.status === DshSurfaceStatus.Booting && !this.viewsPrimed) {
					void this.ensureViewsThenEvaluate();
					return;
				}
				this.setSidebarVisible(true);
				return;
			case 'swap-to-chat':
				// The window grew enough for both columns: restore the chat and
				// let the next evaluation show the sidebar side-by-side.
				this.swapToChat();
				this.evaluateSoon.schedule();
				return;
			case 'none':
				return;
		}
	}

	private setSidebarVisible(visible: boolean): void {
		const container = this.viewDescriptorService.getViewContainerById(ChatViewContainerId);
		if (!container) {
			return;
		}
		const model = this.viewDescriptorService.getViewContainerModel(container);
		if (this.isSidebarVisible(model) === visible) {
			return;
		}
		this.applying = true;
		try {
			model.setVisible(DshSidebarViewId, visible);
			if (visible) {
				void this.viewsService.openView(DshSidebarViewId, false);
			}
		} finally {
			this.applying = false;
		}
	}
}

registerWorkbenchContribution2(DshViewLayoutContribution.ID, DshViewLayoutContribution, WorkbenchPhase.AfterRestored);
