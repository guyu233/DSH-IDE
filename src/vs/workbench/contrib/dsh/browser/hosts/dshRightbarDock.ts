/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { $, append, addDisposableListener, getActiveWindow, clearNode } from '../../../../../base/browser/dom.js';
import { Disposable } from '../../../../../base/common/lifecycle.js';
import { IWorkbenchContribution, registerWorkbenchContribution2, WorkbenchPhase } from '../../../../common/contributions.js';
import { IDshSurfaceService } from '../../../../services/dshSurface/common/dshSurface.js';
import '../media/dshRightbarDock.css';

/** CustomEvent: tools menu / openTab asked the dock to become visible. */
export const DSH_REVEAL_RIGHTBAR_EVENT = 'dsh-ide:reveal-rightbar';

/**
 * Always-on CanvasHost for official DSH `rightbar` — replaces the former
 * Settings-style editor tab. Guide entries and plugins still open tabs inside
 * this dock; VS Code's extension host / DSH plugin loader are untouched.
 */
export class DshRightbarDockContribution extends Disposable implements IWorkbenchContribution {

	static readonly ID = 'workbench.contrib.dshRightbarDock';

	private readonly dock: HTMLElement;
	private readonly host: HTMLElement;
	private mounted = false;

	constructor(
		@IDshSurfaceService private readonly dshSurfaceService: IDshSurfaceService,
	) {
		super();
		const win = getActiveWindow();
		this.dock = append(win.document.body, $('div.dsh-rightbar-dock'));
		this.dock.setAttribute('data-dsh-rightbar-dock', '');
		this.dock.setAttribute('aria-hidden', 'true');
		this.host = append(this.dock, $('div.dsh-rightbar-dock-host'));

		const close = append(this.dock, $('button.dsh-rightbar-dock-close')) as HTMLButtonElement;
		close.type = 'button';
		close.setAttribute('aria-label', 'Close tools panel');
		close.textContent = '×';
		this._register(addDisposableListener(close, 'click', () => this.hide()));

		this._register(addDisposableListener(win, DSH_REVEAL_RIGHTBAR_EVENT, () => {
			void this.reveal();
		}));
		this._register(addDisposableListener(win, 'keydown', (event: KeyboardEvent) => {
			if (event.key === 'Escape' && this.dock.classList.contains('open')) {
				this.hide();
			}
		}));

		void this.dshSurfaceService.ensureBooted().then(() => this.ensureMounted());
	}

	private ensureMounted(): void {
		if (this.mounted) {
			return;
		}
		const canvas = this.dshSurfaceService.getRightbarCanvas();
		if (canvas.parentElement !== this.host) {
			clearNode(this.host);
			append(this.host, canvas);
		}
		this.dshSurfaceService.mountRightbarCanvas(canvas);
		this.mounted = true;
	}

	private async reveal(): Promise<void> {
		await this.dshSurfaceService.ensureBooted();
		this.ensureMounted();
		this.dock.classList.add('open');
		this.dock.setAttribute('aria-hidden', 'false');
	}

	private hide(): void {
		this.dock.classList.remove('open');
		this.dock.setAttribute('aria-hidden', 'true');
	}

	override dispose(): void {
		this.dshSurfaceService.parkRightbarCanvas();
		this.dock.remove();
		super.dispose();
	}
}

registerWorkbenchContribution2(DshRightbarDockContribution.ID, DshRightbarDockContribution, WorkbenchPhase.AfterRestored);
