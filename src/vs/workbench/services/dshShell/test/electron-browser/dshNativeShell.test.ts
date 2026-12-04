/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import assert from 'assert';
import { multiModuleComboEntries, singlePackageComboReference } from '../../electron-browser/dshNativeShell.js';
import { rewriteDshFetchTarget } from '../../electron-browser/dshTransportRewrite.js';

suite('DSH native shell fetch bridge', () => {

	const origin = 'http://127.0.0.1:4567';

	test('rewrites a package-root DSH path', () => {
		assert.strictEqual(
			rewriteDshFetchTarget('/dsh-market/update-notifications', origin),
			`${origin}/dsh-market/update-notifications`,
		);
	});

	test('rewrites a vscode-file workbench path without .html', () => {
		assert.strictEqual(
			rewriteDshFetchTarget('vscode-file://vscode-app/d:/DSH-IDE/out/vs/code/electron-browser/workbench/dsh-market/update-notifications', origin),
			`${origin}/dsh-market/update-notifications`,
		);
	});

	test('rewrites a workbench pathname produced by document.baseURI', () => {
		assert.strictEqual(
			rewriteDshFetchTarget('/d:/DSH-IDE/out/vs/code/electron-browser/workbench/dsh-market/update-notifications', origin),
			`${origin}/dsh-market/update-notifications`,
		);
	});

	test('rewrites a vscode-file workbench.html path', () => {
		assert.strictEqual(
			rewriteDshFetchTarget('vscode-file://vscode-app/d:/DSH-IDE/out/vs/code/electron-browser/workbench/workbench.html/api/context/facts', origin),
			`${origin}/api/context/facts`,
		);
	});

	test('keeps non-DSH and unrelated workbench requests untouched', () => {
		assert.strictEqual(rewriteDshFetchTarget('https://example.com/dsh-market', origin), undefined);
		assert.strictEqual(
			rewriteDshFetchTarget('vscode-file://vscode-app/d:/DSH-IDE/out/vs/code/electron-browser/workbench/other/x', origin),
			undefined,
		);
	});

	test('re-anchors absolute loopback DSH API calls to the one origin', () => {
		assert.strictEqual(
			rewriteDshFetchTarget('http://localhost:57154/api/michengai/dsh-archive-manager/settings', origin),
			`${origin}/api/michengai/dsh-archive-manager/settings`,
		);
		assert.strictEqual(
			rewriteDshFetchTarget('https://example.com/api/other', origin),
			undefined,
		);
	});
});

suite('DSH native shell combo expansion', () => {

	test('splits a multi-module application batch into entry ids', () => {
		assert.deepStrictEqual(
			multiModuleComboEntries('plugins/??@deepseek-ai/dsh-client-ui-chat/client.js,dsh-ide/client.js&rev=abc'),
			['@deepseek-ai/dsh-client-ui-chat', 'dsh-ide'],
		);
	});

	test('leaves single-package and plain URLs alone', () => {
		assert.strictEqual(multiModuleComboEntries('plugins/??dsh-ide/client.js&rev=abc'), undefined);
		assert.strictEqual(multiModuleComboEntries('plugins/@deepseek-ai/dsh-client-ui-chat/client.js'), undefined);
	});

	test('normalizes a single-package combo to a plugin path', () => {
		assert.strictEqual(
			singlePackageComboReference('plugins/??@deepseek-ai/dsh-client-ui-chat/client.js&rev=abc'),
			'/plugins/@deepseek-ai/dsh-client-ui-chat/client.js',
		);
		assert.strictEqual(
			singlePackageComboReference('plugins/??a/client.js,b/client.js&rev=abc'),
			undefined,
		);
	});
});
