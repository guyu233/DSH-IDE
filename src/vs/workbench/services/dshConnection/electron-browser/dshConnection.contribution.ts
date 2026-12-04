/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { InstantiationType, registerSingleton } from '../../../../platform/instantiation/common/extensions.js';
import { IDshConnectionService } from '../common/dshConnection.js';
import { DshConnectionService } from './dshConnectionService.js';

/** Window-level connection control plane — register before IDshSurfaceService. */
registerSingleton(IDshConnectionService, DshConnectionService, InstantiationType.Eager);
