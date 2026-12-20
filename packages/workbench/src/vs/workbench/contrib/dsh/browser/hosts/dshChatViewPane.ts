/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { clearNode } from '../../../../../base/browser/dom.js';
import { Orientation } from '../../../../../base/browser/ui/sash/sash.js';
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
import { DSH_CHAT_MIN_WIDTH, DSH_CHAT_MIN_HEIGHT } from '../../../../services/dshShell/common/dshSidebarLayout.js';
import { IDshSurfaceService } from '../../../../services/dshSurface/common/dshSurface.js';
import '../media/dshChatViewPane.css';

/**
 * Single AuxBar Chat ViewPane: the host box of the DSH surfaces.
 *
 * WB-Q4/Q13 — this pane is a thin container. It mounts the ONE embedded DSH
 * host (`.dsh-surface-host`) into its body; the official ui-layout AppFrame
 * renders its real grid (sidebar | conversation) inside that box and measures
 * the box with its own ResizeObserver. No in-pane split, sash, synthetic width
 * or one-shot AuxBar widening lives here any more.
 */
export class DshChatViewPane extends ViewPane {

	private surfaceMounted = false;
	private bodyParent: HTMLElement | undefined;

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
		// `minimumBodySize` is along the pane's layout axis: height in the vertical
		// AuxBar, width in a horizontal Panel. Use the height floor for the AuxBar
		// so the pane shrinks with its host instead of overflowing at short heights
		// (G14).
		this.minimumBodySize = this.orientation === Orientation.VERTICAL ? DSH_CHAT_MIN_HEIGHT : DSH_CHAT_MIN_WIDTH;
	}

	protected override renderBody(parent: HTMLElement): void {
		super.renderBody(parent);

		clearNode(parent);
		this.bodyParent = parent;
		parent.classList.add('chat-viewpane', 'dsh-hosted', 'dsh-compose', 'dsh-hostbox');

		void this.dshSurfaceService.ensureBooted();
		this.mountSurface();

		this._register(this.onDidChangeBodyVisibility(visible => {
			if (visible) {
				this.mountSurface();
			} else {
				this.dshSurfaceService.parkSurfaceHost();
				this.surfaceMounted = false;
			}
		}));
	}

	private mountSurface(): void {
		const parent = this.bodyParent;
		if (!parent) {
			return;
		}
		this.dshSurfaceService.mountSurfaceHost(parent);
		this.surfaceMounted = true;
	}

	override dispose(): void {
		if (this.surfaceMounted) {
			this.dshSurfaceService.parkSurfaceHost();
			this.surfaceMounted = false;
		}
		this.bodyParent = undefined;
		super.dispose();
	}
}

/** Narrow helper for commands / layout bridge without importing ViewPane guts. */
export function asDshChatViewPane(view: unknown): DshChatViewPane | undefined {
	return view instanceof DshChatViewPane ? view : undefined;
}
