/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { InstantiationType, registerSingleton } from '../../../../platform/instantiation/common/extensions.js';
import { IDshAccountService } from '../common/dshAccount.js';
import { DshAccountService } from './dshAccountService.js';

registerSingleton(IDshAccountService, DshAccountService, InstantiationType.Delayed);
