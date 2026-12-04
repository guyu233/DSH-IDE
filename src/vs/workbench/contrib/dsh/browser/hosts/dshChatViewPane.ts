/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { $, append, clearNode } from '../../../../../base/browser/dom.js';
import { IDisposable } from '../../../../../base/common/lifecycle.js';
import { localize } from '../../../../../nls.js';
import { IConfigurationService } from '../../../../../platform/configuration/common/configuration.js';
import { IContextKeyService } from '../../../../../platform/contextkey/common/contextkey.js';
import { IContextMenuService } from '../../../../../platform/contextview/browser/contextView.js';
import { IHoverService } from '../../../../../platform/hover/browser/hover.js';
import { IInstantiationService } from '../../../../../platform/instantiation/common/instantiation.js';
import { IKeybindingService } from '../../../../../platform/keybinding/common/keybinding.js';
import { IOpenerService } from '../../../../../platform/opener/common/opener.js';
import { IThemeService } from '../../../../../platform/theme/common/themeService.js';
import { IViewDescriptorService } from '../../../../common/views.js';
import { IViewPaneOptions, ViewPane } from '../../../../browser/parts/views/viewPane.js';
import {
	DSH_MAIN_SLOT,
	DshSurfaceStatus,
	IDshSurfaceService,
} from '../../../../services/dshSurface/common/dshSurface.js';

/**
 * Chat CanvasHost: registers a document-flow mount for compose `main`.
 * Parts portal in via compose-shell; no SlotHost adopt / absolute !important.
 *
 * The conversation sidebar is opened from the DSH header's own right-panel
 * toggle (`[data-sidebar-right-expand]`), repurposed by compose-shell; this pane
 * adds no private chrome.
 */
export class DshChatViewPane extends ViewPane {

	private container: HTMLElement | undefined;
	private stateListener: IDisposable | undefined;
	private blocksListener: IDisposable | undefined;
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
		// SplitView enforces this even when a saved layout or a window resize
		// leaves the Auxiliary Bar at its old 170px minimum.
		this.minimumBodySize = 420;
	}

	protected override renderBody(parent: HTMLElement): void {
		super.renderBody(parent);

		if (this.canvasMounted && this.container) {
			this.dshSurfaceService.unmountMainCanvas(this.container);
			this.canvasMounted = false;
		}
		clearNode(parent);
		parent.classList.add('chat-viewpane', 'dsh-hosted', 'dsh-compose', 'dsh-canvas-host');
		parent.style.cssText = 'position:relative;padding:0;overflow:hidden;height:100%;min-height:0;display:flex;flex-direction:column;';

		const host = append(parent, $('.dsh-main-canvas'));
		host.style.cssText = 'width:100%;height:100%;min-width:0;min-height:0;flex:1 1 auto;overflow:hidden;display:flex;flex-direction:column;box-sizing:border-box;contain:strict;';
		this.container = host;

		void this.dshSurfaceService.ensureBooted();

		this.stateListener?.dispose();
		this.blocksListener?.dispose();
		this.canvasListener?.dispose();
		this.stateListener = this.dshSurfaceService.onDidChangeState(() => this.renderComposePlaceholder());
		this.blocksListener = this.dshSurfaceService.onDidChangeBlocks(() => this.renderComposePlaceholder());
		this.canvasListener = this.dshSurfaceService.onDidChangeCanvases(() => this.renderComposePlaceholder());
		this._register(this.onDidChangeBodyVisibility(visible => {
			if (visible) {
				this.mountCanvas();
			} else {
				this.unmountCanvas();
			}
		}));
		this.mountCanvas();
		this.renderComposePlaceholder();
	}

	private mountCanvas(): void {
		const host = this.container;
		if (!host || this.canvasMounted) {
			return;
		}
		this.dshSurfaceService.mountMainCanvas(host);
		this.canvasMounted = true;
		this.renderComposePlaceholder();
	}

	private unmountCanvas(): void {
		if (!this.canvasMounted || !this.container) {
			return;
		}
		this.dshSurfaceService.unmountMainCanvas(this.container);
		this.canvasMounted = false;
		this.renderComposePlaceholder();
	}

	private renderComposePlaceholder(): void {
		const host = this.container;
		if (!host) {
			return;
		}
		host.querySelector('.dsh-main-placeholder')?.remove();
		if (this.dshSurfaceService.getBlock(DSH_MAIN_SLOT)) {
			return;
		}
		const placeholder = append(host, $('.dsh-main-placeholder'));
		placeholder.style.cssText = 'flex:1 1 auto;display:flex;align-items:flex-end;padding:16px;box-sizing:border-box;background:var(--vscode-editor-background);color:var(--vscode-descriptionForeground);font-family:var(--vscode-font-family);font-size:12px;';
		const status = this.dshSurfaceService.state.status;
		if (status === DshSurfaceStatus.Booting) {
			placeholder.textContent = localize('dsh.chat.booting', 'Loading conversation...');
		} else if (status === DshSurfaceStatus.Error) {
			placeholder.textContent = localize('dsh.chat.offline', 'Conversation offline — reconnecting...');
		} else {
			placeholder.textContent = localize('dsh.chat.waiting', 'Waiting for conversation parts...');
		}
	}

	override dispose(): void {
		this.stateListener?.dispose();
		this.stateListener = undefined;
		this.blocksListener?.dispose();
		this.blocksListener = undefined;
		this.canvasListener?.dispose();
		this.canvasListener = undefined;
		this.unmountCanvas();
		this.container = undefined;
		super.dispose();
	}
}
