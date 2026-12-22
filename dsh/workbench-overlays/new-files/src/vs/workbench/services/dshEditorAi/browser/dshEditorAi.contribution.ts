/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { InstantiationType, registerSingleton } from '../../../../platform/instantiation/common/extensions.js';
import { IDshEditorAiService } from '../common/dshEditorAi.js';
import { DshEditorAiService } from './dshEditorAiService.js';

registerSingleton(IDshEditorAiService, DshEditorAiService, InstantiationType.Delayed);
