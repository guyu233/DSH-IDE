/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { browserUrlKey, normalizeBrowserUrl, parseBrowserOpenArgs, type IBrowserOpenOptions } from './dshBrowserPolicy.js';

/** Resolved `workbench.action.browser.open` arguments used by the renderer command. */
export interface IResolvedDshBrowserOpen {
	readonly url: string | undefined;
	readonly viewColumn: unknown;
	readonly openToSide: boolean;
	readonly reuse: boolean;
	readonly key: string | undefined;
}

/** Resolve a string/object argument into the normalized open rule inputs. */
export function resolveDshBrowserOpenArgs(value: unknown): IResolvedDshBrowserOpen {
	const options: IBrowserOpenOptions = parseBrowserOpenArgs(value);
	const url = normalizeBrowserUrl(options.url);
	return {
		url,
		viewColumn: options.viewColumn,
		openToSide: options.openToSide === true,
		reuse: options.reuseUrlFilter !== false,
		key: browserUrlKey(url),
	};
}
