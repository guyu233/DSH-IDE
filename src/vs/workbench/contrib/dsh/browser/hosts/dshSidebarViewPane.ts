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
import { createDshBootSkeleton } from '../../../../services/dshShell/electron-browser/dshShellChrome.js';
import {
	DSH_SIDEBAR_SLOT,
	DshSurfaceStatus,
	IDshSurfaceService,
} from '../../../../services/dshSurface/common/dshSurface.js';

/**
 * CanvasHost for the official DSH left `sidebar` (session / workspace list).
 * Lives in the Auxiliary Bar beside conversation — not an editor tab.
 */
export class DshSidebarViewPane extends ViewPane {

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
		// Soft floor so the AuxBar can shrink the session column continuously
		// (stock sessions min for side-by-side is 200; snap-hide is half of that).
		// Comfortable width is enforced by layout policy, not SplitView mins.
		this.minimumBodySize = 100;
	}

	protected override renderBody(parent: HTMLElement): void {
		super.renderBody(parent);

		clearNode(parent);
		parent.classList.add('dsh-sidebar-viewpane', 'dsh-hosted', 'dsh-compose', 'dsh-canvas-host');
		parent.style.cssText = 'position:relative;padding:0;overflow:hidden;height:100%;min-height:0;display:flex;flex-direction:column;';

		const host = this.dshSurfaceService.getSidebarCanvas();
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
		}));
		this.mountCanvas();
		this.renderComposePlaceholder();
	}

	private mountCanvas(): void {
		const host = this.container;
		if (!host) {
			return;
		}
		this.dshSurfaceService.mountSidebarCanvas(host);
		this.renderComposePlaceholder();
	}

	private renderComposePlaceholder(): void {
		const host = this.container;
		if (!host) {
			return;
		}
		host.querySelector('.dsh-sidebar-placeholder')?.remove();
		if (this.dshSurfaceService.getBlock(DSH_SIDEBAR_SLOT)) {
			return;
		}
		const status = this.dshSurfaceService.state.status;
		if (status === DshSurfaceStatus.Error) {
			const placeholder = append(host, $('.dsh-sidebar-placeholder'));
			placeholder.style.cssText = 'position:relative;flex:1 1 auto;min-height:0;width:100%;height:100%;overflow:hidden;display:flex;align-items:center;justify-content:center;opacity:0.55;font-size:12px;';
			placeholder.textContent = this.dshSurfaceService.state.message ?? 'DSH';
			return;
		}
		const placeholder = append(host, $('.dsh-sidebar-placeholder'));
		placeholder.style.cssText = 'position:relative;flex:1 1 auto;min-height:0;width:100%;height:100%;overflow:hidden;';
		append(placeholder, createDshBootSkeleton(host.ownerDocument, 'sidebar', { flow: true }));
	}

	override dispose(): void {
		this.stateListener?.dispose();
		this.stateListener = undefined;
		this.blocksListener?.dispose();
		this.blocksListener = undefined;
		this.canvasListener?.dispose();
		this.canvasListener = undefined;
		this.dshSurfaceService.parkSidebarCanvas();
		this.container = undefined;
		super.dispose();
	}
}
