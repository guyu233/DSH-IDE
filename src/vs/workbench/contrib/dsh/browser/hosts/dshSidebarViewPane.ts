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
 * SlotHost for the official DSH `sidebar` slot.
 *
 * Adopts `[data-slot="sidebar"]` out of the shared AppFrame via
 * `IDshSurfaceService` (window runtime). Does not boot or own Cordis/React.
 */
export class DshSidebarViewPane extends ViewPane {

	private host: HTMLElement | undefined;
	private blocksListener: IDisposable | undefined;
	private stateListener: IDisposable | undefined;
	private adopted = false;
	private lastLayoutW = -1;
	private lastLayoutH = -1;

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
	}

	protected override renderBody(parent: HTMLElement): void {
		super.renderBody(parent);
		// Park before clearing so a remount does not destroy the React sidebar tree.
		if (this.adopted) {
			this.dshSurfaceService.parkBlock(DSH_SIDEBAR_SLOT);
		}
		clearNode(parent);
		parent.classList.add('dsh-sidebar-viewpane');
		parent.style.position = 'relative';
		parent.style.padding = '0';
		parent.style.overflow = 'hidden';

		const host = append(parent, $('.dsh-sidebar-adopt-host'));
		host.style.cssText = 'position:absolute;inset:0;overflow:hidden;min-width:0;min-height:0;';
		this.host = host;

		this.stateListener?.dispose();
		this.blocksListener?.dispose();
		this.stateListener = this.dshSurfaceService.onDidChangeState(() => this.tryAdopt());
		this.blocksListener = this.dshSurfaceService.onDidChangeBlocks(() => this.tryAdopt());
		this._register(this.onDidChangeBodyVisibility(visible => {
			if (visible) {
				this.tryAdopt();
			} else if (this.adopted) {
				this.dshSurfaceService.parkBlock(DSH_SIDEBAR_SLOT);
			}
		}));
		this.tryAdopt();
		this.renderPlaceholder();
	}

	protected override layoutBody(height: number, width: number): void {
		super.layoutBody(height, width);
		if (width === this.lastLayoutW && height === this.lastLayoutH) {
			return;
		}
		this.lastLayoutW = width;
		this.lastLayoutH = height;
		if (this.host) {
			this.host.style.setProperty('width', `${width}px`, 'important');
			this.host.style.setProperty('height', `${height}px`, 'important');
		}
		const block = this.dshSurfaceService.getBlock(DSH_SIDEBAR_SLOT);
		if (block && this.host?.contains(block)) {
			// Host SidebarRoot writes inline width from AppFrame on every React
			// render; !important keeps the adopted node matched to ViewPane.
			block.style.setProperty('width', `${width}px`, 'important');
			block.style.setProperty('height', `${height}px`, 'important');
			block.style.setProperty('max-width', 'none', 'important');
			block.style.setProperty('max-height', 'none', 'important');
		}
	}

	private tryAdopt(): void {
		const host = this.host;
		if (!host) {
			return;
		}
		if (this.dshSurfaceService.adoptBlock(DSH_SIDEBAR_SLOT, host)) {
			this.adopted = true;
			this.renderPlaceholder();
			return;
		}
		this.adopted = false;
		this.renderPlaceholder();
	}

	private renderPlaceholder(): void {
		const host = this.host;
		if (!host) {
			return;
		}
		host.querySelector('.dsh-sidebar-placeholder')?.remove();
		if (this.adopted || this.dshSurfaceService.getBlock(DSH_SIDEBAR_SLOT)) {
			return;
		}
		const placeholder = append(host, $('.dsh-sidebar-placeholder'));
		placeholder.style.cssText = 'position:absolute;inset:0;display:flex;flex-direction:column;gap:10px;padding:12px;box-sizing:border-box;background:var(--vscode-sideBar-background);color:var(--vscode-descriptionForeground);font-family:var(--vscode-font-family);';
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
			// Keep a visible pane chrome; disconnect must not feel like “no page”.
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
		if (this.adopted) {
			// Park (don't release) so a remount can re-adopt; surface teardown releases.
			this.dshSurfaceService.parkBlock(DSH_SIDEBAR_SLOT);
			this.adopted = false;
		}
		this.host = undefined;
		super.dispose();
	}
}
