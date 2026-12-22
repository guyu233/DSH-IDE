/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { Event } from '../../../../base/common/event.js';
import { createDecorator } from '../../../../platform/instantiation/common/instantiation.js';
import type { IDshRightbarTabs } from './dshCanvasBridge.js';

export const IDshSurfaceService = createDecorator<IDshSurfaceService>('dshSurfaceService');

/** Where the DSH client runtime currently is. */
export const enum DshSurfaceStatus {
	/** Fetching the boot table and mounting the official shell. */
	Booting = 'booting',
	/** The client owns the container. */
	Ready = 'ready',
	/** Hard boot failure (no shell assets). EditorPeer/mux outages stay Ready + status-bar chrome. */
	Error = 'error',
}

export interface IDshSurfaceState {
	readonly status: DshSurfaceStatus;
	readonly message?: string;
}

/**
 * Official DSH slot names rendered by the embedded ui-layout AppFrame.
 * `sidebar` and `main` render inline in the frame (AuxBar ViewPane host box);
 * `rightbar` is portalled into the IDE editor-tab canvas.
 */
export const DSH_SIDEBAR_SLOT = 'sidebar';

/** Conversation column (`main`); inline inside the frame. */
export const DSH_MAIN_SLOT = 'main';

/** Official DSH right panel (`rightbar`); editor-tab CanvasHost. */
export const DSH_RIGHTBAR_SLOT = 'rightbar';

/** Mark on an IDE host that currently parents an adopted document portal. */
export const DSH_PORTAL_ADOPTED_ATTR = 'data-dsh-portal-adopted';

/** Mark on the window-level floating portal host (menus / modals / tooltips). */
export const DSH_FLOATING_PORTAL_ATTR = 'data-dsh-floating-portal';

/**
 * Single theme-host marker. The scoped stylesheet rewrite and
 * `DshSurfaceService.collectThemeRoots()` both key off this one attribute;
 * domain markers (`data-dsh-shell`, `data-dsh-canvas`, `data-dsh-portal-adopted`,
 * `data-dsh-floating-portal`, `data-dsh-body-theme-orphan`) keep only their
 * semantic roles. Registered exclusively through `markThemeHost(el)`.
 */
export const DSH_THEME_HOST_ATTR = 'data-dsh-theme-host';

/**
 * Mark on a direct `document.body` child that third-party UI portaled without
 * `getFloatingPortalRoot` (IDE-DEF-04). Included in theme roots so tokens reach
 * the overlay without treating bare `body` as a ThemePresenter host.
 */
export const DSH_BODY_THEME_ORPHAN_ATTR = 'data-dsh-body-theme-orphan';

/**
 * Window-level DSH frontend runtime (ModuleLoader / Cordis / slots / React shell).
 *
 * Product ViewPanes (conversation, sidebar, settings) are thin hosts: they
 * register a DOM node or adopt a settings portal. They do not own boot or
 * invent a separate data plane.
 */
export interface IDshSurfaceService {
	readonly _serviceBrand: undefined;

	/** The window-level rightbar adapter published by DSH `ui-sidebar-right`. */
	readonly rightbarTabs: IDshRightbarTabs | undefined;

	readonly state: IDshSurfaceState;
	readonly onDidChangeState: Event<IDshSurfaceState>;

	/**
	 * Fires when the set of `[data-slot]` blocks under the shell / panel hosts changes.
	 */
	readonly onDidChangeBlocks: Event<readonly string[]>;

	/** Fires when the host mount or the rightbar editor canvas registration changes. */
	readonly onDidChangeCanvases: Event<void>;

	/**
	 * Ensure the window-level runtime exists and boot has been started.
	 * The host parks in a zero-box node when no ViewPane is showing it.
	 * Resolves when status is Ready or Error (does not throw on Error).
	 */
	ensureBooted(): Promise<IDshSurfaceState>;

	/** Current official slot names present under the shell root / panel hosts. */
	listBlocks(): readonly string[];

	/** Live DOM for an official slot, or `undefined` if it is not mounted yet. */
	getBlock(slot: string): HTMLElement | undefined;

	/**
	 * Single registration entry for DSH theme hosts: stamps
	 * {@link DSH_THEME_HOST_ATTR} and notifies the theme bridge when the node
	 * newly becomes a theme host. Never call for `document.body` or IDE chrome.
	 */
	markThemeHost(el: HTMLElement): void;

	/** Remove a theme-host registration (the node leaves the DSH document). */
	unmarkThemeHost(el: HTMLElement): void;

	/** The window-level rightbar canvas (editor tab). */
	getRightbarCanvas(): HTMLElement;

	/** Register the rightbar canvas with the ui-layout canvas bridge. */
	mountRightbarCanvas(canvas: HTMLElement): void;

	/** Move the rightbar canvas out of a disposed editor into surface parking. */
	parkRightbarCanvas(): void;

	/**
	 * The single DSH host element (`.dsh-surface-host`). Every DSH surface is
	 * rendered inside this one tree: the embedded AppFrame grid, its inline
	 * sidebar/main columns and the floating portal roots.
	 */
	getSurfaceHost(): HTMLElement;

	/**
	 * Put the host inside the visible Workbench container (the AuxBar ViewPane
	 * body) and make sure boot has started. The same node is re-parented, so the
	 * DSH subtree is never remounted.
	 */
	mountSurfaceHost(parent: HTMLElement): void;

	/**
	 * Keep the host alive in the zero-box parking node when no ViewPane shows it.
	 */
	parkSurfaceHost(): void;
	/**
	 * Find a Host `[data-document-portal]` matching `filter`
	 * (e.g. settings modal).
	 */
	findDocumentPortal(filter: (portal: HTMLElement) => boolean): HTMLElement | undefined;

	/**
	 * Reparent a document portal into `target` and mark the target as the
	 * portal host. Returns false if `portal` is not connected.
	 */
	adoptPortal(portal: HTMLElement, target: HTMLElement): boolean;

	/** True when `portal` is currently under an IDE portal host mark. */
	isPortalAdopted(portal: HTMLElement): boolean;

	/**
	 * Boot again after a failure. Used by the "open DSH" button: the user starts
	 * the Host, then asks the panel to try the peer once more.
	 */
	retry(): void;

	/**
	 * Ask the Host to show its IDE window, then boot again once it has had time
	 * to answer. The renderer cannot reach the peer, so this is the only way a
	 * button in the panel can start the Host.
	 */
	open(): void;
}
