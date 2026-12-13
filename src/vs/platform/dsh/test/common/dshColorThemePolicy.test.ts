/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import assert from 'assert';
import { ensureNoDisposablesAreLeakedInTestSuite } from '../../../../base/test/common/utils.js';
import {
	isDshAllowedColorThemeSettingsId,
	shouldRefuseColorThemeExtensionInstall,
} from '../../common/dshColorThemePolicy.js';
import type { IExtensionManifest } from '../../../extensions/common/extensions.js';

suite('dshColorThemePolicy', () => {
	ensureNoDisposablesAreLeakedInTestSuite();

	test('allowlists only 2026 + HC settings ids', () => {
		assert.strictEqual(isDshAllowedColorThemeSettingsId('Dark 2026'), true);
		assert.strictEqual(isDshAllowedColorThemeSettingsId('Light 2026'), true);
		assert.strictEqual(isDshAllowedColorThemeSettingsId('Default High Contrast'), true);
		assert.strictEqual(isDshAllowedColorThemeSettingsId('Solarized Dark'), false);
		assert.strictEqual(isDshAllowedColorThemeSettingsId('Dark+'), false);
	});

	test('refuses gallery/VSIX manifests that contribute themes except theme-defaults', () => {
		const themeExt = {
			name: 'my-theme',
			publisher: 'acme',
			version: '1.0.0',
			engines: { vscode: '*' },
			contributes: { themes: [{ label: 'X', uiTheme: 'vs-dark', path: './x.json' }] },
		} as IExtensionManifest;
		assert.strictEqual(shouldRefuseColorThemeExtensionInstall(themeExt, 'acme.my-theme'), true);

		const defaults = {
			name: 'theme-defaults',
			publisher: 'vscode',
			version: '1.0.0',
			engines: { vscode: '*' },
			contributes: { themes: [{ id: 'Dark 2026', label: 'Dark 2026', uiTheme: 'vs-dark', path: './d.json' }] },
		} as IExtensionManifest;
		assert.strictEqual(shouldRefuseColorThemeExtensionInstall(defaults, 'vscode.theme-defaults'), false);

		const lang = {
			name: 'python',
			publisher: 'ms',
			version: '1.0.0',
			engines: { vscode: '*' },
			contributes: { languages: [{ id: 'python' }] },
		} as IExtensionManifest;
		assert.strictEqual(shouldRefuseColorThemeExtensionInstall(lang, 'ms.python'), false);
	});
});
