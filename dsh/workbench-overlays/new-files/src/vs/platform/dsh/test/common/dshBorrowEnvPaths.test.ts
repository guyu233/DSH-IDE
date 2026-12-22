/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import assert from 'assert';
import { applyDshBorrowedToolPathsFromEnv, DSH_BORROW_ENV } from '../../common/dshBorrow.js';
import { ensureNoDisposablesAreLeakedInTestSuite } from '../../../../base/test/common/utils.js';

suite('DSH borrow PATH from env (browser-safe)', () => {
	ensureNoDisposablesAreLeakedInTestSuite();
	test('prefers shimBin then tool dirs', () => {
		const env: NodeJS.Dict<string> = {
			Path: 'C:\\Windows',
			[DSH_BORROW_ENV.shimBin]: 'C:\\dsh-ide\\bin',
			[DSH_BORROW_ENV.dshCliBin]: 'C:\\DSH\\resources\\runtime\\cli\\bin',
			[DSH_BORROW_ENV.node]: 'C:\\DSH\\node\\bin\\node.exe',
			[DSH_BORROW_ENV.pnpm]: 'C:\\DSH\\pnpm\\bin\\pnpm.cjs',
			[DSH_BORROW_ENV.git]: 'C:\\Program Files\\Git\\cmd\\git.exe',
		};
		const applied = applyDshBorrowedToolPathsFromEnv(env);
		assert.deepStrictEqual(applied.slice(0, 2), ['shimBin', 'dshCliBin']);
		assert.ok(applied.includes('git'));
		const parts = (env.Path ?? '').split(';');
		assert.strictEqual(parts[0], 'C:\\dsh-ide\\bin');
		assert.strictEqual(parts[1], 'C:\\DSH\\resources\\runtime\\cli\\bin');
		assert.ok(parts.includes('C:\\Program Files\\Git\\cmd'));
	});
});
