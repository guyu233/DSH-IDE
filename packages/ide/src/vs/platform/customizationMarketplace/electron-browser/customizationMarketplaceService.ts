/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { CancellationToken } from '../../../base/common/cancellation.js';
import { Event } from '../../../base/common/event.js';
import { Lazy } from '../../../base/common/lazy.js';
import { IConfigurationService } from '../../configuration/common/configuration.js';
import { CustomizationMarketplaceQueryProgressCallback, CustomizationMarketplaceService, ICustomizationMarketplacePage, ICustomizationMarketplaceQuery, ICustomizationMarketplaceService, ICustomizationMarketplaceSourcesChangeEvent } from '../common/customizationMarketplaceService.js';
import { CustomizationMarketplaceSources, queryEnabledCustomizationMarketplaceSources } from '../common/customizationMarketplaceSources.js';

/**
 * DSH-IDE Wave4 PEEL: product marketplace DI no longer boots from desktop.main.
 * Runtime uses NullCustomizationMarketplaceService; this class remains for unit tests only.
 */
export class NativeCustomizationMarketplaceService implements ICustomizationMarketplaceService {
	declare readonly _serviceBrand: undefined;
	readonly allSources = [
		CustomizationMarketplaceSources.PluginMarketplaces,
		CustomizationMarketplaceSources.AgentFinderPublicFeed,
		CustomizationMarketplaceSources.CopilotConnectors,
	];
	readonly onDidChangeSources: Event<ICustomizationMarketplaceSourcesChangeEvent> = Event.None;
	get sources() { return this.allSources; }
	private readonly service: Lazy<CustomizationMarketplaceService>;

	constructor(
		@IConfigurationService private readonly configurationService: IConfigurationService,
	) {
		this.service = new Lazy(() => new CustomizationMarketplaceService([]));
	}

	query(options: ICustomizationMarketplaceQuery, token: CancellationToken, onProgress?: CustomizationMarketplaceQueryProgressCallback): Promise<ICustomizationMarketplacePage> {
		return queryEnabledCustomizationMarketplaceSources(
			this.configurationService, this.sources, options, token,
			(request, token, onProgress) => this.service.value.query(request, token, onProgress),
			onProgress,
		);
	}
}
