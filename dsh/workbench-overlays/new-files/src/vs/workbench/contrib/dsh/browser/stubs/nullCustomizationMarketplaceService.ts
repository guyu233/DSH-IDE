/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { CancellationToken } from '../../../../../base/common/cancellation.js';
import { Event } from '../../../../../base/common/event.js';
import { InstantiationType, registerSingleton } from '../../../../../platform/instantiation/common/extensions.js';
import { CustomizationMarketplaceQueryProgressCallback, ICustomizationMarketplacePage, ICustomizationMarketplaceQuery, ICustomizationMarketplaceService, ICustomizationMarketplaceSourcesChangeEvent } from '../../../../../platform/customizationMarketplace/common/customizationMarketplaceService.js';
import { IPlatformCustomizationMarketplaceService } from '../../../../../platform/customizationMarketplace/common/platformCustomizationMarketplaceService.js';

/**
 * DSH-IDE Wave4 PEEL: product customization marketplace boot removed.
 * Leftover DI still injects IPlatformCustomizationMarketplaceService — inert stub.
 */
class NullCustomizationMarketplaceService implements ICustomizationMarketplaceService {
	declare readonly _serviceBrand: undefined;
	readonly sources = [];
	readonly allSources = [];
	readonly onDidChangeSources: Event<ICustomizationMarketplaceSourcesChangeEvent> = Event.None;

	query(_options: ICustomizationMarketplaceQuery, _token: CancellationToken, _onProgress?: CustomizationMarketplaceQueryProgressCallback): Promise<ICustomizationMarketplacePage> {
		return Promise.resolve({ items: [] });
	}
}

registerSingleton(IPlatformCustomizationMarketplaceService, NullCustomizationMarketplaceService, InstantiationType.Delayed);
