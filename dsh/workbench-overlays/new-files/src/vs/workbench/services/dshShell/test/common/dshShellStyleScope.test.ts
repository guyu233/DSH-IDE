/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import assert from 'assert';
import { DSH_THEME_HOST_SELECTOR, rewriteDshShellGlobalSelectors } from '../../common/dshShellStyleScope.js';
import { DSH_THEME_HOST_ATTR } from '../../../dshSurface/common/dshSurface.js';

suite('DSH shell style scope', () => {

	test('theme host selector is the single marker attribute', () => {
		assert.strictEqual(DSH_THEME_HOST_SELECTOR, `:is([${DSH_THEME_HOST_ATTR}])`);
		assert.strictEqual(DSH_THEME_HOST_ATTR, 'data-dsh-theme-host');
		assert.strictEqual(DSH_THEME_HOST_SELECTOR, ':is([data-dsh-theme-host])');
		const out = rewriteDshShellGlobalSelectors('body { color: red; } body[data-ds-dark-theme] { color: white; }');
		assert.ok(out.includes(DSH_THEME_HOST_SELECTOR));
		assert.ok(!out.includes('data-dsh-canvas'));
		assert.ok(!out.includes('data-dsh-shell'));
		assert.ok(!out.includes('data-dsh-portal-adopted'));
	});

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

	test('keeps design-platform inverted label token on theme hosts (BrandWordmark badge)', () => {
		const css = `
body {
  --dsw-static-neutral-bluish-00: rgb(255, 255, 255);
  --dsw-alias-label-primary-inverted: var(--dsw-static-neutral-bluish-00);
}
body[data-ds-dark-theme] {
  --dsw-alias-label-primary-inverted: rgb(53, 54, 56);
}
`;
		const out = rewriteDshShellGlobalSelectors(css);
		assert.ok(out.includes(`${DSH_THEME_HOST_SELECTOR} {`));
		assert.ok(out.includes('--dsw-alias-label-primary-inverted: var(--dsw-static-neutral-bluish-00)'));
		assert.ok(out.includes(`${DSH_THEME_HOST_SELECTOR}[data-ds-dark-theme]`));
		assert.ok(!/\bbody\s*\{/.test(out));
	});

	test('rewrites minified }body{ light alias block onto theme hosts', () => {
		// design-platform ships compressed: statics then aliases with no whitespace.
		const css = ':root{color-scheme:light}body{--dsw-static-neutral-bluish-00:#fff}body{--dsw-alias-bg-base:var(--dsw-static-neutral-bluish-00);--dsw-menu-surface-fill:rgba(252,253,254,.7);background-color:var(--dsw-alias-bg-base)}body[data-ds-dark-theme]{--dsw-alias-bg-base:#151517}';
		const out = rewriteDshShellGlobalSelectors(css);
		assert.ok(!/}body\{/.test(out), 'minified bare body must not remain');
		assert.ok(!/(^|[^a-zA-Z0-9_-])body\{/.test(out), 'no bare body{ left');
		const aliasIdx = out.indexOf('--dsw-alias-bg-base:var(--dsw-static-neutral-bluish-00)');
		assert.ok(aliasIdx > 0);
		assert.ok(out.slice(Math.max(0, aliasIdx - 120), aliasIdx).includes(DSH_THEME_HOST_ATTR));
		assert.ok(out.includes(`${DSH_THEME_HOST_SELECTOR}[data-ds-dark-theme]`));
	});
});
