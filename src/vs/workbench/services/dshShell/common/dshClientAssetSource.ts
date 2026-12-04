/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

/**
 * DSH client UI packages always load from in-repo dsh/client/<pkg>/lib
 * (built by scripts/build-dsh-client.mjs). There is no Host-assets track.
 */
export type DshClientAssetSource = 'in-tree';

export const DSH_CLIENT_ASSET_SOURCE: DshClientAssetSource = 'in-tree';
