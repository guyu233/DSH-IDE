/*---------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------*/

/**
 * Product-layer entry, imported by the registered stock hook
 * `workbench/contrib/dsh/browser/dsh.contribution.ts`.
 *
 * Registers the surface assembly service and one Workbench contribution that
 * initializes it after restore. Surface entries themselves are loaded by the
 * assembly service only for installed + enabled surfaces.
 */

import { InstantiationType, registerSingleton } from '../../platform/instantiation/common/extensions.js';
import { IWorkbenchContribution, registerWorkbenchContribution2, WorkbenchPhase } from '../../workbench/common/contributions.js';
import { IDshSurfaceAssemblyService, DshSurfaceAssemblyService } from './surfaceAssemblyService.js';
import './surfaceManifestAction.js';

registerSingleton(IDshSurfaceAssemblyService, DshSurfaceAssemblyService, InstantiationType.Lazy);

class DshSurfaceAssemblyContribution implements IWorkbenchContribution {
	static readonly ID = 'workbench.contrib.dshSurfaceAssembly';
	constructor(
		@IDshSurfaceAssemblyService private readonly assembly: IDshSurfaceAssemblyService,
	) {
		void this.assembly.initialize();
	}
}

registerWorkbenchContribution2(DshSurfaceAssemblyContribution.ID, DshSurfaceAssemblyContribution, WorkbenchPhase.AfterRestored);
