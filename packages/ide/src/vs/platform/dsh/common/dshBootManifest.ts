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
	'@deepseek-ai/dsh-experimental-session-inspector',
];

interface IDshBootManifestRecord {
	[key: string]: unknown;
}

/**
 * Remove modules from the module table (`entries`).
 *
 * Batch URLs must stay byte-identical to the Host's advertised combos: the Host
 * serves combo resources by exact URL, so editing a batch list makes the whole
 * bundle 404 and takes its healthy modules down with it. Removed modules that
 * remain in a batch are dropped when the script calls `__ModuleLoader__.load`
 * (`dshBootModuleDrop`); only the bytes are wasted, never the registration.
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

	// The module system validates `batch.entries` against the module table, so
	// drop removed ids there too. The batch `url` stays byte-identical.
	if (Array.isArray(manifest.batches)) {
		result.batches = manifest.batches.map(batch => {
			if (!isRecord(batch) || !Array.isArray(batch.entries)) {
				return batch;
			}
			return {
				...batch,
				entries: batch.entries.filter(entry => typeof entry !== 'string' || !removedModules.includes(entry)),
			};
		});
	}

	return result;
}

function isRecord(value: unknown): value is IDshBootManifestRecord {
	return typeof value === 'object' && value !== null;
}
