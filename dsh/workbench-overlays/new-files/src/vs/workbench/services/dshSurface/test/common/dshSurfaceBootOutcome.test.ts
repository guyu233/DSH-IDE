/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import assert from 'assert';
import { DshSurfaceStatus } from '../../common/dshSurface.js';
import {
	decideDshSurfaceBootOutcome,
	dshSurfaceStateFromBootDecision,
	hasDshProductChromeBlocks,
} from '../../common/dshSurfaceBootOutcome.js';
import { ensureNoDisposablesAreLeakedInTestSuite } from '../../../../../base/test/common/utils.js';

suite('dshSurfaceBootOutcome', () => {
	ensureNoDisposablesAreLeakedInTestSuite();
	test('product chrome blocks detect official slots', () => {
		assert.strictEqual(hasDshProductChromeBlocks([]), false);
		assert.strictEqual(hasDshProductChromeBlocks(['toolbar']), false);
		assert.strictEqual(hasDshProductChromeBlocks(['main.conversation']), true);
		assert.strictEqual(hasDshProductChromeBlocks(['conversation.composer', 'x']), true);
	});

	test('bootFailed always errors (no Ready+empty)', () => {
		const d = decideDshSurfaceBootOutcome(undefined, true, 'fallback');
		assert.deepStrictEqual(d, { kind: 'error', message: 'fallback' });
		assert.deepStrictEqual(dshSurfaceStateFromBootDecision(d), {
			status: DshSurfaceStatus.Error,
			message: 'fallback',
		});
	});

	test('bootFailed prefers softOffline message', () => {
		const d = decideDshSurfaceBootOutcome('door down', true, 'fallback');
		assert.deepStrictEqual(d, { kind: 'error', message: 'door down' });
	});

	test('softOffline without bootFailed stays Ready', () => {
		const d = decideDshSurfaceBootOutcome('mux offline', false, 'fallback');
		assert.deepStrictEqual(d, { kind: 'ready', softOffline: 'mux offline' });
		assert.deepStrictEqual(dshSurfaceStateFromBootDecision(d), {
			status: DshSurfaceStatus.Ready,
		});
	});

	test('clean boot is Ready', () => {
		const d = decideDshSurfaceBootOutcome(undefined, false, 'fallback');
		assert.deepStrictEqual(d, { kind: 'ready' });
	});
});
