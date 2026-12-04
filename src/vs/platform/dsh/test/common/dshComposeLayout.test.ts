/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import assert from 'assert';
import {
	DSH_UI_LAYOUT_MODULE_ID,
	isDshUiLayoutPluginUrl,
	stripUiLayoutFromBootBatches,
} from '../../common/dshComposeLayout.js';

suite('DSH compose layout remap', () => {

	test('detects ui-layout plugin URLs', () => {
		assert.strictEqual(isDshUiLayoutPluginUrl('plugins/@deepseek-ai/dsh-client-ui-layout/client.js?rev=1'), true);
		assert.strictEqual(isDshUiLayoutPluginUrl('/plugins/@deepseek-ai/dsh-client-ui-conversation/client.js'), false);
	});

	test('strips ui-layout from combo batches but keeps entries', () => {
		const manifest = {
			entries: [{ id: DSH_UI_LAYOUT_MODULE_ID }, { id: '@deepseek-ai/dsh-client-ui-sidebar' }],
			batches: [
				{ url: `plugins/??${DSH_UI_LAYOUT_MODULE_ID}/client.js,@deepseek-ai/dsh-client-ui-sidebar/client.js&rev=a` },
			],
		};
		const next = stripUiLayoutFromBootBatches(manifest) as typeof manifest;
		assert.strictEqual(next.entries.length, 2);
		assert.ok(!String(next.batches[0]?.url).includes('ui-layout'));
		assert.ok(String(next.batches[0]?.url).includes('ui-sidebar'));
	});
});
