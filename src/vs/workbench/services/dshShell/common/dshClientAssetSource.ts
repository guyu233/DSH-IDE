/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

/**
 * DSH client UI package asset source for the native shell.
 *
 * Product path is **in-tree only** (`dsh/client` + compose-shell). Host-asar
 * hybrid was a temporary bridge and is removed — promote packages via
 * `build-dsh-client.mjs` instead of loading from Desktop asar.
 *
 * This is `common/` — never read a free `process` binding. Callers pass env
 * only for API stability; source is always `in-tree`.
 */

export type DshClientAssetSource = 'in-tree';

/**
 * Effective asset source. Always in-tree (host-asar lane deleted).
 * @param _env - kept for call-site stability; ignored.
 */
export function resolveDshClientAssetSource(_env: NodeJS.Dict<string>): DshClientAssetSource {
	return 'in-tree';
}
