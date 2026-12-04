/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import assert from 'assert';
import { ensureNoDisposablesAreLeakedInTestSuite } from '../../../../base/test/common/utils.js';

/**
 * Launch payload rules (control-plane contract):
 * - never use hello.appDir as workspace
 * - empty path = focus-only
 * - absolute path only when provided
 *
 * Pure helpers mirrored from dshLink / open-path without touching the network.
 */
function buildLaunchBody(workspacePath?: string): { app: string; path?: string } {
	const payload: { app: string; path?: string } = { app: 'dsh-ide' };
	if (typeof workspacePath === 'string' && workspacePath.trim().length > 0) {
		payload.path = workspacePath.trim();
	}
	return payload;
}

suite('dshLink launch payload', () => {
	ensureNoDisposablesAreLeakedInTestSuite();

	test('omits path for focus-only', () => {
		assert.deepStrictEqual(buildLaunchBody(undefined), { app: 'dsh-ide' });
		assert.deepStrictEqual(buildLaunchBody(''), { app: 'dsh-ide' });
		assert.deepStrictEqual(buildLaunchBody('   '), { app: 'dsh-ide' });
	});

	test('keeps absolute workspace path', () => {
		assert.deepStrictEqual(buildLaunchBody('D:\\proj'), { app: 'dsh-ide', path: 'D:\\proj' });
		assert.deepStrictEqual(buildLaunchBody('/home/u/w'), { app: 'dsh-ide', path: '/home/u/w' });
	});

	test('never invents appDir as workspace', () => {
		const appDir = 'D:\\DSH-IDE';
		const body = buildLaunchBody(undefined);
		assert.notStrictEqual(body.path, appDir);
		assert.strictEqual(body.path, undefined);
	});
});
