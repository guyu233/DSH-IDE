/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import assert from 'assert';
import { DSH_THEME_HOST_SELECTOR, rewriteDshShellGlobalSelectors } from '../../common/dshShellStyleScope.js';

suite('DSH shell style scope', () => {

	test('rewrites body and html,body,#root onto theme hosts', () => {
		const css = `
html, body, #root { height: 100%; margin: 0; }
body { color: red; background: blue; }
body[data-ds-dark-theme] { background: black; }
button, input, select, textarea { font-family: inherit; }
`;
		const out = rewriteDshShellGlobalSelectors(css);
		assert.ok(out.includes(`${DSH_THEME_HOST_SELECTOR}, ${DSH_THEME_HOST_SELECTOR} #root`));
		assert.ok(out.includes(`${DSH_THEME_HOST_SELECTOR} { color: red`));
		assert.ok(out.includes(`${DSH_THEME_HOST_SELECTOR}[data-ds-dark-theme]`));
		assert.ok(out.includes(`${DSH_THEME_HOST_SELECTOR} button`));
		assert.ok(!/\bbody\s*\{/.test(out));
		assert.ok(!/\bbody\[/.test(out));
	});

	test('rewrites darwin body compounds without leaving bare body', () => {
		const css = `html[data-platform='darwin'] body { background: transparent; }`;
		const out = rewriteDshShellGlobalSelectors(css);
		assert.ok(out.includes(`html[data-platform='darwin'] ${DSH_THEME_HOST_SELECTOR}`));
		assert.ok(!out.includes('] body'));
	});
});
