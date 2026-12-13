/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import assert from 'assert';
import { join } from '../../../base/common/path.js';
import { DSH_BORROW_ENV, type IDshBorrowManifest } from '../../common/dshBorrow.js';
import { applyDshBorrowedToolPaths, prependDirToPathEnv } from '../../node/dshBorrowPaths.js';
import { ensureNoDisposablesAreLeakedInTestSuite } from '../../../../base/test/common/utils.js';

suite('DSH borrow tool paths', () => {
	ensureNoDisposablesAreLeakedInTestSuite();
	test('prependDirToPathEnv puts dir first and dedupes', () => {
		const env: NodeJS.ProcessEnv = { Path: 'C:\\Windows;C:\\Tools' };
		prependDirToPathEnv(env, 'C:\\DSH\\node');
		assert.ok(env.Path?.startsWith('C:\\DSH\\node;'));
		prependDirToPathEnv(env, 'C:\\DSH\\node');
		assert.strictEqual(env.Path?.split(';').filter(p => p.toLowerCase() === 'c:\\dsh\\node').length, 1);
	});

	test('applyDshBorrowedToolPaths uses manifest when env empty', () => {
		const nodePath = process.execPath; // guaranteed to exist
		const shimBin = join(nodePath, '..');
		const manifest = {
			version: 1,
			updatedAt: new Date().toISOString(),
			dshRoot: 'C:\\DSH',
			electronVersion: '1',
			runtimeDir: 'C:\\rt',
			appDir: 'C:\\app',
			stateRoot: 'C:\\state',
			resources: {
				shimBin: {
					kind: 'path',
					action: 'resolved',
					path: shimBin,
					envKey: DSH_BORROW_ENV.shimBin,
					group: 'cli',
				},
				node: {
					kind: 'path',
					action: 'resolved',
					path: nodePath,
					envKey: DSH_BORROW_ENV.node,
					group: 'primary-runtime',
				},
				git: {
					kind: 'path',
					action: 'resolved',
					path: nodePath, // any existing file is enough for existsSync
					envKey: DSH_BORROW_ENV.git,
					group: 'system',
				},
			},
		} satisfies IDshBorrowManifest;

		const env: NodeJS.ProcessEnv = { Path: 'C:\\Windows' };
		const applied = applyDshBorrowedToolPaths(env, manifest);
		assert.ok(applied.some(a => a.id === 'shimBin'));
		assert.ok(applied.some(a => a.id === 'node'));
		assert.ok(applied.some(a => a.id === 'git'));
		assert.strictEqual(env[DSH_BORROW_ENV.node], nodePath);
		assert.strictEqual(env[DSH_BORROW_ENV.git], nodePath);
		assert.ok(env.Path?.toLowerCase().startsWith(shimBin.toLowerCase()));
	});
});
