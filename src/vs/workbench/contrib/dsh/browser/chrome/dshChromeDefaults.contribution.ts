/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { localize } from '../../../../../nls.js';
import { Extensions as ConfigurationExtensions, IConfigurationRegistry } from '../../../../../platform/configuration/common/configurationRegistry.js';
import { Registry } from '../../../../../platform/registry/common/platform.js';
import { LayoutSettings, ModernUIDensity } from '../../../../services/layout/browser/layoutService.js';
import { ThemeSettingDefaults, ThemeSettings } from '../../../../services/themes/common/workbenchThemeService.js';

/**
 * Product chrome defaults for DSH-IDE.
 *
 * Modern UI is the only shell: floating cards stay on; classic dual-mode is
 * abandoned. Trust banner / window border stay off so Restricted Mode chrome
 * does not stack a second frame on the Modern UI cards.
 *
 * Color theme defaults follow DSH Appearance (light/dark/system): only
 * Light/Dark 2026 + OS auto-detect. Live sync is `dshThemeSync`.
 */
Registry.as<IConfigurationRegistry>(ConfigurationExtensions.Configuration)
	.registerDefaultConfigurations([{
		overrides: {
			[LayoutSettings.MODERN_UI]: true,
			// DSH-IDE slim: frosted glass off by default (GPU/compositor cost); CSS stays.
			[LayoutSettings.MODERN_UI_FROSTED_GLASS]: false,
			[LayoutSettings.MODERN_UI_DENSITY]: ModernUIDensity.Default,
			'security.workspace.trust.banner': 'never',
			'security.workspace.trust.startupPrompt': 'never',
			'window.border': 'off',
			[ThemeSettings.COLOR_THEME]: ThemeSettingDefaults.COLOR_THEME_DARK,
			[ThemeSettings.PREFERRED_DARK_THEME]: ThemeSettingDefaults.COLOR_THEME_DARK,
			[ThemeSettings.PREFERRED_LIGHT_THEME]: ThemeSettingDefaults.COLOR_THEME_LIGHT,
			[ThemeSettings.DETECT_COLOR_SCHEME]: true,
		},
		source: localize('dshChromeDefaults.source', "DSH-IDE"),
	}]);
