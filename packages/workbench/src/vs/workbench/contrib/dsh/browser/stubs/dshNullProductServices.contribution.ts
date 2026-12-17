/*---------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------*/

/**
 * W4.2 Q52 — null product services (renderer DI token owner).
 *
 * W4.2 comments out the three renderer implementation entry imports in
 * workbench.desktop.main.ts (:41 updateService / :66 telemetryService /
 * :86 customEndpointTelemetryService). This contribution is the single
 * owner of their DI tokens: only registerSingleton (Lazy), no behavior.
 */

import { InstantiationType, registerSingleton } from '../../../../../platform/instantiation/common/extensions.js';
import { IUpdateService } from '../../../../../platform/update/common/update.js';
import { ITelemetryService, ICustomEndpointTelemetryService } from '../../../../../platform/telemetry/common/telemetry.js';
import { NullTelemetryServiceShape, NullEndpointTelemetryService } from '../../../../../platform/telemetry/common/telemetryUtils.js';
import { DshNullUpdateService } from '../../../../../platform/dsh/common/dshNullUpdateService.js';

registerSingleton(IUpdateService, DshNullUpdateService, InstantiationType.Lazy);
registerSingleton(ITelemetryService, NullTelemetryServiceShape, InstantiationType.Lazy);
registerSingleton(ICustomEndpointTelemetryService, NullEndpointTelemetryService, InstantiationType.Lazy);
