/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

/**
 * Bridge between IDE ViewPane / editor canvases and the in-tree ui-layout AppFrame.
 *
 * ComposeShell reads `globalThis[DSH_CANVAS_GLOBAL]` and portals `sidebar` /
 * `main` / `rightbar` into the registered containers. Product panels never
 * reparent React DOM (no SlotHost adopt).
 */

export const DSH_CANVAS_GLOBAL = '__DSH_IDE_CANVAS__';

/** One registered tool page published by the DSH-side rightbar dockkit. */
export interface IDshRightbarKind {
	readonly kind: string;
	/** Localized tab title from the rightbar registry. */
	readonly title: string;
	/** Optional codicon id; IDE keeps a kind->icon fallback table. */
	readonly icon?: string;
}

/**
 * Published by DSH `ui-sidebar-right` (`rightbarTabs` adapter) and consumed by
 * the Workbench editor-tab mirror. `kinds` is the single source of truth.
 */
export interface IDshRightbarTabs {
	readonly kinds: readonly IDshRightbarKind[];
	open(kind: string): void;
	close(kind: string): void;
	park(): void;
	subscribe(listener: () => void): () => void;
}

export interface IDshCanvasBridge {
	main: HTMLElement | undefined;
	sidebar: HTMLElement | undefined;
	rightbar: HTMLElement | undefined;
	readonly rightbarTabs: IDshRightbarTabs | undefined;
	subscribe(listener: () => void): () => void;
	setMain(el: HTMLElement | undefined): void;
	setSidebar(el: HTMLElement | undefined): void;
	setRightbar(el: HTMLElement | undefined): void;
	setRightbarTabs(tabs: IDshRightbarTabs | undefined): void;
}

export function createDshCanvasBridge(): IDshCanvasBridge {
	let main: HTMLElement | undefined;
	let sidebar: HTMLElement | undefined;
	let rightbar: HTMLElement | undefined;
	let rightbarTabs: IDshRightbarTabs | undefined;
	const listeners = new Set<() => void>();

	const notify = (): void => {
		for (const listener of [...listeners]) {
			listener();
		}
	};

	return {
		get main() { return main; },
		get sidebar() { return sidebar; },
		get rightbar() { return rightbar; },
		get rightbarTabs() { return rightbarTabs; },
		subscribe(listener) {
			listeners.add(listener);
			return () => { listeners.delete(listener); };
		},
		setMain(el) {
			if (main === el) {
				return;
			}
			if (main) {
				delete main.dataset.dshCanvas;
			}
			main = el;
			if (main) {
				main.dataset.dshCanvas = 'main';
			}
			notify();
		},
		setSidebar(el) {
			if (sidebar === el) {
				return;
			}
			if (sidebar) {
				delete sidebar.dataset.dshCanvas;
			}
			sidebar = el;
			if (sidebar) {
				sidebar.dataset.dshCanvas = 'sidebar';
			}
			notify();
		},
		setRightbar(el) {
			// The canvas is created once and stays registered for the window.
			// Parking only reparents the node; never unregister the portal target.
			if (!el || rightbar === el) {
				return;
			}
			if (rightbar) {
				delete rightbar.dataset.dshCanvas;
			}
			rightbar = el;
			if (rightbar) {
				rightbar.dataset.dshCanvas = 'rightbar';
			}
			notify();
		},
		setRightbarTabs(tabs) {
			if (rightbarTabs === tabs) {
				return;
			}
			rightbarTabs = tabs;
			notify();
		},
	};
}

export function installDshCanvasBridge(bridge: IDshCanvasBridge): void {
	(globalThis as Record<string, unknown>)[DSH_CANVAS_GLOBAL] = bridge;
}

export function getDshCanvasBridge(): IDshCanvasBridge | undefined {
	const value = (globalThis as Record<string, unknown>)[DSH_CANVAS_GLOBAL];
	if (value && typeof value === 'object' && Object.hasOwn(value, 'subscribe')) {
		return value as IDshCanvasBridge;
	}
	return undefined;
}
