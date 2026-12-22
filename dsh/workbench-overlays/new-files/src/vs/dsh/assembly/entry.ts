/*---------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------*/

/**
 * Product-layer entry, imported by the registered stock hook
 * `workbench/contrib/dsh/browser/dsh.contribution.ts`.
 *
 * Registers the surface assembly service and one Workbench contribution that
 * initializes it when services are ready (BlockRestore), so reading the
 * manifest and importing enabled surface entries overlaps UI restore. Surface
 * entries themselves are loaded by the assembly service only for installed +
 * enabled surfaces; with none enabled no DSH runtime is started.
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

// OO-13 (stage 3): start manifest/entry loading at Ready instead of idling until
// AfterRestored; initialize() is async and never blocks the restore itself.
registerWorkbenchContribution2(DshSurfaceAssemblyContribution.ID, DshSurfaceAssemblyContribution, WorkbenchPhase.BlockRestore);
