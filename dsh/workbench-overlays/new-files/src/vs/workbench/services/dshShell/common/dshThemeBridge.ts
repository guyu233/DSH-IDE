/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

/**
 * Single theme root registry + Host→workbench preference applier for DSH-IDE.
 *
 * ThemePresenter and scoped shell CSS write only to these roots — never
 * `document.body` / workbench chrome. No body-observer fallback path.
 *
 * DSH Appearance (`light` | `dark` | `system`) owns both Host UI and the
 * workbench chrome: ui-layout AppFrame calls {@link IDshThemeBridge.applyHostPreference}
 * on every `theme/change`; the IDE applier maps that onto Light/Dark 2026 +
 * `window.autoDetectColorScheme`.
 *
 * `getColorScheme` still mirrors the workbench ColorTheme so Host `system`
 * preference paints against the same resolved scheme as the chrome (OS-driven
 * when auto-detect is on).
 */

export const DSH_THEME_GLOBAL = '__DSH_IDE_THEME__';

export type DshIdeColorScheme = 'light' | 'dark';

/** Host Appearance preference — the only product theme knob. */
export type DshHostThemePreference = 'light' | 'dark' | 'system';

export interface IDshThemeBridge {
	getRoots(): readonly HTMLElement[];
	/**
	 * Theme-bearing mount for Menu / Modal / Tooltip / Toast portals.
	 * Absent until the surface installs the floating portal host.
	 */
	getFloatingPortalRoot(): HTMLElement | undefined;
	/** Workbench-resolved scheme for Host `system` preference paint. */
	getColorScheme(): DshIdeColorScheme;
	subscribe(listener: () => void): () => void;
	notify(): void;
	/**
	 * Host → IDE: apply Appearance preference to the workbench.
	 * No-op until {@link setHostPreferenceApplier} is installed.
	 */
	applyHostPreference(preference: DshHostThemePreference): void;
	/** IDE registers the workbench mapper; replays last Host preference if any. */
	setHostPreferenceApplier(applier: ((preference: DshHostThemePreference) => void) | undefined): void;
	/** Last preference Host asked to apply (undefined before first Host paint). */
	getLastHostPreference(): DshHostThemePreference | undefined;
}

export function isDshHostThemePreference(value: unknown): value is DshHostThemePreference {
	return value === 'light' || value === 'dark' || value === 'system';
}

export function createDshThemeBridge(
	getRoots: () => readonly HTMLElement[],
	getColorScheme: () => DshIdeColorScheme,
	getFloatingPortalRoot: () => HTMLElement | undefined = () => undefined,
): IDshThemeBridge {
	const listeners = new Set<() => void>();
	let applier: ((preference: DshHostThemePreference) => void) | undefined;
	let lastHostPreference: DshHostThemePreference | undefined;
	return {
		getRoots,
		getFloatingPortalRoot,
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
		applyHostPreference(preference) {
			if (!isDshHostThemePreference(preference)) {
				return;
			}
			lastHostPreference = preference;
			applier?.(preference);
		},
		setHostPreferenceApplier(next) {
			applier = next;
			if (next && lastHostPreference !== undefined) {
				next(lastHostPreference);
			}
		},
		getLastHostPreference() {
			return lastHostPreference;
		},
	};
}

export function installDshThemeBridge(bridge: IDshThemeBridge): void {
	(globalThis as Record<string, unknown>)[DSH_THEME_GLOBAL] = bridge;
}

export function getDshThemeBridge(): IDshThemeBridge | undefined {
	const value = (globalThis as Record<string, unknown>)[DSH_THEME_GLOBAL];
	if (value && typeof value === 'object' && Object.hasOwn(value, 'getRoots')) {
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
