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
 * Chat host: SlotHost adopting AppFrame `[data-slot="main"]`.
 * The shell stays parked; offline UX lives in shell chrome.
 */
export class DshChatViewPane extends ViewPane {

	private container: HTMLElement | undefined;
	private stateListener: IDisposable | undefined;
	private blocksListener: IDisposable | undefined;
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

		if (this.adopted) {
			this.dshSurfaceService.parkBlock(DSH_MAIN_SLOT);
		}
		clearNode(parent);
		parent.classList.add('chat-viewpane', 'dsh-hosted', 'dsh-compose');
		parent.style.position = 'relative';
		parent.style.padding = '0';
		parent.style.overflow = 'hidden';

		const host = append(parent, $('.dsh-main-adopt-host'));
		host.style.cssText = 'position:absolute;inset:0;overflow:hidden;min-width:0;min-height:0;';
		this.container = host;

		void this.dshSurfaceService.ensureBooted();

		this.stateListener?.dispose();
		this.blocksListener?.dispose();
		this.stateListener = this.dshSurfaceService.onDidChangeState(() => this.tryAdoptMain());
		this.blocksListener = this.dshSurfaceService.onDidChangeBlocks(() => this.tryAdoptMain());
		this._register(this.onDidChangeBodyVisibility(visible => {
			if (visible) {
				this.tryAdoptMain();
			} else if (this.adopted) {
				this.dshSurfaceService.parkBlock(DSH_MAIN_SLOT);
			}
		}));
		this.tryAdoptMain();
		this.renderComposePlaceholder();
	}

	protected override layoutBody(height: number, width: number): void {
		super.layoutBody(height, width);
		if (width === this.lastLayoutW && height === this.lastLayoutH) {
			return;
		}
		this.lastLayoutW = width;
		this.lastLayoutH = height;
		const host = this.container;
		if (host) {
			host.style.setProperty('width', `${width}px`, 'important');
			host.style.setProperty('height', `${height}px`, 'important');
		}
		const block = this.dshSurfaceService.getBlock(DSH_MAIN_SLOT);
		if (block && host?.contains(block)) {
			block.style.setProperty('width', `${width}px`, 'important');
			block.style.setProperty('height', `${height}px`, 'important');
			block.style.setProperty('max-width', 'none', 'important');
			block.style.setProperty('max-height', 'none', 'important');
			block.style.setProperty('flex', '1 1 auto', 'important');
		}
	}

	private tryAdoptMain(): void {
		const host = this.container;
		if (!host) {
			return;
		}
		if (this.dshSurfaceService.adoptBlock(DSH_MAIN_SLOT, host)) {
			this.adopted = true;
			this.renderComposePlaceholder();
			return;
		}
		this.adopted = false;
		this.renderComposePlaceholder();
	}

	private renderComposePlaceholder(): void {
		const host = this.container;
		if (!host) {
			return;
		}
		host.querySelector('.dsh-main-placeholder')?.remove();
		if (this.adopted || this.dshSurfaceService.getBlock(DSH_MAIN_SLOT)) {
			return;
		}
		const placeholder = append(host, $('.dsh-main-placeholder'));
		placeholder.style.cssText = 'position:absolute;inset:0;display:flex;align-items:flex-end;padding:16px;box-sizing:border-box;background:var(--vscode-editor-background);color:var(--vscode-descriptionForeground);font-family:var(--vscode-font-family);font-size:12px;';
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
		if (this.adopted) {
			this.dshSurfaceService.parkBlock(DSH_MAIN_SLOT);
			this.adopted = false;
		}
		this.container = undefined;
		super.dispose();
	}
}
