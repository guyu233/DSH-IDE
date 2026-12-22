/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import assert from 'assert';
import { resolveDshClientAssetSource } from '../../common/dshClientAssetSource.js';
import { ensureNoDisposablesAreLeakedInTestSuite } from '../../../../../base/test/common/utils.js';

suite('DSH client asset source', () => {
	ensureNoDisposablesAreLeakedInTestSuite();

	test('resolveDshClientAssetSource is always in-tree', () => {
		assert.strictEqual(resolveDshClientAssetSource({}), 'in-tree');
		assert.strictEqual(resolveDshClientAssetSource({
			DSH_IDE_BORROWED_CLIENT_MODULES: 'C:\\DSH\\resources\\app.asar\\dsh\\node_modules\\@deepseek-ai',
			DSH_IDE_BORROWED_ASAR: 'C:\\DSH\\resources\\app.asar',
		}), 'in-tree');
		assert.strictEqual(resolveDshClientAssetSource({ DSH_IDE_HOST_ASAR: '1' }), 'in-tree');
	});
});
