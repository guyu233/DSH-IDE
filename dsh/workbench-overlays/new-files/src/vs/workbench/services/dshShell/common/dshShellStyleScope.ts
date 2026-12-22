/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

/**
 * IDE shell CSS install path: rewrite document-global selectors onto DSH theme
 * hosts so official base/theme sheets never style workbench chrome.
 *
 * This is the product install transform — not a post-hoc chrome “guard” sheet.
 */

import { DSH_THEME_HOST_ATTR } from '../../dshSurface/common/dshSurface.js';

/** Elements that carry ThemePresenter tokens and DSH UI (single theme-host marker). */
export const DSH_THEME_HOST_SELECTOR = `:is([${DSH_THEME_HOST_ATTR}])`;

/**
 * Rewrite `html` / `body` / bare form-control globals onto {@link DSH_THEME_HOST_SELECTOR}.
 */
export function rewriteDshShellGlobalSelectors(css: string): string {
	const host = DSH_THEME_HOST_SELECTOR;
	let out = css;

	// Compound platform + body first.
	out = out.replace(/html\[data-platform=(['"])darwin\1\]\s+body/g, `html[data-platform=$1darwin$1] ${host}`);
	out = out.replace(/html\[data-platform=(['"])darwin\1\],\s*html\[data-platform=(['"])darwin\2\]\s+body/g,
		`html[data-platform=$1darwin$1], html[data-platform=$2darwin$2] ${host}`);

	// body[attr] / html[data-ds-theme-source]
	out = out.replace(/(^|[^a-zA-Z0-9_-])body\[/g, `$1${host}[`);
	out = out.replace(/(^|[^a-zA-Z0-9_-])html\[data-ds-theme-source/g, `$1${host}[data-ds-theme-source`);

	// html, body, #root
	out = out.replace(/html\s*,\s*body\s*,\s*#root/g, `${host}, ${host} #root`);

	// Bare body { / body, — include `}` so minified `}body{` (design-platform
	// light aliases after the static block) is rewritten onto theme hosts.
	out = out.replace(/(^|[,{}\s(+>~])body(?=\s*[{,:])/g, `$1${host}`);

	// Bare html { for text-size-adjust etc. — keep html[data-platform] intact (already handled).
	// Same `}` prefix as body: minified sheets often glue rules as `}html{`.
	out = out.replace(/(^|[,{}\s(+>~])html(?=\s*[{,])/g, (match, prefix, offset, full) => {
		const slice = full.slice(Math.max(0, offset - 20), offset + match.length + 20);
		if (slice.includes('data-platform')) {
			return match;
		}
		return `${prefix}${host}`;
	});

	// Top-level form controls that inherit DSH fonts from body.
	out = out.replace(
		/(^|})(\s*)button\s*,\s*input\s*,\s*select\s*,\s*textarea(?=\s*\{)/gm,
		`$1$2${host} button, ${host} input, ${host} select, ${host} textarea`,
	);

	return out;
}
