/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { AgentHostActiveAgentTitleGenerationSettingId, AgentHostDeferredTitleGenerationSettingId, AgentHostTitleGenerationSettingId } from '../../../../platform/chatContracts/common/agentService.js';
import { migrateLegacyTitleGenerationSettings } from '../../../../platform/chatContracts/common/titleGenerationConfiguration.js';
import { ConfigurationKeyValuePairs, Extensions as WorkbenchConfigurationExtensions, IConfigurationMigrationRegistry } from '../../../common/configuration.js';
import { Registry } from '../../../../platform/registry/common/platform.js';
import { ChatConfiguration } from '../common/constants.js';

const legacyAutoArchiveMergedSessionsAfterDaysSetting = 'chat.agentSessions.autoArchiveMergedSessionsAfterDays';
const legacyAutoDeleteArchivedMergedSessionsAfterDaysSetting = 'chat.agentSessions.autoDeleteArchivedMergedSessionsAfterDays';

/** Wave1 PEEL: Agents Window / harness product settings unregistered; migrations only clear retired keys. */
Registry.as<IConfigurationMigrationRegistry>(WorkbenchConfigurationExtensions.ConfigurationMigration).registerConfigurationMigrations([{
	key: legacyAutoArchiveMergedSessionsAfterDaysSetting,
	includeApplication: true,
	migrateFn: () => ([
		[legacyAutoArchiveMergedSessionsAfterDaysSetting, { value: undefined }],
		[ChatConfiguration.AutoMarkAsDoneMergedSessionsAfterDays, { value: undefined }],
	] satisfies ConfigurationKeyValuePairs),
}, {
	key: legacyAutoDeleteArchivedMergedSessionsAfterDaysSetting,
	includeApplication: true,
	migrateFn: () => ([
		[legacyAutoDeleteArchivedMergedSessionsAfterDaysSetting, { value: undefined }],
		[ChatConfiguration.AutoDeleteMarkedAsDoneMergedSessionsAfterDays, { value: undefined }],
	] satisfies ConfigurationKeyValuePairs),
}]);

for (const key of [AgentHostDeferredTitleGenerationSettingId, AgentHostActiveAgentTitleGenerationSettingId]) {
	Registry.as<IConfigurationMigrationRegistry>(WorkbenchConfigurationExtensions.ConfigurationMigration).registerConfigurationMigrations([{
		key,
		includeApplication: true,
		migrateFn: (value, accessor) => {
			const pairs: ConfigurationKeyValuePairs = [[key, { value: undefined }]];
			if (accessor(AgentHostTitleGenerationSettingId) === undefined) {
				const strategy = migrateLegacyTitleGenerationSettings(
					key === AgentHostDeferredTitleGenerationSettingId ? value : accessor(AgentHostDeferredTitleGenerationSettingId),
					key === AgentHostActiveAgentTitleGenerationSettingId ? value : accessor(AgentHostActiveAgentTitleGenerationSettingId),
				);
				if (strategy !== undefined) {
					pairs.push([AgentHostTitleGenerationSettingId, { value: strategy }]);
				}
			}
			return pairs;
		},
	}]);
}
