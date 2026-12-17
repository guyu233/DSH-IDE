/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import assert from 'assert';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { suite, test } from 'node:test';
import { mapWithConcurrency, preserveSideEffectCssImports, transpileFile } from '../transpile.ts';

suite('transpile', () => {
	test('bounds concurrent work and preserves result order', async () => {
		let active = 0;
		let maximumActive = 0;

		const results = await mapWithConcurrency([0, 1, 2, 3, 4], 2, async item => {
			active++;
			maximumActive = Math.max(maximumActive, active);
			await new Promise(resolve => setImmediate(resolve));
			active--;
			return item * 2;
		});

		assert.deepStrictEqual({ maximumActive, results }, {
			maximumActive: 2,
			results: [0, 2, 4, 6, 8],
		});
	});

	test('propagates errors and stops scheduling work', async () => {
		const started: number[] = [];

		await assert.rejects(mapWithConcurrency([0, 1, 2, 3], 2, async item => {
			started.push(item);
			if (item === 0) {
				throw new Error('expected failure');
			}
			await new Promise(resolve => setImmediate(resolve));
		}), /expected failure/);

		assert.deepStrictEqual(started, [0, 1]);
	});

	test('preserveSideEffectCssImports reinjects blanked CSS import lines', () => {
		const source = `import './splitview.css';\nexport const x = 1;\n`;
		const blanked = `\nexport const x = 1;\n`;
		const restored = preserveSideEffectCssImports(source, blanked);
		assert.match(restored, /import\s+['"]\.\/splitview\.css['"]/);
		assert.ok(restored.includes('export const x = 1'));
	});

	test('transpileFile keeps CSS side-effect imports for layout modules', async () => {
		const repoRoot = path.resolve(import.meta.dirname, '../../..');
		const samples = [
			'packages/workbench/src/vs/base/browser/ui/sash/sash.ts',
			'packages/workbench/src/vs/base/browser/ui/splitview/splitview.ts',
			'packages/workbench/src/vs/base/browser/ui/splitview/paneview.ts',
			'packages/workbench/src/vs/workbench/browser/parts/compositePart.ts',
		];
		const tmp = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'transpile-css-'));
		try {
			for (const relative of samples) {
				const srcPath = path.join(repoRoot, relative);
				const destPath = path.join(tmp, path.basename(relative, '.ts') + '.js');
				await transpileFile(srcPath, destPath);
				const out = await fs.promises.readFile(destPath, 'utf8');
				assert.match(out, /import\s+['"][^'"]+\.css['"]/, `${relative} must retain CSS import`);
			}
		} finally {
			await fs.promises.rm(tmp, { recursive: true, force: true });
		}
	});
});
