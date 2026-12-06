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
import { IViewPaneOptions, ViewPane } from '../../../../browser/parts/views/viewPane.js';
import {
	DSH_MAIN_SLOT,
	DshSurfaceStatus,
	IDshSurfaceService,
} from '../../../../services/dshSurface/common/dshSurface.js';
import { createDshBootSkeleton } from '../../../../services/dshShell/electron-browser/dshShellChrome.js';

/**
 * Chat CanvasHost: registers a document-flow mount for compose `main`.
 * Parts portal in via compose-shell; no SlotHost adopt / absolute !important.
 *
 * Session sidebar lives in the sibling AuxBar ViewPane; official rightbar
 * opens as a Settings-style editor tab from the header toggle.
 */
export class DshChatViewPane extends ViewPane {

	private container: HTMLElement | undefined;
	private stateListener: IDisposable | undefined;
	private blocksListener: IDisposable | undefined;
	private canvasListener: IDisposable | undefined;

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
		// leaves the Auxiliary Bar at its old 170px minimum. Keep this aligned
		// with DSH_CHAT_MIN_WIDTH so dual-pane mins do not pin the AuxBar sash.
		this.minimumBodySize = 360;
	}

	protected override renderBody(parent: HTMLElement): void {
		super.renderBody(parent);

		clearNode(parent);
		parent.classList.add('chat-viewpane', 'dsh-hosted', 'dsh-compose', 'dsh-canvas-host');
		parent.style.cssText = 'position:relative;padding:0;overflow:hidden;height:100%;min-height:0;display:flex;flex-direction:column;';

		// The canvas node is window-level: a new pane adopts the same node, so the
		// compose-shell portal keeps its container and the DSH subtree is not remounted.
		const host = this.dshSurfaceService.getMainCanvas();
		append(parent, host);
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
			}
			// A hidden body keeps the canvas mounted: the subtree stays alive and
			// shows again without a remount.
		}));
		this.mountCanvas();
		this.renderComposePlaceholder();
	}

	private mountCanvas(): void {
		const host = this.container;
		if (!host) {
			return;
		}
		this.dshSurfaceService.mountMainCanvas(host);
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
		const status = this.dshSurfaceService.state.status;
		// Hard Error: stop infinite skeleton — status bar owns reconnect; keep a short cue.
		if (status === DshSurfaceStatus.Error) {
			const placeholder = append(host, $('.dsh-main-placeholder'));
			placeholder.style.cssText = 'position:relative;flex:1 1 auto;min-height:0;width:100%;height:100%;overflow:hidden;display:flex;align-items:center;justify-content:center;opacity:0.55;font-size:12px;';
			placeholder.textContent = this.dshSurfaceService.state.message ?? 'DSH';
			return;
		}
		// Visible Desktop-shaped shell while compose portals are missing.
		// Connection outages stay in the status bar — no offline banners here.
		const placeholder = append(host, $('.dsh-main-placeholder'));
		placeholder.style.cssText = 'position:relative;flex:1 1 auto;min-height:0;width:100%;height:100%;overflow:hidden;';
		append(placeholder, createDshBootSkeleton(host.ownerDocument, 'main', { flow: true }));
	}

	override dispose(): void {
		this.stateListener?.dispose();
		this.stateListener = undefined;
		this.blocksListener?.dispose();
		this.blocksListener = undefined;
		this.canvasListener?.dispose();
		this.canvasListener = undefined;
		// Park, never unmount: the next pane adopts the same canvas with its subtree.
		this.dshSurfaceService.parkMainCanvas();
		this.container = undefined;
		super.dispose();
	}
}
