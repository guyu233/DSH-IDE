/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { Event } from '../../../../base/common/event.js';
import { createDecorator } from '../../../../platform/instantiation/common/instantiation.js';

export const IDshSurfaceService = createDecorator<IDshSurfaceService>('dshSurfaceService');

/** Where the DSH client runtime currently is. */
export const enum DshSurfaceStatus {
	/** Fetching the boot table and replaying it. */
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

/** Handle of one SurfaceHost mount. The pane gets this and nothing else. */
export interface IDshSurfaceAttachment {
	layout(width: number, height: number): void;
	detach(): void;
}

/**
 * Official DSH slot names that the IDE adopts into workbench views.
 * Matches AppFrame columns from `@deepseek-ai/dsh-client-ui-layout`.
 */
export const DSH_SIDEBAR_SLOT = 'sidebar';

/** AppFrame `main` column (conversation / composer); Chat ViewPane compose root. */
export const DSH_MAIN_SLOT = 'main';

/** Mark on an IDE host that currently parents an adopted document portal. */
export const DSH_PORTAL_ADOPTED_ATTR = 'data-dsh-portal-adopted';

/**
 * Window-level DSH frontend runtime (ModuleLoader / Cordis / slots / React shell).
 *
 * Same class of infrastructure as views/layout: one instance per window.
 * Product shells (Chat conversation, Chat sidebar, Settings editor) are thin
 * hosts — they do not own globals or boot.
 *
 * Host kinds:
 * - SurfaceHost — parked shell via `ensureBooted` / optional `attach`
 * - SlotHost — `adoptBlock` / `parkBlock` / `releaseBlock` (`main` / `sidebar`)
 * - PortalHost — `findDocumentPortal` / `adoptPortal`
 */
export interface IDshSurfaceService {
	readonly _serviceBrand: undefined;

	readonly state: IDshSurfaceState;
	readonly onDidChangeState: Event<IDshSurfaceState>;

	/**
	 * Fires when the set of `[data-slot]` blocks under the shell root changes
	 * (including when AppFrame recreates the sidebar after a layout pass).
	 */
	readonly onDidChangeBlocks: Event<readonly string[]>;

	/**
	 * Local origin of the surface (`http://127.0.0.1:<port>`), for media and
	 * links a frontend wants to render. `undefined` until the first boot.
	 */
	readonly baseUrl: string | undefined;

	/**
	 * Ensure the window-level runtime exists and boot has been started.
	 * Creates a hidden parking host when no SurfaceHost has attached yet.
	 * Resolves when status is Ready or Error (does not throw on Error).
	 */
	ensureBooted(): Promise<IDshSurfaceState>;

	/**
	 * Mount / re-parent the client into `container` (SurfaceHost).
	 * Boot is started if needed; later calls only re-parent. Detach parks the
	 * host back under the service — it does not tear down Cordis/React.
	 */
	attach(container: HTMLElement): IDshSurfaceAttachment;

	/** Current official slot names present under the shell root. */
	listBlocks(): readonly string[];

	/** Live DOM for an official slot, or `undefined` if it is not mounted yet. */
	getBlock(slot: string): HTMLElement | undefined;

	/**
	 * Move a live slot node into `target` (keeps React ownership). Leaves a
	 * sentinel in the AppFrame so re-renders can be detected and re-adopted.
	 */
	adoptBlock(slot: string, target: HTMLElement): boolean;

	/**
	 * Move an adopted slot into a durable parking node under the surface host
	 * so ViewPane collapse / body remount does not destroy the React tree.
	 */
	parkBlock(slot: string): void;

	/** Return an adopted slot to its AppFrame sentinel (or remove the sentinel). */
	releaseBlock(slot: string): void;

	/**
	 * Find a Host `[data-document-portal]` matching `filter`
	 * (PortalHost — e.g. settings modal).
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
