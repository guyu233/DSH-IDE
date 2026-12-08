/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { Event } from '../../../../../base/common/event.js';
import { InstantiationType, registerSingleton } from '../../../../../platform/instantiation/common/extensions.js';
import { IMcpGalleryManifest, IMcpGalleryManifestService, McpGalleryManifestStatus } from '../../../../../platform/mcp/common/mcpGalleryManifest.js';

/**
 * DSH-IDE A3: Product MCP gallery surface removed. Leftover marketplace DI
 * still injects IMcpGalleryManifestService — provide an unavailable stub.
 */
class NullMcpGalleryManifestService implements IMcpGalleryManifestService {
	declare readonly _serviceBrand: undefined;
	readonly mcpGalleryManifestStatus = McpGalleryManifestStatus.Unavailable;
	readonly onDidChangeMcpGalleryManifestStatus = Event.None;
	readonly onDidChangeMcpGalleryManifest = Event.None;
	async getMcpGalleryManifest(): Promise<IMcpGalleryManifest | null> { return null; }
	async getDefaultMcpGalleryManifest(): Promise<IMcpGalleryManifest | null> { return null; }
}

registerSingleton(IMcpGalleryManifestService, NullMcpGalleryManifestService, InstantiationType.Delayed);
