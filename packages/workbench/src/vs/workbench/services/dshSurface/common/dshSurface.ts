/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { Event } from '../../../../base/common/event.js';
import { createDecorator } from '../../../../platform/instantiation/common/instantiation.js';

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
 * Official DSH slot names mounted into conversation / sidebar ViewPanes.
 * Matches ui-layout AppFrame columns from `@deepseek-ai/dsh-client-ui-layout`.
 */
export const DSH_SIDEBAR_SLOT = 'sidebar';

/** Conversation column (`main`); Chat ViewPane host. */
export const DSH_MAIN_SLOT = 'main';

/** Official DSH right panel (`rightbar`); editor-tab CanvasHost. */
export const DSH_RIGHTBAR_SLOT = 'rightbar';

/** Mark on an IDE host that currently parents an adopted document portal. */
export const DSH_PORTAL_ADOPTED_ATTR = 'data-dsh-portal-adopted';

/** Mark on the window-level floating portal host (menus / modals / tooltips). */
export const DSH_FLOATING_PORTAL_ATTR = 'data-dsh-floating-portal';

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

	readonly state: IDshSurfaceState;
	readonly onDidChangeState: Event<IDshSurfaceState>;

	/**
	 * Fires when the set of `[data-slot]` blocks under the shell / panel hosts changes.
	 */
	readonly onDidChangeBlocks: Event<readonly string[]>;

	/** Fires when conversation/sidebar canvas registration changes. */
	readonly onDidChangeCanvases: Event<void>;

	/**
	 * Ensure the window-level runtime exists and boot has been started.
	 * Creates a hidden parking host when no product panel has mounted yet.
	 * Resolves when status is Ready or Error (does not throw on Error).
	 */
	ensureBooted(): Promise<IDshSurfaceState>;

	/** Current official slot names present under the shell root / panel hosts. */
	listBlocks(): readonly string[];

	/** Live DOM for an official slot, or `undefined` if it is not mounted yet. */
	getBlock(slot: string): HTMLElement | undefined;

	/**
	 * The window-level conversation canvas node. It outlives every ViewPane:
	 * panes re-parent this same node, so ui-layout AppFrame's portal keeps its
	 * container and the DSH subtree is never remounted.
	 */
	getMainCanvas(): HTMLElement;

	/** The window-level left session-sidebar canvas (AuxBar ViewPane). */
	getSidebarCanvas(): HTMLElement;

	/** The window-level rightbar canvas (editor tab). */
	getRightbarCanvas(): HTMLElement;

	/**
	 * Register the conversation canvas with the ui-layout canvas bridge. Repeated
	 * calls with the same node are no-ops.
	 */
	mountMainCanvas(canvas: HTMLElement): void;

	/**
	 * Move the conversation canvas out of a disposed pane into surface parking.
	 * Registration and the React subtree stay alive for the next pane.
	 */
	parkMainCanvas(): void;

	/** Register the left session-sidebar canvas with the ui-layout canvas bridge. */
	mountSidebarCanvas(canvas: HTMLElement): void;

	/** Move the left session-sidebar canvas out of a disposed pane into surface parking. */
	parkSidebarCanvas(): void;

	/** Register the rightbar canvas with the ui-layout canvas bridge. */
	mountRightbarCanvas(canvas: HTMLElement): void;

	/** Move the rightbar canvas out of a disposed editor into surface parking. */
	parkRightbarCanvas(): void;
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
