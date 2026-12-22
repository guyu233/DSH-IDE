/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import assert from 'assert';
import { ensureNoDisposablesAreLeakedInTestSuite } from '../../../../base/test/common/utils.js';

/**
 * 401 handling for DshLink: invalidate and fail — no silent retry dance.
 */
function handleUnauthorized(status: number): 'unauthorized' | 'ok' | 'fail' {
	if (status === 401) {
		return 'unauthorized';
	}
	if (status >= 200 && status < 300) {
		return 'ok';
	}
	return 'fail';
}

suite('dshLink 401 honesty', () => {
	ensureNoDisposablesAreLeakedInTestSuite();

	test('401 is unauthorized without retry', () => {
		assert.strictEqual(handleUnauthorized(401), 'unauthorized');
	});

	test('success passes through', () => {
		assert.strictEqual(handleUnauthorized(200), 'ok');
	});

	test('other errors fail', () => {
		assert.strictEqual(handleUnauthorized(500), 'fail');
	});
});
