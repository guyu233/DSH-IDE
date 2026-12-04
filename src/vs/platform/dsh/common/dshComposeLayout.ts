/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { removeModuleFromBatchUrl } from './dshBootManifest.js';

/** Host layout package id that compose-shell masquerades as. */
export const DSH_UI_LAYOUT_MODULE_ID = '@deepseek-ai/dsh-client-ui-layout';

/**
 * Keep the ui-layout **entry** (bootClient required audit) but strip it from
 * combo batch URLs so Host AppFrame bytes are not executed. The Loader then
 * requests a single-package `/plugins/.../ui-layout/client.js`, which the
 * native shell remaps to `dsh/client/compose-shell/lib/client.js`.
 */
export function stripUiLayoutFromBootBatches(manifest: unknown): unknown {
	if (manifest === null || typeof manifest !== 'object') {
		return manifest;
	}
	const record = { ...(manifest as Record<string, unknown>) };
	if (!Array.isArray(record.batches)) {
		return manifest;
	}
	const batches: unknown[] = [];
	for (const batch of record.batches) {
		if (typeof batch === 'string') {
			const next = removeModuleFromBatchUrl(batch, DSH_UI_LAYOUT_MODULE_ID);
			if (next !== '') {
				batches.push(next);
			}
			continue;
		}
		if (batch !== null && typeof batch === 'object') {
			const row = { ...(batch as Record<string, unknown>) };
			if (typeof row.url === 'string') {
				const next = removeModuleFromBatchUrl(row.url, DSH_UI_LAYOUT_MODULE_ID);
				if (next === '') {
					continue;
				}
				row.url = next;
			}
			batches.push(row);
			continue;
		}
		batches.push(batch);
	}
	record.batches = batches;
	return record;
}

/** True when a ModuleLoader / plugins URL targets Host ui-layout. */
export function isDshUiLayoutPluginUrl(raw: string): boolean {
	return /(?:^|\/)plugins\/@deepseek-ai\/dsh-client-ui-layout(?:\/|$|\?)/i.test(raw)
		|| /@deepseek-ai\/dsh-client-ui-layout\/(?:lib\/)?client\.js/i.test(raw);
}
