/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import * as assert from 'assert';
import { ensureNoDisposablesAreLeakedInTestSuite } from '../../../../../base/test/common/utils.js';
import { Extensions as ConfigurationExtensions, IConfigurationRegistry } from '../../../../../platform/configuration/common/configurationRegistry.js';
import { Registry } from '../../../../../platform/registry/common/platform.js';
import { ConfigurationMigration, Extensions as WorkbenchConfigurationExtensions, IConfigurationMigrationRegistry } from '../../../../common/configuration.js';
import { ChatConfiguration } from '../../common/constants.js';
import { chatProgressConfigurationProperties } from '../../browser/chatProgressConfiguration.js';
import { CopilotCliConfigKey, copilotCliConfigSchema, isImageGenerationEnabledByDefault } from '../../../../../platform/chatContracts/common/copilotCliConfig.js';
import '../../browser/agentSessionsConfiguration.js';

const configurationProperties = Registry.as<IConfigurationRegistry>(ConfigurationExtensions.Configuration).getConfigurationProperties();
const peeledAgentSessionsSettings = [
	ChatConfiguration.UnifiedWorkspacePicker,
	ChatConfiguration.AutoMarkAsDoneMergedSessionsAfterDays,
	ChatConfiguration.AutoDeleteMarkedAsDoneMergedSessionsAfterDays,
].map(key => configurationProperties[key] === undefined);
const migrations = Registry.as<IConfigurationMigrationRegistry & { readonly migrations: readonly ConfigurationMigration[] }>(WorkbenchConfigurationExtensions.ConfigurationMigration).migrations;
const legacyAutoArchiveMigration = migrations.find(migration => migration.key === 'chat.agentSessions.autoArchiveMergedSessionsAfterDays');
const legacyAutoDeleteArchivedMigration = migrations.find(migration => migration.key === 'chat.agentSessions.autoDeleteArchivedMergedSessionsAfterDays');
const legacyProgressAnimationMigration = migrations.find(migration => migration.key === ChatConfiguration.PersistentProgress);
const legacyProgressVerbosityMigration = migrations.find(migration => migration.key === ChatConfiguration.PersistentProgressVerbosity);
const persistentProgressSetting = chatProgressConfigurationProperties[ChatConfiguration.PersistentProgress];

suite('Chat configuration', () => {

	ensureNoDisposablesAreLeakedInTestSuite();

	test('image generation defaults on in Insiders and off in Stable and development', () => {
		assert.deepStrictEqual(['stable', 'insider', undefined].map(isImageGenerationEnabledByDefault), [false, true, false]);
	});

	test('the Sunburst setting description includes input/output rates and account availability', () => {
		const description = copilotCliConfigSchema.definition[CopilotCliConfigKey.ImageGeneration].protocol.description;
		assert.ok(description, 'The Sunburst setting must have a price description');
		assert.deepStrictEqual({
			availability: description.includes('when available to your account'),
			unit: description.includes('AI credits per 1 million tokens'),
			textRates: description.includes('**Text tokens:** 500 input / 0 output'),
			imageRates: description.includes('**Image tokens:** 800 input / 3,000 output'),
			additional: description.includes('in addition to the conversation model'),
			variableRates: description.includes('Rates may change'),
			notPerImage: description.includes('not per-image prices'),
		}, {
			availability: true, unit: true, textRates: true, imageRates: true,
			additional: true, variableRates: true, notPerImage: true,
		});
	});

	test('does not register peeled Agents Window settings', () => {
		assert.deepStrictEqual(peeledAgentSessionsSettings, [true, true, true]);
	});

	test('defaults persistent progress to Draw regardless of product quality while allowing experiment overrides', () => {
		assert.deepStrictEqual({
			type: persistentProgressSetting.type,
			default: persistentProgressSetting.default,
			tags: persistentProgressSetting.tags,
			experiment: persistentProgressSetting.experiment,
		}, {
			type: 'string',
			default: 'draw',
			tags: ['experimental'],
			experiment: { mode: 'auto' },
		});
	});

	test('defines persistent progress animations and a separate verbosity setting', () => {
		const setting = chatProgressConfigurationProperties[ChatConfiguration.PersistentProgress];
		assert.deepStrictEqual({
			settings: Object.keys(chatProgressConfigurationProperties),
			type: setting.type,
			default: setting.default,
			values: setting.enum,
			labels: setting.enumItemLabels,
			descriptions: setting.enumDescriptions.length,
		}, {
			settings: ['chat.experimental.persistentProgress', 'chat.experimental.persistentProgressVerbosity'],
			type: 'string',
			default: 'draw',
			values: ['off', 'draw', 'drawMonochrome', 'drawMonochromeNoIcon'],
			labels: ['Off', 'Draw', 'Draw (Monochrome)', 'Draw (Monochrome, No Icon)'],
			descriptions: 4,
		});
	});

	test('migrates removed progress animations to Draw', async () => {
		assert.deepStrictEqual(await Promise.all(
			['weave', 'orbit', 'accordion', 'dial', 'ribbon'].map(value => legacyProgressAnimationMigration?.migrateFn(value, () => undefined)),
		), Array.from({ length: 5 }, () => ({ value: 'draw' })));
	});

	test('preserves current progress styles and absent settings during migration', async () => {
		assert.deepStrictEqual(await Promise.all(
			['off', 'draw', 'drawMonochrome', 'drawMonochromeNoIcon', undefined, 'unsupported'].map(value => legacyProgressAnimationMigration?.migrateFn(value, () => undefined)),
		), [[], [], [], [], [], []]);
	});

	test('defaults persistent progress verbosity to Compact tool previews', () => {
		const setting = chatProgressConfigurationProperties[ChatConfiguration.PersistentProgressVerbosity];
		assert.deepStrictEqual({
			type: setting.type,
			default: setting.default,
			values: setting.enum,
			labels: setting.enumItemLabels,
			descriptions: setting.enumDescriptions.length,
			tags: setting.tags,
		}, {
			type: 'string',
			default: 'compact',
			values: ['verbose', 'compact'],
			labels: ['Verbose', 'Compact'],
			descriptions: 2,
			tags: ['experimental'],
		});
	});

	test('migrates stored notVerbose progress verbosity to compact', async () => {
		assert.deepStrictEqual(await legacyProgressVerbosityMigration?.migrateFn('notVerbose', () => undefined), { value: 'compact' });
	});

	test('does not migrate explicit progress verbosity or absent settings', async () => {
		assert.deepStrictEqual(await Promise.all(
			['verbose', 'compact', undefined, 'unsupported'].map(value => legacyProgressVerbosityMigration?.migrateFn(value, () => undefined)),
		), [[], [], [], []]);
	});

	test('clears retired auto archive Agents Window settings', async () => {
		assert.deepStrictEqual({
			includeApplication: legacyAutoArchiveMigration?.includeApplication,
			result: await legacyAutoArchiveMigration?.migrateFn(15, () => undefined),
		}, {
			includeApplication: true,
			result: [
				['chat.agentSessions.autoArchiveMergedSessionsAfterDays', { value: undefined }],
				[ChatConfiguration.AutoMarkAsDoneMergedSessionsAfterDays, { value: undefined }],
			],
		});
	});

	test('clears retired auto delete Agents Window settings', async () => {
		assert.deepStrictEqual({
			includeApplication: legacyAutoDeleteArchivedMigration?.includeApplication,
			result: await legacyAutoDeleteArchivedMigration?.migrateFn(15, () => undefined),
		}, {
			includeApplication: true,
			result: [
				['chat.agentSessions.autoDeleteArchivedMergedSessionsAfterDays', { value: undefined }],
				[ChatConfiguration.AutoDeleteMarkedAsDoneMergedSessionsAfterDays, { value: undefined }],
			],
		});
	});

	test('migrates the legacy title generation settings to one strategy without overwriting it', async () => {
		const deferredSetting = 'chat.agentHost.experimental.deferredTitleGeneration';
		const activeAgentSetting = 'chat.agentHost.experimental.activeAgentTitleGeneration';
		const strategySetting = 'chat.agentHost.experimental.titleGeneration';
		const deferredMigration = migrations.find(migration => migration.key === deferredSetting);
		const activeAgentMigration = migrations.find(migration => migration.key === activeAgentSetting);

		assert.deepStrictEqual({
			application: [deferredMigration?.includeApplication, activeAgentMigration?.includeApplication],
			deferredOn: await deferredMigration?.migrateFn(true, () => undefined),
			deferredOff: await deferredMigration?.migrateFn(false, () => undefined),
			activeAgentOff: await activeAgentMigration?.migrateFn(false, () => undefined),
			activeAgentOffWithDeferredOn: await activeAgentMigration?.migrateFn(false, setting => setting === deferredSetting ? true : undefined),
			activeAgentOnWithStrategySet: await activeAgentMigration?.migrateFn(true, setting => setting === strategySetting ? 'agentReview' : undefined),
		}, {
			application: [true, true],
			deferredOn: [[deferredSetting, { value: undefined }], [strategySetting, { value: 'agentReview' }]],
			deferredOff: [[deferredSetting, { value: undefined }]],
			activeAgentOff: [[activeAgentSetting, { value: undefined }], [strategySetting, { value: 'utility' }]],
			activeAgentOffWithDeferredOn: [[activeAgentSetting, { value: undefined }], [strategySetting, { value: 'agentReview' }]],
			activeAgentOnWithStrategySet: [[activeAgentSetting, { value: undefined }]],
		});
	});
});
