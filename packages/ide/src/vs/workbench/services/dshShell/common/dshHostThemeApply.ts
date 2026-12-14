/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import type { DshHostThemePreference } from './dshThemeBridge.js';
import { ThemeSettingDefaults, ThemeSettings } from '../../themes/common/workbenchThemeService.js';

/**
 * Pure mapping from DSH Appearance → workbench theme settings.
 * Workbench keeps only Light/Dark 2026; `system` turns on OS auto-detect.
 */
export interface IDshHostThemeApplyPlan {
	readonly detectColorScheme: boolean;
	readonly colorTheme: string | undefined;
	readonly preferredDark: string;
	readonly preferredLight: string;
}

export function planDshHostThemeApply(preference: DshHostThemePreference): IDshHostThemeApplyPlan {
	const preferredDark = ThemeSettingDefaults.COLOR_THEME_DARK;
	const preferredLight = ThemeSettingDefaults.COLOR_THEME_LIGHT;
	if (preference === 'system') {
		return {
			detectColorScheme: true,
			colorTheme: undefined,
			preferredDark,
			preferredLight,
		};
	}
	return {
		detectColorScheme: false,
		colorTheme: preference === 'dark' ? preferredDark : preferredLight,
		preferredDark,
		preferredLight,
	};
}

/** Setting keys touched by the Host→workbench theme applier. */
export const DSH_HOST_THEME_SETTING_KEYS = [
	ThemeSettings.DETECT_COLOR_SCHEME,
	ThemeSettings.COLOR_THEME,
	ThemeSettings.PREFERRED_DARK_THEME,
	ThemeSettings.PREFERRED_LIGHT_THEME,
] as const;
