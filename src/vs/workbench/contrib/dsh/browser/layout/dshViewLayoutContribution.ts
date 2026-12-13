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
import { DSH_CHAT_VIEW_CONTAINER_ID, DSH_CHAT_VIEW_ID } from '../hosts/dshViewIds.js';
import { IWorkbenchLayoutService, Parts } from '../../../../services/layout/browser/layoutService.js';
import { IEditorService } from '../../../../services/editor/common/editorService.js';
import { IViewsService } from '../../../../services/views/common/viewsService.js';
import { IDshSurfaceService } from '../../../../services/dshSurface/common/dshSurface.js';
import {
	DSH_AVAILABLE_RESERVE,
	DSH_CHAT_MIN_WIDTH,
	DSH_SIDE_BY_SIDE_MIN_WIDTH,
	resolveDshSidebarLayout,
} from '../../../../services/dshShell/common/dshSidebarLayout.js';
import { asDshChatViewPane, DshChatViewPane } from '../hosts/dshChatViewPane.js';

/**
 * Thin AuxBar bridge for the single-pane DSH Chat host.
 *
 * Column sash / hide / snap live in {@link DshChatViewPane}. This contribution
 * only primes the view, closes stock Welcome, widens AuxBar once when needed,
 * and forwards header `[data-sidebar-right-expand]` → pane.toggleSessionsSidebar().
 */
export class DshViewLayoutContribution extends Disposable implements IWorkbenchContribution {

	static readonly ID = 'workbench.contrib.dshViewLayout';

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

		this.evaluateSoon = this._register(new RunOnceScheduler(() => this.evaluate(), 120));

		this._register(this.layoutService.onDidLayoutMainContainer(() => this.evaluateSoon.schedule()));
		this._register(this.layoutService.onDidLayoutContainer(() => this.evaluateSoon.schedule()));
		this._register(this.layoutService.onDidChangePartVisibility(() => this.evaluateSoon.schedule()));
		this._register(this.dshSurfaceService.onDidChangeState(() => void this.ensureViewsThenEvaluate()));
		this._register(this.dshSurfaceService.onDidChangeCanvases(() => this.evaluateSoon.schedule()));

		this.observeAuxiliaryBar();
		this.observePanelTriggers();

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

	private observePanelTriggers(): void {
		const win = getActiveWindow();
		this._register(addDisposableListener(win, 'dsh-ide:toggle-sidebar-panel', () => {
			void this.toggleSidebarPanel();
		}));
	}

	private getChatPane(): DshChatViewPane | undefined {
		return asDshChatViewPane(this.viewsService.getActiveViewWithId(DSH_CHAT_VIEW_ID))
			?? asDshChatViewPane(this.viewsService.getViewWithId(DSH_CHAT_VIEW_ID));
	}

	private relabelSidebarTrigger(): void {
		const button = getActiveWindow().document.querySelector<HTMLElement>('[data-sidebar-right-expand]');
		if (!button) {
			return;
		}
		const open = this.getChatPane()?.isSessionsSidebarVisible() === true;
		const label = open
			? localize('dsh.sidebar.close', 'Close conversation sidebar')
			: localize('dsh.sidebar.toggle', 'Open conversation sidebar');
		if (button.getAttribute('aria-label') === label) {
			return;
		}
		button.setAttribute('aria-label', label);
		button.setAttribute('title', label);
	}

	private async toggleSidebarPanel(): Promise<void> {
		this.layoutService.setPartHidden(false, Parts.AUXILIARYBAR_PART);
		await this.viewsService.openView(DSH_CHAT_VIEW_ID, false);
		const pane = this.getChatPane();
		if (!pane) {
			return;
		}

		if (pane.isSessionsSidebarVisible()) {
			pane.setSessionsSidebarVisible(false);
			this.relabelSidebarTrigger();
			return;
		}

		const width = this.containerWidth();
		const available = Math.max(0, getActiveWindow().innerWidth - DSH_AVAILABLE_RESERVE);
		const target = Math.min(DSH_SIDE_BY_SIDE_MIN_WIDTH, available);
		if (target > width) {
			this.layoutService.resizePart(Parts.AUXILIARYBAR_PART, target - width, 0);
		}
		pane.setSessionsSidebarVisible(true);
		this.relabelSidebarTrigger();
	}

	private ensureViewsThenEvaluate(): Promise<void> {
		if (!this.priming) {
			this.priming = this.primeCanvasView().finally(() => {
				this.priming = undefined;
			});
		}
		return this.priming.then(() => this.evaluate());
	}

	private async primeCanvasView(): Promise<void> {
		if (this.viewsPrimed) {
			return;
		}
		try {
			await this.dshSurfaceService.ensureBooted();
		} catch {
			return;
		}
		try {
			await this.viewsService.openView(DSH_CHAT_VIEW_ID, false);
		} catch {
			// Chat may already be visible.
		}
		this.closeStockWelcomeEditors();
		this.viewsPrimed = true;

		const pane = this.getChatPane();
		if (pane) {
			this._register(pane.onDidChangeSessionsSidebarVisibility(() => this.relabelSidebarTrigger()));
		}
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

	private evaluate(): void {
		const container = this.viewDescriptorService.getViewContainerById(DSH_CHAT_VIEW_CONTAINER_ID);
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

		const pane = this.getChatPane();
		const width = this.containerWidth();
		pane?.syncToHostWidth(width);

		const available = Math.max(0, getActiveWindow().innerWidth - DSH_AVAILABLE_RESERVE);
		const action = resolveDshSidebarLayout({
			available,
			width,
			sidebarVisible: pane?.isSessionsSidebarVisible() === true,
			userHidden: pane?.wasSessionsSidebarUserHidden() === true,
		});

		if (action === 'grow-chat') {
			const delta = Math.min(DSH_CHAT_MIN_WIDTH, available) - width;
			if (delta > 0) {
				this.layoutService.resizePart(Parts.AUXILIARYBAR_PART, delta, 0);
			}
			return;
		}

		if (action === 'show-sidebar') {
			pane?.revealSessionsSidebarIfAllowed();
		}
	}
}

registerWorkbenchContribution2(DshViewLayoutContribution.ID, DshViewLayoutContribution, WorkbenchPhase.AfterRestored);
