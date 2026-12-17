/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { readFileSync } from 'fs';
import { homedir } from 'node:os';
import { join } from '../../../base/common/path.js';
import {
	type IDshBorrowManifest,
	type IDshBorrowResource,
} from '../common/dshBorrow.js';

export type { IDshBorrowManifest, IDshBorrowResource };

/**
 * Product state root for the DSH-IDE borrow layer.
 *
 * Mirrors the Host plugin `stateRoot()` (packages/host/src/adapters/runtime/borrow/paths.ts):
 *   join(LOCALAPPDATA || join(os.homedir(), 'AppData', 'Local'), 'dsh-ide')
 *
 * OS home comes from node:os, so this decision belongs to the Node layer (its only
 * real consumer is {@link readDshBorrowManifest}). Windows `os.homedir()` does not
 * read `HOME`, so `HOME` must not be a Windows home fallback, and the result is
 * always absolute (never a CWD-relative path).
 */
export function dshIdeStateRoot(): string {
	const local = process.env['LOCALAPPDATA'];
	const base = typeof local === 'string' && local.length > 0 ? local : join(homedir(), 'AppData', 'Local');
	return join(base, 'dsh-ide');
}

export function dshBorrowManifestPath(): string {
	return join(dshIdeStateRoot(), 'borrow-manifest.json');
}

/** Read the Host-written borrow manifest from disk (main / shared process). */
export function readDshBorrowManifest(path = dshBorrowManifestPath()): IDshBorrowManifest | undefined {
	try {
		// eslint-disable-next-line local/code-no-sync-fs -- tiny discovery/credential file read on the synchronous status path
		const raw = JSON.parse(readFileSync(path, 'utf8')) as IDshBorrowManifest;
		if (!raw || typeof raw !== 'object' || typeof raw.version !== 'number') {
			return undefined;
		}
		return raw;
	} catch {
		return undefined;
	}
}

export function borrowedResource(
	manifest: IDshBorrowManifest | undefined,
	id: string,
): IDshBorrowResource | undefined {
	return manifest?.resources?.[id];
}
