/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

/**
 * Guard for stock patch HOOK-012: the Auxiliary Bar minimum width.
 *
 * Removing the patch (restoring upstream's 170) breaks no build and no other
 * test, so a deletion drill proved the patch was "load-bearing" only by
 * judgement, not by gate. Since compile-time guards cannot reach into an
 * instantiated part, this suite asserts the two properties a silent revert would
 * violate:
 *
 *   1. the floor has ONE source (`dshSidebarLayout.ts`), not a second literal;
 *   2. the part binds to that constant instead of hard-coding a number.
 */

import assert from 'assert';
import { readFileSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { DSH_CHAT_MIN_WIDTH } from '../../../services/dshShell/common/dshSidebarLayout.js';
import { ensureNoDisposablesAreLeakedInTestSuite } from '../../../../../base/test/common/utils.js';

suite('DSH stock patch HOOK-012 — auxiliary bar minimum width', () => {

	ensureNoDisposablesAreLeakedInTestSuite();

	test('the chat floor is the product floor (360)', () => {
		assert.strictEqual(DSH_CHAT_MIN_WIDTH, 360);
	});

	test('auxiliaryBarPart binds the floor to the shared constant, not a literal', async () => {
		// `__dirname` is the compiled test folder; the part source sits two levels up.
		const partFile = join(dirname(fileURLToPath(import.meta.url)), '../../auxiliaryBarPart.ts');
		const source = readFileSync(partFile, 'utf8');
		/**
		 * Match the BINDING, not the import syntax: the bundler/transpiler may
		 * elide or rewrite the specifier, so an import-shape regex would produce
		 * false failures. What must never happen is a numeric literal here.
		 */
		assert.ok(
			/import\s*\{[^}]*DSH_CHAT_MIN_WIDTH[^}]*\}/.test(source),
			'auxiliaryBarPart must import DSH_CHAT_MIN_WIDTH (the single source in dshSidebarLayout.ts)',
		);
		assert.ok(
			/minimumWidth:\s*number\s*=\s*DSH_CHAT_MIN_WIDTH/.test(source),
			'minimumWidth must be DSH_CHAT_MIN_WIDTH — a numeric literal here means the patch drifted or was reverted',
		);
		assert.ok(
			!/minimumWidth:\s*number\s*=\s*\d+/.test(source),
			'minimumWidth must not be a hard-coded number: the floor lives in dshSidebarLayout.ts only',
		);
	});
});
