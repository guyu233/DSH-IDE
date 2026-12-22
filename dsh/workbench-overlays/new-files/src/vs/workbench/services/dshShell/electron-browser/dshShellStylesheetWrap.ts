/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { rewriteDshShellGlobalSelectors } from '../common/dshShellStyleScope.js';

interface IStylesheet {
	text(context: { asset(reference: string): string }): string;
}

interface IModuleMeta {
	readonly stylesheets?: Readonly<Record<string, IStylesheet>>;
}

const wrappedMetadata = new WeakSet<() => IModuleMeta>();

/**
 * IDE install path for ModuleLoader stylesheets: rewrite document-global
 * selectors onto DSH theme hosts before the renderer inserts them into head.
 */
export function wrapDshShellStylesheetRegistration(registration: unknown): unknown {
	if (registration === null || typeof registration !== 'object') {
		return registration;
	}
	const module = registration as { meta?: () => IModuleMeta };
	if (typeof module.meta !== 'function' || wrappedMetadata.has(module.meta)) {
		return registration;
	}

	const originalMeta = module.meta;
	const wrappedMeta = (): IModuleMeta => {
		const result = originalMeta();
		const sheets = result.stylesheets;
		if (sheets === undefined) {
			return result;
		}
		const next: Record<string, IStylesheet> = {};
		for (const [path, sheet] of Object.entries(sheets)) {
			const originalText = sheet.text.bind(sheet);
			next[path] = {
				text: (context) => rewriteDshShellGlobalSelectors(originalText(context)),
			};
		}
		return { ...result, stylesheets: next };
	};
	wrappedMetadata.add(wrappedMeta);
	module.meta = wrappedMeta;
	return registration;
}
