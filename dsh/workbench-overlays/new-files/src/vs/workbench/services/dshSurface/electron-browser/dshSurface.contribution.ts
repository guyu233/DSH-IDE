/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { InstantiationType, registerSingleton } from '../../../../platform/instantiation/common/extensions.js';
import { IDshSurfaceService } from '../common/dshSurface.js';
import { DshSurfaceService } from './dshSurfaceService.js';

// Wave 1 (WB-Q22 / 21 §3.4): Lazy — the window-level DSH runtime is created only
// when the first installed + enabled surface actually mounts (conversation at
// startup, settings/rightbar/plugin-manager on demand). With zero enabled
// surfaces nothing ever resolves this service, so no DSH frontend runtime starts.
registerSingleton(IDshSurfaceService, DshSurfaceService, InstantiationType.Lazy);
