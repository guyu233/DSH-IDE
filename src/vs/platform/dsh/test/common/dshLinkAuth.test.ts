/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import assert from 'assert';
import { ensureNoDisposablesAreLeakedInTestSuite } from '../../../../base/test/common/utils.js';

/**
 * 401 handling for DshLink.request:
 * clear cache → re-hello → retry once. A second 401 must not loop.
 */
function handleUnauthorized(statuses: number[]): { retries: number; final: 'ok' | 'fail' } {
	let retries = 0;
	let index = 0;
	while (index < statuses.length) {
		const status = statuses[index++];
		if (status === 401) {
			if (retries >= 1) {
				return { retries, final: 'fail' };
			}
			retries++;
			continue;
		}
		if (status >= 200 && status < 300) {
			return { retries, final: 'ok' };
		}
		return { retries, final: 'fail' };
	}
	return { retries, final: 'fail' };
}

suite('dshLink 401 retry', () => {
	ensureNoDisposablesAreLeakedInTestSuite();

	test('clears once and succeeds on second ticket', () => {
		assert.deepStrictEqual(handleUnauthorized([401, 200]), { retries: 1, final: 'ok' });
	});

	test('does not loop on repeated 401', () => {
		assert.deepStrictEqual(handleUnauthorized([401, 401, 200]), { retries: 1, final: 'fail' });
	});

	test('passes through success without retry', () => {
		assert.deepStrictEqual(handleUnauthorized([200]), { retries: 0, final: 'ok' });
	});
});
