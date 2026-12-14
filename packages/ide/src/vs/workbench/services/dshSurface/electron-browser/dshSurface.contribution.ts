/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { InstantiationType, registerSingleton } from '../../../../platform/instantiation/common/extensions.js';
import { IDshSurfaceService } from '../common/dshSurface.js';
import { DshSurfaceService } from './dshSurfaceService.js';

// Eager so EditorPeer connection / status consumers resolve immediately.
// Full native-shell + client mount waits for first Chat/Settings ensureBooted().
registerSingleton(IDshSurfaceService, DshSurfaceService, InstantiationType.Eager);
