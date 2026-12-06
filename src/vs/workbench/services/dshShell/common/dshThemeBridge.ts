/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

/**
 * Single theme root registry for DSH-IDE.
 *
 * ThemePresenter and scoped shell CSS write only to these roots — never
 * `document.body` / workbench chrome. No body-observer fallback path.
 *
 * `getColorScheme` follows the workbench ColorTheme so Host `system`
 * preference does not resolve against OS light while the IDE is dark
 * (that mismatch paints frosted light panels over a dark AuxBar).
 */

export const DSH_THEME_GLOBAL = '__DSH_IDE_THEME__';

export type DshIdeColorScheme = 'light' | 'dark';

export interface IDshThemeBridge {
	getRoots(): readonly HTMLElement[];
	/** Workbench-resolved scheme for Host `system` preference. */
	getColorScheme(): DshIdeColorScheme;
	subscribe(listener: () => void): () => void;
	notify(): void;
}

export function createDshThemeBridge(
	getRoots: () => readonly HTMLElement[],
	getColorScheme: () => DshIdeColorScheme,
): IDshThemeBridge {
	const listeners = new Set<() => void>();
	return {
		getRoots,
		getColorScheme,
		subscribe(listener) {
			listeners.add(listener);
			return () => { listeners.delete(listener); };
		},
		notify() {
			for (const listener of [...listeners]) {
				listener();
			}
		},
	};
}

export function installDshThemeBridge(bridge: IDshThemeBridge): void {
	(globalThis as Record<string, unknown>)[DSH_THEME_GLOBAL] = bridge;
}

export function getDshThemeBridge(): IDshThemeBridge | undefined {
	const value = (globalThis as Record<string, unknown>)[DSH_THEME_GLOBAL];
	if (value && typeof value === 'object' && 'getRoots' in (value as object)) {
		return value as IDshThemeBridge;
	}
	return undefined;
}

export function clearDshThemeBridge(bridge?: IDshThemeBridge): void {
	const g = globalThis as Record<string, unknown>;
	if (bridge === undefined || g[DSH_THEME_GLOBAL] === bridge) {
		delete g[DSH_THEME_GLOBAL];
	}
}
