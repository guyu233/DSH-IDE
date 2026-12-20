/*---------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------*/

/**
 * `dsh.surfaces.openManifest` (WB-Q22 / 21 \u00a73.3).
 *
 * Always available \u2014 also when the manifest is invalid or zero surfaces are
 * enabled, because this is the door the user needs to repair the manifest.
 * Opens the existing file as-is; when missing, creates the minimal override
 * file first (never snapshots built-in defaults). v1 has no hot reload: the
 * manifest is read once at startup, so save + restart window applies changes.
 */

import { Action2, registerAction2 } from '../../platform/actions/common/actions.js';
import { ServicesAccessor } from '../../platform/instantiation/common/instantiation.js';
import { IFileService } from '../../platform/files/common/files.js';
import { IEditorService } from '../../workbench/services/editor/common/editorService.js';
import { IDshSurfaceAssemblyService, ensureSurfaceManifestFile } from './surfaceAssemblyService.js';

export const DSH_OPEN_SURFACE_MANIFEST_COMMAND_ID = 'dsh.surfaces.openManifest';

class OpenDshSurfaceManifestAction extends Action2 {
	constructor() {
		super({
			id: DSH_OPEN_SURFACE_MANIFEST_COMMAND_ID,
			title: { value: 'DSH: Open Surface Manifest', original: 'DSH: Open Surface Manifest' },
			category: { value: 'DSH', original: 'DSH' },
			f1: true,
		});
	}

	override async run(accessor: ServicesAccessor): Promise<void> {
		const assembly = accessor.get(IDshSurfaceAssemblyService);
		const resource = await ensureSurfaceManifestFile(accessor.get(IFileService), assembly.manifestFile);
		await accessor.get(IEditorService).openEditor({ resource, options: { pinned: true } });
	}
}

registerAction2(OpenDshSurfaceManifestAction);
