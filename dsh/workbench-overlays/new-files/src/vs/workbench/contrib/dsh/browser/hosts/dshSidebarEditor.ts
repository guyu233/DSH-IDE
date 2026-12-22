/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import '../media/dshSidebarEditor.css';

import { $, append, clearNode } from '../../../../../base/browser/dom.js';
import { CancellationToken } from '../../../../../base/common/cancellation.js';
import { DisposableStore, MutableDisposable } from '../../../../../base/common/lifecycle.js';
import { localize } from '../../../../../nls.js';
import { IEditorOptions } from '../../../../../platform/editor/common/editor.js';
import { IStorageService } from '../../../../../platform/storage/common/storage.js';
import { ITelemetryService } from '../../../../../platform/telemetry/common/telemetry.js';
import { IThemeService } from '../../../../../platform/theme/common/themeService.js';
import { EditorPane } from '../../../../browser/parts/editor/editorPane.js';
import { IEditorOpenContext } from '../../../../common/editor.js';
import { EditorInput } from '../../../../common/editor/editorInput.js';
import { IEditorGroup, IEditorGroupsService } from '../../../../services/editor/common/editorGroupsService.js';
import { createDshBootSkeleton } from '../../../../services/dshShell/browser/dshShellChrome.js';
import { DSH_RIGHTBAR_SLOT, DshSurfaceStatus, IDshSurfaceService } from '../../../../services/dshSurface/common/dshSurface.js';
import { DSH_SIDEBAR_EDITOR_ID } from './dshSidebarIds.js';

/**
 * Window-unique CanvasHost for the official DSH rightbar React subtree.
 *
 * The canvas element is owned by `IDshSurfaceService` and registered on the
 * canvas bridge once. Every rightbar editor pane merely reparents that same
 * node into its own host when it is the active tab. Inactive split panes show
 * a placeholder; when no tab is open the service parks the canvas in a zero
 * box inside the Workbench container. The DSH subtree is never destroyed.
 */
export class DshSidebarEditor extends EditorPane {

	static readonly ID = DSH_SIDEBAR_EDITOR_ID;

	private container: HTMLElement | undefined;
	private host: HTMLElement | undefined;
	private placeholder: HTMLElement | undefined;
	private readonly mountLoop = this._register(new MutableDisposable());

	constructor(
		group: IEditorGroup,
		@ITelemetryService telemetryService: ITelemetryService,
		@IThemeService themeService: IThemeService,
		@IStorageService storageService: IStorageService,
		@IDshSurfaceService private readonly dshSurfaceService: IDshSurfaceService,
		@IEditorGroupsService private readonly editorGroupsService: IEditorGroupsService,
	) {
		super(DshSidebarEditor.ID, group, telemetryService, themeService, storageService);
		// The active rightbar pane is the only canvas host. These listeners live for
		// the pane's lifetime: a pane that opens while another editor is still the
		// active one must retry hosting as soon as the group's active editor flips
		// (setInput/setEditorVisible can run before the group publishes the switch).
		this._register(editorGroupsService.onDidChangeActiveGroup(() => this.refreshHosting()));
		this._register(group.onDidActiveEditorChange(() => this.refreshHosting()));
	}

	protected createEditor(parent: HTMLElement): void {
		this.container = append(parent, $('.dsh-sidebar-editor'));
		this.host = append(this.container, $('.dsh-sidebar-editor-host'));
		this.placeholder = append(this.container, $('.dsh-sidebar-editor-placeholder'));
		this.placeholder.textContent = localize('dshRightbar.waiting', "Opening DSH Rightbar...");
	}

	override async setInput(input: EditorInput, options: IEditorOptions | undefined, context: IEditorOpenContext, token: CancellationToken): Promise<void> {
		await super.setInput(input, options, context, token);
		if (token.isCancellationRequested) {
			return;
		}
		this.showPlaceholder(localize('dshRightbar.waiting', "Opening DSH Rightbar..."));
		await this.dshSurfaceService.ensureBooted();
		if (token.isCancellationRequested) {
			return;
		}
		this.refreshHosting();
	}

	override clearInput(): void {
		this.stopHosting();
		super.clearInput();
	}

	override setEditorVisible(visible: boolean): void {
		super.setEditorVisible(visible);
		this.refreshHosting();
	}

	layout(dimension: { width: number; height: number }): void {
		if (this.container) {
			this.container.style.width = `${dimension.width}px`;
			this.container.style.height = `${dimension.height}px`;
		}
	}

	override focus(): void {
		this.host?.querySelector<HTMLElement>('.dsh-rightbar-canvas')?.focus();
		this.host?.focus();
	}

	/** Host the canvas only from the active pane; every other pane shows a placeholder. */
	private refreshHosting(): void {
		const input = this.input;
		if (!input || !this.host) {
			this.stopHosting();
			return;
		}
		if (!this.isHostPane()) {
			this.stopHosting();
			this.showPlaceholder(localize('dshRightbar.elsewhere', "DSH Rightbar is hosted in another editor group."));
			return;
		}
		this.startHosting();
	}

	private isHostPane(): boolean {
		// The active editor of the active group is the only pane that may host the
		// single canvas. A rightbar tab may be visible in another split group while
		// it is not the active editor, so that pane must show the placeholder.
		const active = this.editorGroupsService.activeGroup?.activeEditorPane;
		return active === this;
	}

	private startHosting(): void {
		const host = this.host;
		if (!host) {
			return;
		}
		this.mountLoop.clear();
		const store = new DisposableStore();
		this.mountLoop.value = store;

		const canvas = this.dshSurfaceService.getRightbarCanvas();
		if (canvas.parentElement !== host) {
			host.append(canvas);
		}
		this.dshSurfaceService.mountRightbarCanvas(canvas);

		store.add(this.dshSurfaceService.onDidChangeState(() => this.renderPlaceholder()));
		store.add(this.dshSurfaceService.onDidChangeBlocks(() => this.renderPlaceholder()));
		store.add(this.dshSurfaceService.onDidChangeCanvases(() => this.renderPlaceholder()));
		this.renderPlaceholder();
	}

	private stopHosting(): void {
		this.mountLoop.clear();
		this.dshSurfaceService.parkRightbarCanvas();
	}

	private renderPlaceholder(): void {
		if (!this.isHostPane() || !this.host?.contains(this.dshSurfaceService.getRightbarCanvas())) {
			this.hidePlaceholder();
			return;
		}
		const canvas = this.dshSurfaceService.getRightbarCanvas();
		canvas.querySelector('.dsh-rightbar-placeholder')?.remove();

		if (this.dshSurfaceService.getBlock(DSH_RIGHTBAR_SLOT)) {
			this.hidePlaceholder();
			return;
		}

		const status = this.dshSurfaceService.state.status;
		if (status === DshSurfaceStatus.Error) {
			this.showPlaceholder(localize(
				'dshRightbar.error',
				"DSH Rightbar unavailable: {0}",
				this.dshSurfaceService.state.message ?? localize('dsh.unknownError', 'Unknown error')
			));
			return;
		}

		if (status === DshSurfaceStatus.Booting) {
			this.showPlaceholder(localize('dshRightbar.booting', "Loading DSH..."));
		} else {
			this.hidePlaceholder();
		}

		const skeleton = append(canvas, $('.dsh-rightbar-placeholder'));
		skeleton.style.cssText = 'position:relative;flex:1 1 auto;min-height:0;width:100%;height:100%;overflow:hidden;';
		append(skeleton, createDshBootSkeleton(canvas.ownerDocument, 'rightbar', { flow: true }));
	}

	private showPlaceholder(message: string): void {
		if (!this.placeholder) {
			return;
		}
		this.placeholder.hidden = false;
		this.placeholder.textContent = message;
	}

	private hidePlaceholder(): void {
		if (this.placeholder) {
			this.placeholder.hidden = true;
			clearNode(this.placeholder);
		}
	}
}
