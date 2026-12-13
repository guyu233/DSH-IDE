/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import assert from 'assert';
import { filterDshBootManifest } from '../../common/dshBootManifest.js';
import { ensureNoDisposablesAreLeakedInTestSuite } from '../../../../base/test/common/utils.js';

suite('DSH boot manifest filter', () => {
	ensureNoDisposablesAreLeakedInTestSuite();

	test('keeps shortcuts core; removes UI shortcuts and Host bottom-panel entries', () => {
		const manifest = {
			rev: 'test',
			entries: [
				{ id: '@deepseek-ai/dsh-client-ui-layout', url: 'plugins/??@deepseek-ai/dsh-client-ui-layout/client.js&rev=z' },
				{ id: '@deepseek-ai/dsh-client-shortcuts', url: 'plugins/??@deepseek-ai/dsh-client-shortcuts/client.js&rev=a' },
				{ id: '@deepseek-ai/dsh-client-ui-shortcuts', url: 'plugins/??@deepseek-ai/dsh-client-ui-shortcuts/client.js&rev=b' },
				{ id: 'dsh-better-sidebar', url: 'plugins/??dsh-better-sidebar/client.js&rev=c' },
				{ id: '@deepseek-ai/dsh-experimental-inspector', url: 'plugins/??@deepseek-ai/dsh-experimental-inspector/client.js&rev=d' },
				{ id: '@deepseek-ai/dsh-experimental-session-inspector', url: 'plugins/??@deepseek-ai/dsh-experimental-session-inspector/client.js&rev=e' },
			],
			batches: [
				{
					phase: 'application',
					url: 'plugins/??@deepseek-ai/dsh-client-ui-layout/client.js,@deepseek-ai/dsh-client-shortcuts/client.js,@deepseek-ai/dsh-client-ui-shortcuts/client.js,dsh-better-sidebar/client.js,@deepseek-ai/dsh-experimental-inspector/client.js,@deepseek-ai/dsh-experimental-session-inspector/client.js&rev=a',
					rev: 'a',
					entries: [
						'@deepseek-ai/dsh-client-ui-layout',
						'@deepseek-ai/dsh-client-shortcuts',
						'@deepseek-ai/dsh-client-ui-shortcuts',
						'dsh-better-sidebar',
						'@deepseek-ai/dsh-experimental-inspector',
						'@deepseek-ai/dsh-experimental-session-inspector',
					],
				},
			],
		};

		const filtered = filterDshBootManifest(manifest) as typeof manifest;
		assert.deepStrictEqual(filtered.entries.map(entry => entry.id), [
			'@deepseek-ai/dsh-client-ui-layout',
			'@deepseek-ai/dsh-client-shortcuts',
		]);
		// Combo URLs are exact Host resources: never edit them, or the whole
		// batch 404s and healthy siblings never load. Only the entry list is
		// filtered, because the module system validates it against the table.
		assert.strictEqual(filtered.batches[0].url, manifest.batches[0].url);
		assert.deepStrictEqual(filtered.batches[0].entries, [
			'@deepseek-ai/dsh-client-ui-layout',
			'@deepseek-ai/dsh-client-shortcuts',
		]);
	});

	test('keeps a batch whose only module was removed (URL must stay exact)', () => {
		const batch = {
			phase: 'application',
			url: 'plugins/??@deepseek-ai/dsh-client-ui-shortcuts/client.js&rev=a',
			rev: 'a',
			entries: ['@deepseek-ai/dsh-client-ui-shortcuts'],
		};
		const filtered = filterDshBootManifest({
			entries: [{ id: '@deepseek-ai/dsh-client-ui-shortcuts' }],
			batches: [batch],
		}) as { batches: { url: string; entries: string[] }[] };
		assert.strictEqual(filtered.batches[0].url, batch.url);
		assert.deepStrictEqual(filtered.batches[0].entries, []);
	});

	test('leaves malformed input untouched', () => {
		assert.strictEqual(filterDshBootManifest(null), null);
		assert.strictEqual(filterDshBootManifest('not a manifest'), 'not a manifest');
	});
});
