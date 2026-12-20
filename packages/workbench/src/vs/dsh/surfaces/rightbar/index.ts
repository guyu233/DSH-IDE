/*---------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------*/

/** rightbar surface entry: official DSH rightbar per-tool editor tabs + dsh.openSidebar.
 *
 * Wave 3 lifecycle: returns a disposer that removes the surface-owned editor
 * pane / serializer / action registrations (rightbar is disabled by default;
 * unloading must leave no callable entry or stale tab owner).
 */

export async function activate() {
	const contribution = await import('../../../workbench/contrib/dsh/browser/hosts/dshSidebar.contribution.js');
	return () => {
		contribution.disposeDshRightbarSurface();
	};
}
