/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { Disposable } from '../../../../base/common/lifecycle.js';
import { ICommandService } from '../../../../platform/commands/common/commands.js';
import { IWorkbenchContribution, registerWorkbenchContribution2, WorkbenchPhase } from '../../../common/contributions.js';
import { INativeWorkbenchEnvironmentService } from '../../../services/environment/electron-browser/environmentService.js';
import { DSH_OPEN_SETTINGS_COMMAND_ID } from '../browser/hosts/dshSettingsIds.js';

/**
 * Cursor-style settings handoff: the Host plugin launches/focuses the IDE with
 * `--dsh-open-settings`; once the workbench restores, open the settings tab.
 *
 * Native-workbench only: `args` lives on `INativeWorkbenchEnvironmentService`,
 * which the browser layer may not import — hence this file sits in
 * `electron-browser` and is loaded from `workbench.desktop.main.ts`.
 */
class DshOpenSettingsOnLaunchContribution extends Disposable implements IWorkbenchContribution {

	static readonly ID = 'workbench.contrib.dshOpenSettingsOnLaunch';

	constructor(
		@INativeWorkbenchEnvironmentService environmentService: INativeWorkbenchEnvironmentService,
		@ICommandService commandService: ICommandService,
	) {
		super();
		if (environmentService.args['dsh-open-settings']) {
			void commandService.executeCommand(DSH_OPEN_SETTINGS_COMMAND_ID);
		}
	}
}

registerWorkbenchContribution2(DshOpenSettingsOnLaunchContribution.ID, DshOpenSettingsOnLaunchContribution, WorkbenchPhase.AfterRestored);
