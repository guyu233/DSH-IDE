/*---------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------*/

/** settings surface entry: DSH SettingsRoot editor pane + dsh.openSettings. */

export async function activate(): Promise<void> {
	await import('../../../workbench/contrib/dsh/browser/hosts/dshSettings.contribution.js');
}
