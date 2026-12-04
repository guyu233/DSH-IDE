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
	/** The door could not be reached; `message` is user-facing. */
	Error = 'error',
}

export interface IDshSurfaceState {
	readonly status: DshSurfaceStatus;
	readonly message?: string;
}

/**
 * Official DSH slot names mounted into conversation / sidebar ViewPanes.
 * Matches compose-shell columns from `@deepseek-ai/dsh-client-ui-layout`.
 */
export const DSH_SIDEBAR_SLOT = 'sidebar';

/** Conversation column (`main`); Chat ViewPane host. */
export const DSH_MAIN_SLOT = 'main';

/** Mark on an IDE host that currently parents an adopted document portal. */
export const DSH_PORTAL_ADOPTED_ATTR = 'data-dsh-portal-adopted';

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
	 * Register the conversation ViewPane canvas. ComposeShell portals `main` here.
	 */
	mountMainCanvas(container: HTMLElement): void;

	/** Clear conversation canvas registration (React tree may stay alive). */
	unmountMainCanvas(container?: HTMLElement): void;

	/**
	 * Register the sidebar ViewPane canvas. ComposeShell portals `sidebar` here.
	 */
	mountSidebarCanvas(container: HTMLElement): void;

	/** Clear sidebar canvas registration. */
	unmountSidebarCanvas(container?: HTMLElement): void;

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
	 * the Host, then asks the panel to try the door once more.
	 */
	retry(): void;

	/**
	 * Ask the Host to show its IDE window, then boot again once it has had time
	 * to answer. The renderer cannot reach the door, so this is the only way a
	 * button in the panel can start the Host.
	 */
	open(): void;
}
