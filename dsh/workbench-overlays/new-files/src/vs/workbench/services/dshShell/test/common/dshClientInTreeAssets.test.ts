/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import assert from 'assert';
import {
	dshClientPackageDirName,
	dshInTreeClientEntryCandidates,
	parseDshInTreePluginUrl,
	resolveDshInTreePluginFsPath,
} from '../../common/dshClientInTreeAssets.js';
import { ensureNoDisposablesAreLeakedInTestSuite } from '../../../../../base/test/common/utils.js';

suite('DSH in-tree client plugin URLs', () => {
	ensureNoDisposablesAreLeakedInTestSuite();

	test('maps package name to dsh/client dir', () => {
		assert.strictEqual(
			dshClientPackageDirName('@deepseek-ai/dsh-client-ui-conversation'),
			'ui-conversation',
		);
		assert.strictEqual(dshClientPackageDirName('@deepseek-ai/dsh-web-frontend'), undefined);
	});

	test('parses document-relative chunk URL', () => {
		const ref = parseDshInTreePluginUrl('plugins/@deepseek-ai/dsh-client-ui-conversation/client.js?rev=abc');
		assert.ok(ref);
		assert.strictEqual(ref!.packageName, '@deepseek-ai/dsh-client-ui-conversation');
		assert.strictEqual(ref!.dirName, 'ui-conversation');
		assert.strictEqual(ref!.relativePath, 'client.js');
		assert.strictEqual(ref!.isAsset, false);
	});

	test('parses absolute plugins asset URL', () => {
		const ref = parseDshInTreePluginUrl(
			'http://127.0.0.1:9/plugins/@deepseek-ai/dsh-client-ui-theme/assets/icon-1a2b.png',
		);
		assert.ok(ref);
		assert.strictEqual(ref!.isAsset, true);
		assert.strictEqual(ref!.relativePath, 'icon-1a2b.png');
	});

	test('rejects combo plugin routes', () => {
		assert.strictEqual(
			parseDshInTreePluginUrl('plugins/??@deepseek-ai/dsh-client-ui-chat,@deepseek-ai/dsh-client-ui-conversation&rev=1'),
			undefined,
		);
	});

	test('resolves fs paths under client root', () => {
		const ref = parseDshInTreePluginUrl('/plugins/@deepseek-ai/dsh-client-ui-chat/client.js')!;
		assert.strictEqual(
			resolveDshInTreePluginFsPath('D:/DSH-IDE/dsh/client', ref).replace(/\\/g, '/'),
			'D:/DSH-IDE/dsh/client/ui-chat/lib/client.js',
		);
		const asset = parseDshInTreePluginUrl('plugins/@deepseek-ai/dsh-client-ui-theme/assets/a/b.svg')!;
		assert.strictEqual(
			resolveDshInTreePluginFsPath('D:/DSH-IDE/dsh/client', asset).replace(/\\/g, '/'),
			'D:/DSH-IDE/dsh/client/ui-theme/lib/assets/a/b.svg',
		);
	});

	test('offers client.browser.js fallback for client.js', () => {
		const paths = dshInTreeClientEntryCandidates('D:/DSH-IDE/dsh/client/connection/lib/client.js');
		assert.deepStrictEqual(
			paths.map(p => p.replace(/\\/g, '/')),
			[
				'D:/DSH-IDE/dsh/client/connection/lib/client.js',
				'D:/DSH-IDE/dsh/client/connection/lib/client.browser.js',
			],
		);
	});
});
