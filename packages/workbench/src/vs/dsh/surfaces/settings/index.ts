/*---------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------*/

/**
 * settings surface entry: DSH SettingsRoot editor pane + dsh.openSettings.
 *
 * Wave 3 lifecycle: returns a disposer that removes the surface-owned editor
 * pane / serializer / action registrations so a disabled or unloaded settings
 * surface leaves no callable entry or persisted tab owner behind.
 */

export async function activate(): Promise<() => void> {
	const contribution = await import('../../../workbench/contrib/dsh/browser/hosts/dshSettings.contribution.js');
	return () => {
		contribution.disposeDshSettingsSurface();
	};
}
