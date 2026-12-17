/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import assert from 'assert';
import { ensureNoDisposablesAreLeakedInTestSuite } from '../../../../base/test/common/utils.js';

/**
 * Launch payload rules (control-plane contract):
 * - never use hello.appDir as workspace
 * - IDE intentional open/focus always sends focus: true
 * - absolute path only when provided
 *
 * Pure helpers mirrored from dshLink / open-path without touching the network.
 */
function buildLaunchBody(workspacePath?: string): { app: string; path?: string; focus: true } {
	const payload: { app: string; path?: string; focus: true } = { app: 'dsh-ide', focus: true };
	if (typeof workspacePath === 'string' && workspacePath.trim().length > 0) {
		payload.path = workspacePath.trim();
	}
	return payload;
}

suite('dshLink launch payload', () => {
	ensureNoDisposablesAreLeakedInTestSuite();

	test('sends focus:true for intentional focus (no path)', () => {
		assert.deepStrictEqual(buildLaunchBody(undefined), { app: 'dsh-ide', focus: true });
		assert.deepStrictEqual(buildLaunchBody(''), { app: 'dsh-ide', focus: true });
		assert.deepStrictEqual(buildLaunchBody('   '), { app: 'dsh-ide', focus: true });
	});

	test('keeps absolute workspace path with focus:true', () => {
		assert.deepStrictEqual(buildLaunchBody('D:\\proj'), { app: 'dsh-ide', focus: true, path: 'D:\\proj' });
		assert.deepStrictEqual(buildLaunchBody('/home/u/w'), { app: 'dsh-ide', focus: true, path: '/home/u/w' });
	});

	test('never invents appDir as workspace', () => {
		const appDir = 'D:\\DSH-IDE';
		const body = buildLaunchBody(undefined);
		assert.notStrictEqual(body.path, appDir);
		assert.strictEqual(body.path, undefined);
		assert.strictEqual(body.focus, true);
	});
});
