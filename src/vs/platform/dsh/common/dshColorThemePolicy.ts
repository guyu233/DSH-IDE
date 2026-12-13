/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

/**
 * DSH-IDE color-theme policy: Appearance (light/dark/system) owns chrome colors.
 * Workbench keeps only these settingsIds as the coloring engine.
 */

import type { IExtensionManifest } from '../../extensions/common/extensions.js';
import { DSH_STOCK_COLOR_THEME_DISABLED } from './dshProductGuards.js';

/** Product Light/Dark pair driven by DSH Appearance. */
export const DSH_ALLOWED_COLOR_THEME_SETTINGS_IDS = Object.freeze([
	'Dark 2026',
	'Light 2026',
	/** High-contrast fallbacks for window.autoDetectHighContrast only. */
	'Default High Contrast',
	'Default High Contrast Light',
] as const);

const ALLOWED = new Set<string>(DSH_ALLOWED_COLOR_THEME_SETTINGS_IDS);

/** System extension id that ships the allowlisted color themes. */
export const DSH_ALLOWED_COLOR_THEME_EXTENSION_ID = 'vscode.theme-defaults';

export function isDshAllowedColorThemeSettingsId(settingsId: string | undefined | null): boolean {
	return typeof settingsId === 'string' && ALLOWED.has(settingsId);
}

export function isColorThemeContributingExtension(manifest: IExtensionManifest | undefined | null): boolean {
	const themes = manifest?.contributes?.themes;
	return Array.isArray(themes) && themes.length > 0;
}

/**
 * True when a user/gallery/VSIX install of this manifest must be refused.
 * System `vscode.theme-defaults` is allowlisted; stock Color Theme product is off.
 */
export function shouldRefuseColorThemeExtensionInstall(
	manifest: IExtensionManifest | undefined | null,
	extensionId?: string,
): boolean {
	if (!DSH_STOCK_COLOR_THEME_DISABLED) {
		return false;
	}
	if (!isColorThemeContributingExtension(manifest)) {
		return false;
	}
	const id = (extensionId ?? `${manifest?.publisher}.${manifest?.name}`).toLowerCase();
	if (id === DSH_ALLOWED_COLOR_THEME_EXTENSION_ID) {
		return false;
	}
	// Built-in / system scans are not installs; callers must skip ExtensionType.System.
	return true;
}

export const DSH_COLOR_THEME_INSTALL_REFUSE_MESSAGE =
	'DSH-IDE 颜色主题由 DSH Appearance（浅色 / 深色 / 跟随系统）统一管理，不能安装颜色主题扩展。';
