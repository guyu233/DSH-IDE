/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { Disposable } from '../../../../../base/common/lifecycle.js';
import { RunOnceScheduler, timeout } from '../../../../../base/common/async.js';
import { getActiveWindow } from '../../../../../base/browser/dom.js';
import { IWorkbenchContribution, registerWorkbenchContribution2, WorkbenchPhase } from '../../../../common/contributions.js';
import { IViewDescriptorService, ViewContainerLocation } from '../../../../common/views.js';
import { ChatViewContainerId, ChatViewId } from '../../../chat/browser/chat.js';
import { DshSidebarViewId } from '../hosts/dshViews.js';
import { IWorkbenchLayoutService, Parts } from '../../../../services/layout/browser/layoutService.js';
import { IViewsService } from '../../../../services/views/common/viewsService.js';
import { DSH_SIDEBAR_SLOT, DshSurfaceStatus, IDshSurfaceService } from '../../../../services/dshSurface/common/dshSurface.js';

/**
 * Mirrors upstream ChatViewPane sessions side-by-side width gate
 * (`SESSIONS_SIDEBAR_VIEW_MIN_WIDTH` = CHAT 300 + SESSIONS 300 = 600):
 * when the DSH ViewContainer (Auxiliary Bar) is narrower than that,
 * hide conversation sidebar�?via `setVisible` so conversation pane�?can use the width;
 * widen restores unless the user manually hid the sidebar.
 *
 * Why not `setCollapsed`: DSH ViewContainer uses `hidePaneHeaders`, which
 * forces panes expanded and non-collapsible ...collapse is a no-op there.
 * Upstream ChatViewPane likewise toggles sessions visibility, not pane collapse.
 */
export class DshViewLayoutContribution extends Disposable implements IWorkbenchContribution {

	static readonly ID = 'workbench.contrib.dshViewLayout';

	/** Upstream ChatViewPane.SESSIONS_SIDEBAR_VIEW_MIN_WIDTH. */
	private static readonly SIDE_BY_SIDE_MIN_WIDTH = 600;

	/** User hid the sidebar while the container was wide enough. */
	private userHidden = false;
	private applying = false;
	/** `[data-slot=sidebar]` has been adopted at least once (sentinel installed). */
	private sidebarAdoptedOnce = false;
	private priming: Promise<void> | undefined;
	private readonly evaluateSoon: RunOnceScheduler;

	constructor(
		@IWorkbenchLayoutService private readonly layoutService: IWorkbenchLayoutService,
		@IViewDescriptorService private readonly viewDescriptorService: IViewDescriptorService,
		@IViewsService private readonly viewsService: IViewsService,
		@IDshSurfaceService private readonly dshSurfaceService: IDshSurfaceService,
	) {
		super();

		// 120ms: sash drag emits layout continuously; avoid toggling sidebar
		// visibility mid-drag more often than needed.
		this.evaluateSoon = this._register(new RunOnceScheduler(() => this.evaluate(), 120));

		this._register(this.layoutService.onDidLayoutMainContainer(() => this.evaluateSoon.schedule()));
		this._register(this.layoutService.onDidLayoutContainer(() => this.evaluateSoon.schedule()));
		this._register(this.layoutService.onDidChangePartVisibility(() => this.evaluateSoon.schedule()));
		this._register(this.dshSurfaceService.onDidChangeState(() => void this.ensurePrimedThenEvaluate()));
		this._register(this.dshSurfaceService.onDidChangeBlocks(() => {
			this.refreshAdoptedFlag();
			this.evaluateSoon.schedule();
		}));

		// Aux-bar sash moves do not always fan out through layout emitters; observe the part.
		this.observeAuxiliaryBar();

		const container = this.viewDescriptorService.getViewContainerById(ChatViewContainerId);
		if (container) {
			const model = this.viewDescriptorService.getViewContainerModel(container);
			this._register(model.onDidChangeActiveViewDescriptors(({ added, removed }) => {
				if (this.applying) {
					this.evaluateSoon.schedule();
					return;
				}
				if (removed.some(d => d.id === DshSidebarViewId)) {
					if (this.containerWidth() >= DshViewLayoutContribution.SIDE_BY_SIDE_MIN_WIDTH) {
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

		queueMicrotask(() => void this.ensurePrimedThenEvaluate());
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
	 * Open Chat + Sidebar long enough to adopt Host slots (`main` / `sidebar`)
	 * into the workbench (and leave sentinels in AppFrame) before the width
	 * gate may hide the sidebar pane.
	 */
	private ensurePrimedThenEvaluate(): Promise<void> {
		if (!this.priming) {
			this.priming = this.primeSlotAdoption().finally(() => {
				this.priming = undefined;
			});
		}
		return this.priming.then(() => this.evaluate());
	}

	private async primeSlotAdoption(): Promise<void> {
		this.refreshAdoptedFlag();
		if (this.sidebarAdoptedOnce) {
			return;
		}
		try {
			await this.dshSurfaceService.ensureBooted();
		} catch {
			return;
		}
		if (this.dshSurfaceService.state.status === DshSurfaceStatus.Error) {
			return;
		}
		// Compose path: Chat must mount so `main` is adopted out of parked AppFrame.
		try {
			await this.viewsService.openView(ChatViewId, false);
		} catch {
			// Chat may already be visible; continue priming sidebar.
		}
		try {
			await this.viewsService.openView(DshSidebarViewId, false);
		} catch {
			return;
		}
		for (let i = 0; i < 50 && !this.sidebarAdoptedOnce; i++) {
			this.refreshAdoptedFlag();
			if (this.sidebarAdoptedOnce) {
				break;
			}
			await timeout(100);
			this.refreshAdoptedFlag();
		}
	}

	private refreshAdoptedFlag(): void {
		if (this.sidebarAdoptedOnce) {
			return;
		}
		if (typeof document === 'undefined') {
			return;
		}
		if (
			document.querySelector(`[data-dsh-sidebar-sentinel="${DSH_SIDEBAR_SLOT}"]`) ||
			document.querySelector(`[data-dsh-adopted-slot="${DSH_SIDEBAR_SLOT}"]`)
		) {
			this.sidebarAdoptedOnce = true;
		}
	}

	private containerWidth(): number {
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
		if (this.viewDescriptorService.getViewContainerLocation(container) !== ViewContainerLocation.AuxiliaryBar) {
			return;
		}
		if (!this.layoutService.isVisible(Parts.AUXILIARYBAR_PART)) {
			return;
		}

		this.refreshAdoptedFlag();

		const model = this.viewDescriptorService.getViewContainerModel(container);
		const width = this.containerWidth();
		const visible = this.isSidebarVisible(model);

		if (width < DshViewLayoutContribution.SIDE_BY_SIDE_MIN_WIDTH) {
			if (!visible) {
				return;
			}
			// Prefer adopt-before-hide so AppFrame left track collapses cleanly.
			if (!this.sidebarAdoptedOnce && this.dshSurfaceService.state.status !== DshSurfaceStatus.Error) {
				void this.ensurePrimedThenEvaluate();
				return;
			}
			this.setSidebarVisible(false);
			return;
		}

		// Wide enough: show unless the user explicitly hid it.
		if (!visible && !this.userHidden) {
			this.setSidebarVisible(true);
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
