/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { InstantiationType, registerSingleton } from '../../../../platform/instantiation/common/extensions.js';
import { IWorkbenchContribution, registerWorkbenchContribution2, WorkbenchPhase } from '../../../common/contributions.js';
import { IDshSurfaceService } from '../common/dshSurface.js';
import { DshSurfaceService } from './dshSurfaceService.js';

registerSingleton(IDshSurfaceService, DshSurfaceService, InstantiationType.Eager);

/**
 * Boots the window-level DSH runtime after the workbench restores, independent
 * of whether Chat or Settings has opened yet.
 */
class DshSurfaceBootstrapContribution implements IWorkbenchContribution {

	static readonly ID = 'workbench.contrib.dshSurfaceBootstrap';

	constructor(
		@IDshSurfaceService dshSurfaceService: IDshSurfaceService,
	) {
		void dshSurfaceService.ensureBooted();
	}
}

registerWorkbenchContribution2(DshSurfaceBootstrapContribution.ID, DshSurfaceBootstrapContribution, WorkbenchPhase.AfterRestored);
