/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import assert from 'assert';
import {
	composeDshShellStatusDetail,
	DSH_SHELL_STAGE_ATTR,
	parseDshShellStage,
	readDshShellStage,
} from '../../common/dshShellStage.js';
import { ensureNoDisposablesAreLeakedInTestSuite } from '../../../../../base/test/common/utils.js';

suite('DSH shell stage', () => {
	ensureNoDisposablesAreLeakedInTestSuite();

	test('parseDshShellStage accepts known stages only', () => {
		assert.strictEqual(parseDshShellStage('surface'), 'surface');
		assert.strictEqual(parseDshShellStage('module-loader'), 'module-loader');
		assert.strictEqual(parseDshShellStage('bootstrap'), 'bootstrap');
		assert.strictEqual(parseDshShellStage('shell'), 'shell');
		assert.strictEqual(parseDshShellStage('blocks'), 'blocks');
		assert.strictEqual(parseDshShellStage('failed'), 'failed');
		assert.strictEqual(parseDshShellStage(''), undefined);
		assert.strictEqual(parseDshShellStage(undefined), undefined);
		assert.strictEqual(parseDshShellStage('nope'), undefined);
	});

	test('readDshShellStage reads data-dsh-shell-stage', () => {
		const host = {
			getAttribute(name: string) {
				return name === DSH_SHELL_STAGE_ATTR ? 'bootstrap' : null;
			},
			dataset: { dshShellStage: 'bootstrap' },
		} as unknown as HTMLElement;

		assert.strictEqual(readDshShellStage(host), 'bootstrap');
		assert.strictEqual(readDshShellStage(undefined), undefined);
		assert.strictEqual(readDshShellStage(null), undefined);
	});

	test('composeDshShellStatusDetail joins stage and phase', () => {
		assert.strictEqual(composeDshShellStatusDetail('blocks', 'connecting'), 'blocks · connecting');
		assert.strictEqual(composeDshShellStatusDetail('shell', undefined), 'shell');
		assert.strictEqual(composeDshShellStatusDetail(undefined, 'live'), 'live');
		assert.strictEqual(composeDshShellStatusDetail(undefined, undefined), '');
	});
});
