/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { $, append, clearNode } from '../../../../../base/browser/dom.js';
import { IDisposable } from '../../../../../base/common/lifecycle.js';
import { IConfigurationService } from '../../../../../platform/configuration/common/configuration.js';
import { IContextKeyService } from '../../../../../platform/contextkey/common/contextkey.js';
import { IContextMenuService } from '../../../../../platform/contextview/browser/contextView.js';
import { IHoverService } from '../../../../../platform/hover/browser/hover.js';
import { IInstantiationService } from '../../../../../platform/instantiation/common/instantiation.js';
import { IKeybindingService } from '../../../../../platform/keybinding/common/keybinding.js';
import { IOpenerService } from '../../../../../platform/opener/common/opener.js';
import { IThemeService } from '../../../../../platform/theme/common/themeService.js';
import { IViewDescriptorService } from '../../../../common/views.js';
import { localize } from '../../../../../nls.js';
import { IViewPaneOptions, ViewPane } from '../../../../browser/parts/views/viewPane.js';
import { DSH_SIDEBAR_SLOT, DshSurfaceStatus, IDshSurfaceService } from '../../../../services/dshSurface/common/dshSurface.js';

/**
 * Sidebar CanvasHost: registers a document-flow mount for compose `sidebar`.
 * Parts portal in via compose-shell; no SlotHost adopt / absolute !important.
 */
export class DshSidebarViewPane extends ViewPane {

	private host: HTMLElement | undefined;
	private blocksListener: IDisposable | undefined;
	private stateListener: IDisposable | undefined;
	private canvasListener: IDisposable | undefined;
	private canvasMounted = false;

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
	) {
		super(options, keybindingService, contextMenuService, configurationService, contextKeyService, viewDescriptorService, instantiationService, openerService, themeService, hoverService);
		this.minimumBodySize = 240;
	}

	protected override renderBody(parent: HTMLElement): void {
		super.renderBody(parent);
		if (this.canvasMounted && this.host) {
			this.dshSurfaceService.unmountSidebarCanvas(this.host);
			this.canvasMounted = false;
		}
		clearNode(parent);
		parent.classList.add('dsh-sidebar-viewpane', 'dsh-canvas-host');
		parent.style.cssText = 'position:relative;padding:0;overflow:hidden;height:100%;min-height:0;display:flex;flex-direction:column;';

		const host = append(parent, $('.dsh-sidebar-canvas'));
		host.style.cssText = 'width:100%;height:100%;min-width:0;min-height:0;flex:1 1 auto;overflow:hidden;display:flex;flex-direction:column;box-sizing:border-box;contain:strict;';
		this.host = host;

		this.stateListener?.dispose();
		this.blocksListener?.dispose();
		this.canvasListener?.dispose();
		this.stateListener = this.dshSurfaceService.onDidChangeState(() => this.renderPlaceholder());
		this.blocksListener = this.dshSurfaceService.onDidChangeBlocks(() => this.renderPlaceholder());
		this.canvasListener = this.dshSurfaceService.onDidChangeCanvases(() => this.renderPlaceholder());
		this._register(this.onDidChangeBodyVisibility(visible => {
			if (visible) {
				this.mountCanvas();
			} else {
				this.unmountCanvas();
			}
		}));
		this.mountCanvas();
		this.renderPlaceholder();
	}

	private mountCanvas(): void {
		const host = this.host;
		if (!host || this.canvasMounted) {
			return;
		}
		this.dshSurfaceService.mountSidebarCanvas(host);
		this.canvasMounted = true;
		this.renderPlaceholder();
	}

	private unmountCanvas(): void {
		if (!this.canvasMounted || !this.host) {
			return;
		}
		this.dshSurfaceService.unmountSidebarCanvas(this.host);
		this.canvasMounted = false;
		this.renderPlaceholder();
	}

	private renderPlaceholder(): void {
		const host = this.host;
		if (!host) {
			return;
		}
		host.querySelector('.dsh-sidebar-placeholder')?.remove();
		if (this.dshSurfaceService.getBlock(DSH_SIDEBAR_SLOT)) {
			return;
		}
		const placeholder = append(host, $('.dsh-sidebar-placeholder'));
		placeholder.style.cssText = 'flex:1 1 auto;display:flex;flex-direction:column;gap:10px;padding:12px;box-sizing:border-box;background:var(--vscode-sideBar-background);color:var(--vscode-descriptionForeground);font-family:var(--vscode-font-family);';
		const status = this.dshSurfaceService.state.status;
		const rail = append(placeholder, $('div'));
		rail.style.cssText = 'display:flex;flex-direction:column;gap:8px;';
		for (let i = 0; i < 4; i++) {
			const dot = append(rail, $('div'));
			dot.style.cssText = 'width:28px;height:28px;border-radius:8px;background:var(--vscode-editor-foreground);opacity:.08;';
		}
		const banner = append(placeholder, $('div'));
		banner.setAttribute('role', 'status');
		banner.style.cssText = 'margin-top:auto;font-size:12px;line-height:1.4;opacity:.9;';
		if (status === DshSurfaceStatus.Booting) {
			banner.textContent = localize('dsh.sidebar.booting', 'Loading Sidebar...');
		} else if (status === DshSurfaceStatus.Error) {
			banner.textContent = localize('dsh.sidebar.offline', 'Sidebar offline — reconnecting...');
		} else {
			banner.textContent = localize('dsh.sidebar.waiting', 'Waiting for sidebar parts...');
		}
	}

	override dispose(): void {
		this.blocksListener?.dispose();
		this.blocksListener = undefined;
		this.stateListener?.dispose();
		this.stateListener = undefined;
		this.canvasListener?.dispose();
		this.canvasListener = undefined;
		this.unmountCanvas();
		this.host = undefined;
		super.dispose();
	}
}
