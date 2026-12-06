/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { readFileSync } from 'fs';
import {
	dshBorrowManifestPath,
	type IDshBorrowManifest,
	type IDshBorrowResource,
} from '../common/dshBorrow.js';

export type { IDshBorrowManifest, IDshBorrowResource };

/** Read the Host-written borrow manifest from disk (main / shared process). */
export function readDshBorrowManifest(path = dshBorrowManifestPath()): IDshBorrowManifest | undefined {
	try {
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
