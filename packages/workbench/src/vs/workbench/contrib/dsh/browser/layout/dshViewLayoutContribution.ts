/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { Disposable } from '../../../../../base/common/lifecycle.js';
import { IWorkbenchContribution, registerWorkbenchContribution2, WorkbenchPhase } from '../../../../common/contributions.js';
import { IEditorService } from '../../../../services/editor/common/editorService.js';
import { IViewsService } from '../../../../services/views/common/viewsService.js';
import { IDshSurfaceService } from '../../../../services/dshSurface/common/dshSurface.js';
import { DSH_CHAT_VIEW_ID } from '../hosts/dshViewIds.js';

/**
 * Thin AuxBar bridge for the single-pane DSH Chat host.
 *
 * WB-Q4/Q13: the DSH host box owns its inner layout. This contribution only
 * primes the view, closes the stock Welcome tab, and boots the surface — it
 * never measures the AuxBar, never resizes the Part and never toggles an
 * in-pane session column (the official AppFrame sidebar does that).
 */
export class DshViewLayoutContribution extends Disposable implements IWorkbenchContribution {

	static readonly ID = 'workbench.contrib.dshViewLayout';

	private viewsPrimed = false;
	private priming: Promise<void> | undefined;

	constructor(
		@IViewsService private readonly viewsService: IViewsService,
		@IDshSurfaceService private readonly dshSurfaceService: IDshSurfaceService,
		@IEditorService private readonly editorService: IEditorService,
	) {
		super();
		this._register(this.dshSurfaceService.onDidChangeState(state => {
			if (state.status === 'ready') {
				void this.ensureViews();
			}
		}));
		queueMicrotask(() => {
			void this.ensureViews();
		});
	}

	private ensureViews(): Promise<void> {
		if (!this.priming) {
			this.priming = this.primeCanvasView().finally(() => {
				this.priming = undefined;
			});
		}
		return this.priming;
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
}

// OO-13 (stage 3): the conversation surface is the visible start surface. Its
// first mount (ensureBooted) starts at Ready instead of waiting for the idle
// Restored batch, overlapping the DSH shell boot with the rest of restore.
// With the conversation surface disabled this module is never imported.
registerWorkbenchContribution2(DshViewLayoutContribution.ID, DshViewLayoutContribution, WorkbenchPhase.BlockRestore);
