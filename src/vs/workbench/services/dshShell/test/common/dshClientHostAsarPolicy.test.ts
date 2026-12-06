/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import assert from 'assert';
import { resolveDshClientAssetSource } from '../../common/dshClientAssetSource.js';
import {
	canLoadDshClientFromHostAsar,
	DSH_HOST_ASAR_PACKAGE_ALLOWLIST,
	DSH_HOST_ASAR_PACKAGE_DENYLIST,
	parseHostAsarAllowEnvExtras,
	resolveDshHostAsarClientModulesRoot,
} from '../../common/dshClientHostAsarPolicy.js';
import {
	resolveDshHostAsarCandidateFsPaths,
	resolveDshHostAsarPluginFsPath,
} from '../../common/dshClientHostAsarAssets.js';
import {
	dshInTreeClientEntryCandidates,
	parseDshInTreePluginUrl,
} from '../../common/dshClientInTreeAssets.js';

suite('DSH host-asar policy', () => {

	const borrowEnv: NodeJS.Dict<string> = {
		DSH_IDE_BORROWED_CLIENT_MODULES: 'C:\\DSH\\resources\\app.asar\\dsh\\node_modules\\@deepseek-ai',
	};

	test('resolveDshClientAssetSource respects kill switch and borrow env', () => {
		// common/ takes an explicit env map — never free `process` (sandbox has none).
		assert.strictEqual(resolveDshClientAssetSource({}), 'in-tree');
		assert.strictEqual(resolveDshClientAssetSource(borrowEnv), 'hybrid');
		assert.strictEqual(
			resolveDshClientAssetSource({ ...borrowEnv, DSH_IDE_HOST_ASAR: '0' }),
			'in-tree',
		);
		assert.strictEqual(
			resolveDshClientAssetSource({ DSH_IDE_BORROWED_ASAR: 'C:\\DSH\\resources\\app.asar' }),
			'hybrid',
		);
	});

	test('product allowlist is empty after promote', () => {
		assert.strictEqual(DSH_HOST_ASAR_PACKAGE_ALLOWLIST.size, 0);
	});

	test('in-tree membership blocks asar even with env allow extras', () => {
		assert.strictEqual(
			canLoadDshClientFromHostAsar({
				dirName: 'ui-plugin-market',
				inTreePackages: new Set(['ui-plugin-market']),
				env: { ...borrowEnv, DSH_IDE_HOST_ASAR_ALLOW: 'ui-plugin-market' },
			}),
			false,
		);
	});

	test('denylist blocks ui-layout even with env extras', () => {
		assert.ok(DSH_HOST_ASAR_PACKAGE_DENYLIST.has('ui-layout'));
		assert.strictEqual(
			canLoadDshClientFromHostAsar({
				dirName: 'ui-layout',
				inTreePackages: new Set(),
				env: { ...borrowEnv, DSH_IDE_HOST_ASAR_ALLOW: 'ui-layout' },
			}),
			false,
		);
	});

	test('graduated packages do not load from asar without env extras', () => {
		assert.strictEqual(
			canLoadDshClientFromHostAsar({
				dirName: 'ui-plugin-market',
				inTreePackages: new Set(['ui-chat']),
				env: borrowEnv,
			}),
			false,
		);
		assert.strictEqual(
			canLoadDshClientFromHostAsar({
				dirName: 'ui-directory-picker-browse',
				inTreePackages: new Set(['ui-chat']),
				env: borrowEnv,
			}),
			false,
		);
	});

	test('unknown package never loads without allow env extras', () => {
		assert.strictEqual(
			canLoadDshClientFromHostAsar({
				dirName: 'ui-totally-unknown',
				inTreePackages: new Set(),
				env: borrowEnv,
			}),
			false,
		);
		assert.strictEqual(
			canLoadDshClientFromHostAsar({
				dirName: 'ui-totally-unknown',
				inTreePackages: new Set(),
				env: { ...borrowEnv, DSH_IDE_HOST_ASAR_ALLOW: 'ui-totally-unknown' },
			}),
			true,
		);
	});

	test('kill switch disables env-allow extras', () => {
		assert.strictEqual(
			canLoadDshClientFromHostAsar({
				dirName: 'ui-experimental',
				inTreePackages: new Set(),
				env: { ...borrowEnv, DSH_IDE_HOST_ASAR_ALLOW: 'ui-experimental', DSH_IDE_HOST_ASAR: '0' },
			}),
			false,
		);
	});

	test('parseHostAsarAllowEnvExtras ignores denylisted names', () => {
		const extras = parseHostAsarAllowEnvExtras({
			DSH_IDE_HOST_ASAR_ALLOW: 'ui-foo, ui-layout;ui-bar',
		});
		assert.ok(extras.has('ui-foo'));
		assert.ok(extras.has('ui-bar'));
		assert.ok(!extras.has('ui-layout'));
	});

	test('modules root prefers CLIENT_MODULES then derives from ASAR', () => {
		assert.strictEqual(
			resolveDshHostAsarClientModulesRoot(borrowEnv),
			borrowEnv.DSH_IDE_BORROWED_CLIENT_MODULES,
		);
		assert.strictEqual(
			resolveDshHostAsarClientModulesRoot({
				DSH_IDE_BORROWED_ASAR: 'D:/DSH/resources/app.asar',
			})?.replace(/\\/g, '/'),
			'D:/DSH/resources/app.asar/dsh/node_modules/@deepseek-ai',
		);
	});

	test('resolves asar fs paths under dsh-client-<dir>/lib', () => {
		const ref = parseDshInTreePluginUrl('/plugins/@deepseek-ai/dsh-client-ui-plugin-market/client.js')!;
		assert.strictEqual(
			resolveDshHostAsarPluginFsPath(
				'C:/DSH/resources/app.asar/dsh/node_modules/@deepseek-ai',
				ref,
			).replace(/\\/g, '/'),
			'C:/DSH/resources/app.asar/dsh/node_modules/@deepseek-ai/dsh-client-ui-plugin-market/lib/client.js',
		);
	});

	test('candidate helper returns empty when policy refuses', () => {
		const paths = resolveDshHostAsarCandidateFsPaths(
			'/plugins/@deepseek-ai/dsh-client-ui-chat/client.js',
			new Set(['ui-chat']),
			parseDshInTreePluginUrl,
			dshInTreeClientEntryCandidates,
			borrowEnv,
		);
		assert.deepStrictEqual(paths, []);
	});

	test('candidate helper returns asar paths only with env allow extras', () => {
		const refused = resolveDshHostAsarCandidateFsPaths(
			'/plugins/@deepseek-ai/dsh-client-ui-plugin-market/client.js',
			new Set(['ui-chat']),
			parseDshInTreePluginUrl,
			dshInTreeClientEntryCandidates,
			borrowEnv,
		);
		assert.deepStrictEqual(refused, []);

		const paths = resolveDshHostAsarCandidateFsPaths(
			'/plugins/@deepseek-ai/dsh-client-ui-plugin-market/client.js',
			new Set(['ui-chat']),
			parseDshInTreePluginUrl,
			dshInTreeClientEntryCandidates,
			{ ...borrowEnv, DSH_IDE_HOST_ASAR_ALLOW: 'ui-plugin-market' },
		);
		assert.ok(paths.length >= 1);
		assert.ok(paths[0]!.replace(/\\/g, '/').includes('/dsh-client-ui-plugin-market/lib/client.js'));
	});
});
