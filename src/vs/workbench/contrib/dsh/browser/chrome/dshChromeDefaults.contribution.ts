/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { localize } from '../../../../../nls.js';
import { Extensions as ConfigurationExtensions, IConfigurationRegistry } from '../../../../../platform/configuration/common/configurationRegistry.js';
import { Registry } from '../../../../../platform/registry/common/platform.js';
import { LayoutSettings, ModernUIDensity } from '../../../../services/layout/browser/layoutService.js';

/**
 * Product chrome defaults for DSH-IDE.
 *
 * Modern UI is the only shell: floating cards stay on; classic dual-mode is
 * abandoned. Trust banner / window border stay off so Restricted Mode chrome
 * does not stack a second frame on the Modern UI cards.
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
		},
		source: localize('dshChromeDefaults.source', "DSH-IDE"),
	}]);
