/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

/**
 * Guard for stock patch HOOK-018: `workbench.startupEditor` defaults to `none`.
 *
 * Why this exists: reverting the default to upstream's startup page changes no
 * build output and fails no existing test — a deletion drill proved the patch was
 * "load-bearing" only by judgement. The DSH conversation is the product start
 * surface; a stock Welcome editor adds a second layout tree beside it.
 *
 * The setting is asserted through the configuration registry, which is the same
 * observable surface the workbench resolves at runtime.
 */

import * as assert from 'assert';
import { ensureNoDisposablesAreLeakedInTestSuite } from '../../../../../base/test/common/utils.js';
import { Extensions as ConfigurationExtensions, IConfigurationRegistry } from '../../../../../platform/configuration/common/configurationRegistry.js';
import { Registry } from '../../../../../platform/registry/common/platform.js';
import '../../browser/gettingStarted.contribution.js';

const STARTUP_EDITOR = 'workbench.startupEditor';
const properties = Registry.as<IConfigurationRegistry>(ConfigurationExtensions.Configuration).getConfigurationProperties();
const startupEditor = properties[STARTUP_EDITOR];

suite('DSH stock patch HOOK-018 — startup editor default', () => {

	ensureNoDisposablesAreLeakedInTestSuite();

	test('the setting is contributed', () => {
		assert.ok(startupEditor, `${STARTUP_EDITOR} must be registered by the Getting Started contribution`);
	});

	test('the default is `none`, not an upstream startup page', () => {
		assert.strictEqual(
			(startupEditor as { default?: unknown }).default,
			'none',
			'the DSH conversation is the start surface; a startup editor default means the patch drifted or was reverted',
		);
	});

	test('`none` stays a selectable enum member', () => {
		const values = (startupEditor as { enum?: unknown[] }).enum;
		assert.ok(Array.isArray(values), 'the setting must keep an enum');
		assert.ok(values!.includes('none'), '`none` must remain selectable');
	});

	test('the scope is preserved (not silently made global-only)', () => {
		assert.notStrictEqual(
			(startupEditor as { scope?: unknown }).scope,
			undefined,
			'dropping the scope would change when the setting applies',
		);
	});
});
