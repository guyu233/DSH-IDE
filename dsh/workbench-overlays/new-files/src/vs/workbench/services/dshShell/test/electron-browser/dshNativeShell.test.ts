/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import assert from 'assert';
import type { IDshRouteTable } from '../../../../../platform/dsh/common/dshProtocol.js';
import { multiModuleComboEntries, singlePackageComboReference } from '../../electron-browser/dshNativeShell.js';
import { rewriteDshFetchTarget } from '../../electron-browser/dshTransportRewrite.js';
import { ensureNoDisposablesAreLeakedInTestSuite } from '../../../../../base/test/common/utils.js';

suite('DSH native shell fetch bridge', () => {
	ensureNoDisposablesAreLeakedInTestSuite();

	const origin = 'http://127.0.0.1:4567';
	const routes: IDshRouteTable = {
		exact: [
			{ path: '/dsh-market/update-notifications', kind: 'exact', resource: false },
			{ path: '/dsh-builtin-browser/reference/deliveries', kind: 'exact', resource: false },
			{ path: '/dsh-builtin-browser/browser/open-request', kind: 'exact', resource: false },
		],
		prefixes: [
			{ path: '/api', kind: 'prefix', resource: false },
			{ path: '/api/michengai', kind: 'prefix', resource: false },
		],
		upgrades: [],
		fallback: false,
	};

	test('rewrites a package-root DSH path', () => {
		assert.strictEqual(
			rewriteDshFetchTarget('/dsh-market/update-notifications', origin, routes),
			`${origin}/dsh-market/update-notifications`,
		);
	});

	test('rewrites Host paths that carry a query string', () => {
		assert.strictEqual(
			rewriteDshFetchTarget('/dsh-builtin-browser/reference/deliveries?sessionId=x&includeConsumed=1', origin, routes),
			`${origin}/dsh-builtin-browser/reference/deliveries?sessionId=x&includeConsumed=1`,
		);
		assert.strictEqual(
			rewriteDshFetchTarget('/dsh-builtin-browser/browser/open-request?session=probe', origin, routes),
			`${origin}/dsh-builtin-browser/browser/open-request?session=probe`,
		);
	});

	test('rewrites a vscode-file workbench path without .html', () => {
		assert.strictEqual(
			rewriteDshFetchTarget('vscode-file://vscode-app/d:/DSH-IDE/out/vs/code/electron-browser/workbench/dsh-market/update-notifications', origin, routes),
			`${origin}/dsh-market/update-notifications`,
		);
	});

	test('rewrites a workbench pathname produced by document.baseURI', () => {
		assert.strictEqual(
			rewriteDshFetchTarget('/d:/DSH-IDE/out/vs/code/electron-browser/workbench/dsh-market/update-notifications', origin, routes),
			`${origin}/dsh-market/update-notifications`,
		);
	});

	test('rewrites a vscode-file workbench.html path under an /api prefix', () => {
		assert.strictEqual(
			rewriteDshFetchTarget('vscode-file://vscode-app/d:/DSH-IDE/out/vs/code/electron-browser/workbench/workbench.html/api/michengai/dsh-archive-manager/settings', origin, routes),
			`${origin}/api/michengai/dsh-archive-manager/settings`,
		);
	});

	test('keeps non-DSH and unrelated workbench requests untouched', () => {
		assert.strictEqual(rewriteDshFetchTarget('https://example.com/dsh-market', origin, routes), undefined);
		assert.strictEqual(
			rewriteDshFetchTarget('vscode-file://vscode-app/d:/DSH-IDE/out/vs/code/electron-browser/workbench/other/x', origin, routes),
			undefined,
		);
	});

	test('re-anchors absolute loopback DSH API calls to the one origin', () => {
		assert.strictEqual(
			rewriteDshFetchTarget('http://localhost:57154/api/michengai/dsh-archive-manager/settings', origin, routes),
			`${origin}/api/michengai/dsh-archive-manager/settings`,
		);
		assert.strictEqual(
			rewriteDshFetchTarget('https://example.com/api/other', origin, routes),
			undefined,
		);
	});

	test('rewrites product data-plane /assets even when route table omits it', () => {
		assert.strictEqual(
			rewriteDshFetchTarget('/assets/index-abc.js', origin, routes),
			`${origin}/assets/index-abc.js`,
		);
	});

	test('honors Host fallback=true for unknown absolute paths', () => {
		const withFallback: IDshRouteTable = { ...routes, fallback: true };
		assert.strictEqual(
			rewriteDshFetchTarget('/timeline/feed', origin, withFallback),
			`${origin}/timeline/feed`,
		);
		assert.strictEqual(
			rewriteDshFetchTarget('/timeline/feed', origin, routes),
			undefined,
		);
	});

	test('keeps local vscode-file assets out of the Host fallback route', () => {
		// The native shell reads the in-tree lib-manifest.json through
		// FileAccess (vscode-file://). A Host route table with fallback:true must
		// not forward that absolute filesystem path to the Host (404 → boot abort).
		const withFallback: IDshRouteTable = { ...routes, fallback: true };
		const localManifest = 'vscode-file://vscode-app/d:/DSH-IDE/packages/host/app/dsh/client/lib-manifest.json';
		assert.strictEqual(rewriteDshFetchTarget(localManifest, origin, withFallback), undefined);
		assert.strictEqual(rewriteDshFetchTarget(localManifest, origin, routes), undefined);
		// Workbench-document paths under /api still route to the Host.
		assert.strictEqual(
			rewriteDshFetchTarget('vscode-file://vscode-app/d:/DSH-IDE/packages/host/app/out/vs/code/electron-browser/workbench/workbench.html/api/status', origin, withFallback),
			`${origin}/api/status`,
		);
	});
});

suite('DSH native shell combo expansion', () => {
	ensureNoDisposablesAreLeakedInTestSuite();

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
