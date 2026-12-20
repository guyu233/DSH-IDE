/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import assert from 'assert';
import {
	DSH_CHAT_MIN_HEIGHT,
	DSH_CHAT_MIN_WIDTH,
	DSH_NARROW_SIDEBAR_HIDE_WIDTH,
	DSH_NARROW_SIDEBAR_SHOW_WIDTH,
} from '../../common/dshSidebarLayout.js';
import { ensureNoDisposablesAreLeakedInTestSuite } from '../../../../../base/test/common/utils.js';

suite('DSH host box floors', () => {
	ensureNoDisposablesAreLeakedInTestSuite();

	test('keeps a small, distinct conversation height floor', () => {
		assert.strictEqual(DSH_CHAT_MIN_WIDTH, 360);
		assert.strictEqual(DSH_CHAT_MIN_HEIGHT, 120);
		assert.ok(DSH_CHAT_MIN_HEIGHT < DSH_CHAT_MIN_WIDTH);
		assert.ok(DSH_CHAT_MIN_HEIGHT <= 200);
	});

	test('narrow-window sidebar collapse has hysteresis', () => {
		// The AuxBar floor (360) + primary sidebar floor (170) + activity bar
		// must not squeeze the editor column to zero at a 600px window.
		assert.ok(DSH_NARROW_SIDEBAR_HIDE_WIDTH >= DSH_CHAT_MIN_WIDTH + 170 + 48);
		assert.ok(DSH_NARROW_SIDEBAR_SHOW_WIDTH > DSH_NARROW_SIDEBAR_HIDE_WIDTH);
	});
});
