/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import assert from 'assert';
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
});
