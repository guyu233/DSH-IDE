/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import assert from 'assert';
import {
	DSH_CHAT_MIN_WIDTH,
	DSH_SIDE_BY_SIDE_MIN_WIDTH,
	resolveDshSidebarLayout,
} from '../../common/dshSidebarLayout.js';

suite('DSH sidebar layout policy', () => {

	const base = {
		available: 1006,
		width: 660,
		sidebarVisible: true,
		userHidden: false,
		swapped: false,
	};

	test('widens a collapsed part so the conversation stays usable', () => {
		assert.strictEqual(
			resolveDshSidebarLayout({ ...base, width: 180, available: 1006 }),
			'grow-chat',
		);
	});

	test('keeps the conversation column when the window cannot host 420px', () => {
		assert.strictEqual(
			resolveDshSidebarLayout({ ...base, width: 180, available: DSH_CHAT_MIN_WIDTH - 1 }),
			'none',
		);
	});

	test('shows the sidebar when the part is wide and the user did not hide it', () => {
		assert.strictEqual(
			resolveDshSidebarLayout({ ...base, sidebarVisible: false }),
			'show-sidebar',
		);
	});

	test('respects an explicit user hide', () => {
		assert.strictEqual(
			resolveDshSidebarLayout({ ...base, sidebarVisible: false, userHidden: true }),
			'none',
		);
	});

	test('widens the part to fit both columns when the window grew', () => {
		assert.strictEqual(
			resolveDshSidebarLayout({ ...base, width: 540, sidebarVisible: false, available: 1006 }),
			'grow-side-by-side',
		);
	});

	test('hides the sidebar when both columns no longer fit', () => {
		assert.strictEqual(
			resolveDshSidebarLayout({ ...base, width: 540, available: DSH_SIDE_BY_SIDE_MIN_WIDTH - 1 }),
			'hide-sidebar',
		);
	});

	test('gives a user-opened sidebar room instead of hiding it', () => {
		assert.strictEqual(
			resolveDshSidebarLayout({ ...base, width: 540, sidebarVisible: true, available: 1006 }),
			'grow-side-by-side',
		);
	});

	test('ends swap mode only when both columns fit again', () => {
		assert.strictEqual(
			resolveDshSidebarLayout({ ...base, width: 540, sidebarVisible: true, swapped: true, available: 1006 }),
			'swap-to-chat',
		);
		assert.strictEqual(
			resolveDshSidebarLayout({ ...base, width: 540, sidebarVisible: true, swapped: true, available: DSH_SIDE_BY_SIDE_MIN_WIDTH - 1 }),
			'none',
		);
	});
});
