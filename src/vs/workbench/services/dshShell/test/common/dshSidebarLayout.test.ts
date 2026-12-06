/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import assert from 'assert';
import {
	DSH_CHAT_MIN_WIDTH,
	DSH_SIDEBAR_DEFAULT_WIDTH,
	DSH_SIDEBAR_MIN_WIDTH,
	DSH_SIDE_BY_SIDE_MIN_WIDTH,
	DSH_SIDE_BY_SIDE_SHOW_WIDTH,
	computeDshSideBySideSidebarWidth,
	resolveDshSidebarLayout,
} from '../../common/dshSidebarLayout.js';

suite('DSH sidebar layout policy', () => {

	const base = {
		available: 1006,
		width: DSH_SIDE_BY_SIDE_MIN_WIDTH,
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

	test('keeps the conversation column when the window cannot host chat min', () => {
		assert.strictEqual(
			resolveDshSidebarLayout({ ...base, width: 180, available: DSH_CHAT_MIN_WIDTH - 1 }),
			'none',
		);
	});

	test('shows the sidebar only above the hysteresis band', () => {
		assert.strictEqual(
			resolveDshSidebarLayout({ ...base, width: DSH_SIDE_BY_SIDE_MIN_WIDTH, sidebarVisible: false }),
			'none',
		);
		assert.strictEqual(
			resolveDshSidebarLayout({ ...base, width: DSH_SIDE_BY_SIDE_SHOW_WIDTH, sidebarVisible: false }),
			'show-sidebar',
		);
	});

	test('respects an explicit user hide', () => {
		assert.strictEqual(
			resolveDshSidebarLayout({
				...base,
				width: DSH_SIDE_BY_SIDE_SHOW_WIDTH,
				sidebarVisible: false,
				userHidden: true,
			}),
			'none',
		);
	});

	test('does not yank the sash back to side-by-side when the part is narrow', () => {
		assert.strictEqual(
			resolveDshSidebarLayout({ ...base, width: 540, sidebarVisible: false, available: 1006 }),
			'none',
		);
	});

	test('hides the sidebar when both columns no longer fit', () => {
		assert.strictEqual(
			resolveDshSidebarLayout({ ...base, width: DSH_SIDE_BY_SIDE_MIN_WIDTH - 1, sidebarVisible: true }),
			'hide-sidebar',
		);
	});

	test('keeps a visible sidebar at the hide floor without flapping', () => {
		assert.strictEqual(
			resolveDshSidebarLayout({ ...base, width: DSH_SIDE_BY_SIDE_MIN_WIDTH, sidebarVisible: true }),
			'none',
		);
	});

	test('ends swap mode only when both columns fit again', () => {
		assert.strictEqual(
			resolveDshSidebarLayout({ ...base, width: 540, sidebarVisible: true, swapped: true, available: 1006 }),
			'swap-to-chat',
		);
		assert.strictEqual(
			resolveDshSidebarLayout({
				...base,
				width: 540,
				sidebarVisible: true,
				swapped: true,
				available: DSH_SIDE_BY_SIDE_MIN_WIDTH - 1,
			}),
			'none',
		);
	});

	test('protects the conversation column when computing side-by-side widths', () => {
		assert.strictEqual(DSH_SIDE_BY_SIDE_MIN_WIDTH, 660);
		assert.strictEqual(
			computeDshSideBySideSidebarWidth(900, DSH_SIDEBAR_DEFAULT_WIDTH),
			DSH_SIDEBAR_DEFAULT_WIDTH,
		);
		assert.strictEqual(
			computeDshSideBySideSidebarWidth(DSH_SIDE_BY_SIDE_MIN_WIDTH, DSH_SIDEBAR_DEFAULT_WIDTH),
			DSH_SIDEBAR_DEFAULT_WIDTH,
		);
		assert.strictEqual(
			computeDshSideBySideSidebarWidth(DSH_CHAT_MIN_WIDTH + DSH_SIDEBAR_MIN_WIDTH + 20, 400),
			DSH_SIDEBAR_MIN_WIDTH + 20,
		);
	});
});
