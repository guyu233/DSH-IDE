/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import assert from 'assert';
import { filterDshBootManifest, removeModuleFromBatchUrl } from '../../common/dshBootManifest.js';

suite('DSH boot manifest filter', () => {

	test('keeps shortcuts core; removes UI shortcuts and Host bottom-panel leaves', () => {
		const manifest = {
			rev: 'test',
			entries: [
				{ id: '@deepseek-ai/dsh-client-ui-layout', url: 'plugins/??@deepseek-ai/dsh-client-ui-layout/client.js&rev=z' },
				{ id: '@deepseek-ai/dsh-client-shortcuts', url: 'plugins/??@deepseek-ai/dsh-client-shortcuts/client.js&rev=a' },
				{ id: '@deepseek-ai/dsh-client-ui-shortcuts', url: 'plugins/??@deepseek-ai/dsh-client-ui-shortcuts/client.js&rev=b' },
				{ id: 'dsh-better-sidebar', url: 'plugins/??dsh-better-sidebar/client.js&rev=c' },
				{ id: '@deepseek-ai/dsh-experimental-inspector', url: 'plugins/??@deepseek-ai/dsh-experimental-inspector/client.js&rev=d' },
			],
			batches: [
				{
					phase: 'application',
					url: 'plugins/??@deepseek-ai/dsh-client-ui-layout/client.js,@deepseek-ai/dsh-client-shortcuts/client.js,@deepseek-ai/dsh-client-ui-shortcuts/client.js,dsh-better-sidebar/client.js,@deepseek-ai/dsh-experimental-inspector/client.js&rev=a',
					rev: 'a',
					entries: [
						'@deepseek-ai/dsh-client-ui-layout',
						'@deepseek-ai/dsh-client-shortcuts',
						'@deepseek-ai/dsh-client-ui-shortcuts',
						'dsh-better-sidebar',
						'@deepseek-ai/dsh-experimental-inspector',
					],
				},
			],
		};

		const filtered = filterDshBootManifest(manifest) as typeof manifest;
		assert.deepStrictEqual(filtered.entries.map(entry => entry.id), [
			'@deepseek-ai/dsh-client-ui-layout',
			'@deepseek-ai/dsh-client-shortcuts',
		]);
		assert.deepStrictEqual(filtered.batches[0].entries, [
			'@deepseek-ai/dsh-client-ui-layout',
			'@deepseek-ai/dsh-client-shortcuts',
		]);
		assert.strictEqual(
			filtered.batches[0].url,
			'plugins/??@deepseek-ai/dsh-client-ui-layout/client.js,@deepseek-ai/dsh-client-shortcuts/client.js&rev=a',
		);
	});

	test('keeps the double question mark when the first module is removed', () => {
		assert.strictEqual(
			removeModuleFromBatchUrl('plugins/??@deepseek-ai/dsh-client-ui-shortcuts/client.js,@deepseek-ai/dsh-client-ui-layout/client.js&rev=a', '@deepseek-ai/dsh-client-ui-shortcuts'),
			'plugins/??@deepseek-ai/dsh-client-ui-layout/client.js&rev=a',
		);
	});

	test('keeps the double question mark when the last module is removed', () => {
		assert.strictEqual(
			removeModuleFromBatchUrl('plugins/??@deepseek-ai/dsh-client-ui-layout/client.js,@deepseek-ai/dsh-client-ui-shortcuts/client.js&rev=a', '@deepseek-ai/dsh-client-ui-shortcuts'),
			'plugins/??@deepseek-ai/dsh-client-ui-layout/client.js&rev=a',
		);
	});

	test('drops a batch whose only entry was removed', () => {
		const filtered = filterDshBootManifest({
			entries: [{ id: '@deepseek-ai/dsh-client-ui-shortcuts' }],
			batches: [{
				phase: 'application',
				url: 'plugins/??@deepseek-ai/dsh-client-ui-shortcuts/client.js&rev=a',
				rev: 'a',
				entries: ['@deepseek-ai/dsh-client-ui-shortcuts'],
			}],
		}) as { batches: unknown[] };
		assert.deepStrictEqual(filtered.batches, []);
	});

	test('leaves malformed input untouched', () => {
		assert.strictEqual(filterDshBootManifest(null), null);
		assert.strictEqual(filterDshBootManifest('not a manifest'), 'not a manifest');
	});
});
