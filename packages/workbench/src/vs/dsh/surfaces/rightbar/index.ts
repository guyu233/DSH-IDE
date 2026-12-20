/*---------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------*/

/** rightbar surface entry: official DSH rightbar per-tool editor tabs + dsh.openSidebar. */

export async function activate(): Promise<void> {
	await import('../../../workbench/contrib/dsh/browser/hosts/dshSidebar.contribution.js');
}
