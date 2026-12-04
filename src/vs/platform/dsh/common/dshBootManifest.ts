/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

/**
 * DSH-IDE strips Host modules that conflict with the workbench shell.
 *
 * Shortcuts hybrid (Cursor keys + Host catalog):
 * - Keep `@deepseek-ai/dsh-client-shortcuts` so Cordis inject / `settings.open` work.
 *   Keyboard `dispatch` is fenced to `pass` in the surface loader (VS Code owns keys).
 * - Drop `@deepseek-ai/dsh-client-ui-shortcuts` (Ctrl+/ cheatsheet + "edit shortcuts" UI).
 * - Bottom panel: drop `dsh-better-sidebar` and the experimental inspector.
 */
export const DSH_BOOT_MODULES_TO_REMOVE: readonly string[] = [
	'@deepseek-ai/dsh-client-ui-shortcuts',
	'dsh-better-sidebar',
	'@deepseek-ai/dsh-experimental-inspector',
];

interface IDshBootManifestRecord {
	[key: string]: unknown;
}

/**
 * Remove a module from both halves of the DSH boot manifest.
 *
 * `entries` is the module table. `batches` lists the physical bundle URLs that
 * the bootstrap loader executes; removing only the entry would still download
 * and run the plugin script, so the batch URL has to lose its path as well.
 */
export function filterDshBootManifest(
	manifest: unknown,
	removedModules: readonly string[] = DSH_BOOT_MODULES_TO_REMOVE,
): unknown {
	if (!isRecord(manifest)) {
		return manifest;
	}

	const result: IDshBootManifestRecord = { ...manifest };

	if (Array.isArray(manifest.entries)) {
		result.entries = manifest.entries.filter(entry => {
			return !(isRecord(entry) && typeof entry.id === 'string' && removedModules.includes(entry.id));
		});
	}

	if (Array.isArray(manifest.batches)) {
		result.batches = manifest.batches
			.map(batch => sanitizeBatch(batch, removedModules))
			.filter(batch => batch !== undefined);
	}

	return result;
}

/**
 * Drop a module path from a `plugins/??a/client.js,b/client.js&rev=…` URL.
 * Returns the original string when the module is absent or the URL has no
 * recognizable query list.
 */
export function removeModuleFromBatchUrl(url: string, moduleId: string): string {
	const queryIndex = url.indexOf('?');
	if (queryIndex === -1) {
		return url;
	}

	const suffixIndex = url.indexOf('&', queryIndex);
	const listStart = queryIndex + 1;
	const listEnd = suffixIndex === -1 ? url.length : suffixIndex;
	const list = url.slice(listStart, listEnd);
	const prefix = /^\?+/u.exec(list)?.[0] ?? '';
	const modules = list.slice(prefix.length).split(',');

	const filtered = modules.filter(module => module !== `${moduleId}/client.js`);
	if (filtered.length === modules.length) {
		return url;
	}

	if (filtered.length === 0) {
		return '';
	}

	const suffix = suffixIndex === -1 ? '' : url.slice(suffixIndex);
	return `${url.slice(0, listStart)}${prefix}${filtered.join(',')}${suffix}`;
}

function sanitizeBatch(batch: unknown, removedModules: readonly string[]): unknown | undefined {
	if (!isRecord(batch)) {
		return batch;
	}

	const next: IDshBootManifestRecord = { ...batch };
	let emptied = false;

	if (typeof batch.url === 'string') {
		let url = batch.url;
		for (const moduleId of removedModules) {
			url = removeModuleFromBatchUrl(url, moduleId);
		}
		if (url.length === 0) {
			emptied = true;
		} else {
			next.url = url;
		}
	}

	if (Array.isArray(batch.entries)) {
		next.entries = batch.entries.filter(entry => typeof entry !== 'string' || !removedModules.includes(entry));
		if (Array.isArray(next.entries) && next.entries.length === 0) {
			emptied = true;
		}
	}

	return emptied ? undefined : next;
}

function isRecord(value: unknown): value is IDshBootManifestRecord {
	return typeof value === 'object' && value !== null;
}
