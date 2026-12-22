/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { localize } from '../../../../../nls.js';
import { ConfigurationScope, Extensions as ConfigurationExtensions, IConfigurationRegistry } from '../../../../../platform/configuration/common/configurationRegistry.js';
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
 *
 * Command Center / window title (Cursor-like): compose ONLY via `window.title`
 * template variables — never hardcode app name, "Modified", or file names.
 * Overriding the default makes `isCustomTitleFormat()` true so the title-bar
 * Command Center label tracks `getWindowTitle()` (active file + workspace +
 * app + editor state) when the focused editor changes.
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
			// Keep Command Center visible; label follows window.title below.
			'window.commandCenter': true,
			// Cursor-like composition. Variables resolve from workbench services /
			// product.json — do not substitute literals for appName or state.
			'window.title': '${dirty}${activeEditorShort}${separator}${rootName}${separator}${appName}${separator}${activeEditorState}',
			// WB-Q23 (A): the default product layout keeps the right full-height
			// Auxiliary Bar visible in a workspace; the Terminal stays collapsed and
			// Settings/rightbar/plugin-manager open only on demand.
			'workbench.secondarySideBar.defaultVisibility': 'visibleInWorkspace',
			[ThemeSettings.COLOR_THEME]: ThemeSettingDefaults.COLOR_THEME_DARK,
			[ThemeSettings.PREFERRED_DARK_THEME]: ThemeSettingDefaults.COLOR_THEME_DARK,
			[ThemeSettings.PREFERRED_LIGHT_THEME]: ThemeSettingDefaults.COLOR_THEME_LIGHT,
			[ThemeSettings.DETECT_COLOR_SCHEME]: true,
		},
		source: localize('dshChromeDefaults.source', "DSH-IDE"),
	}]);

/**
 * Host connection settings migrated out of `contrib/chat` (R-22).
 *
 * `dsh.hostBaseUrl` used to live in `chat.shared.contribution.ts`; it is written
 * automatically by the DSH-IDE plugin and read by the Host bridge, so it must
 * outlive the chat skeleton.
 */
Registry.as<IConfigurationRegistry>(ConfigurationExtensions.Configuration)
	.registerConfiguration({
		properties: {
			'dsh.hostBaseUrl': {
				type: 'string',
				default: '',
				scope: ConfigurationScope.APPLICATION,
				markdownDescription: localize('dsh.hostBaseUrl', "Address of the DeepSeek Harness host (written automatically by the DSH-IDE plugin)."),
			},
		},
	});
