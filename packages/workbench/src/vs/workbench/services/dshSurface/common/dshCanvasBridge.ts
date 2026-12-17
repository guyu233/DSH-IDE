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

export interface IDshCanvasBridge {
	main: HTMLElement | undefined;
	sidebar: HTMLElement | undefined;
	rightbar: HTMLElement | undefined;
	subscribe(listener: () => void): () => void;
	setMain(el: HTMLElement | undefined): void;
	setSidebar(el: HTMLElement | undefined): void;
	setRightbar(el: HTMLElement | undefined): void;
}

export function createDshCanvasBridge(): IDshCanvasBridge {
	let main: HTMLElement | undefined;
	let sidebar: HTMLElement | undefined;
	let rightbar: HTMLElement | undefined;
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
			if (rightbar === el) {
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
