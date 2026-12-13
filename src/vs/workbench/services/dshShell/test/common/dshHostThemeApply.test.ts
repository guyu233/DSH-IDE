/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import assert from 'assert';
import { ensureNoDisposablesAreLeakedInTestSuite } from '../../../../../base/test/common/utils.js';
import { planDshHostThemeApply } from '../../common/dshHostThemeApply.js';
import { createDshThemeBridge, isDshHostThemePreference } from '../../common/dshThemeBridge.js';
import { ThemeSettingDefaults } from '../../../themes/common/workbenchThemeService.js';

suite('dshHostThemeApply', () => {
	ensureNoDisposablesAreLeakedInTestSuite();

	test('maps light/dark to Light/Dark 2026 with detect off', () => {
		assert.deepStrictEqual(planDshHostThemeApply('dark'), {
			detectColorScheme: false,
			colorTheme: ThemeSettingDefaults.COLOR_THEME_DARK,
			preferredDark: ThemeSettingDefaults.COLOR_THEME_DARK,
			preferredLight: ThemeSettingDefaults.COLOR_THEME_LIGHT,
		});
		assert.deepStrictEqual(planDshHostThemeApply('light'), {
			detectColorScheme: false,
			colorTheme: ThemeSettingDefaults.COLOR_THEME_LIGHT,
			preferredDark: ThemeSettingDefaults.COLOR_THEME_DARK,
			preferredLight: ThemeSettingDefaults.COLOR_THEME_LIGHT,
		});
	});

	test('maps system to auto-detect with preferred Light/Dark 2026', () => {
		assert.deepStrictEqual(planDshHostThemeApply('system'), {
			detectColorScheme: true,
			colorTheme: undefined,
			preferredDark: ThemeSettingDefaults.COLOR_THEME_DARK,
			preferredLight: ThemeSettingDefaults.COLOR_THEME_LIGHT,
		});
	});

	test('bridge replays last Host preference when applier attaches late', () => {
		const bridge = createDshThemeBridge(() => [], () => 'dark');
		const seen: string[] = [];
		bridge.applyHostPreference('light');
		bridge.setHostPreferenceApplier((p) => { seen.push(p); });
		assert.deepStrictEqual(seen, ['light']);
		bridge.applyHostPreference('system');
		assert.deepStrictEqual(seen, ['light', 'system']);
		assert.ok(isDshHostThemePreference(bridge.getLastHostPreference()));
	});
});
