/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import assert from 'assert';
import { ensureNoDisposablesAreLeakedInTestSuite } from '../../../../base/test/common/utils.js';

/**
 * Origin accept rules used by DshOrigin.acceptsOrigin (mirrored for unit test
 * without standing up an HTTP server).
 */
function acceptsOrigin(origin: string | undefined, loopbackPort: number): boolean {
	if (origin === undefined || origin === 'null') {
		return true;
	}
	if (origin.startsWith('vscode-file://') || origin.startsWith('vscode-webview://')) {
		return true;
	}
	if (origin === `http://127.0.0.1:${loopbackPort}` || origin === `http://localhost:${loopbackPort}`) {
		return true;
	}
	return false;
}

suite('dshOrigin origin policy', () => {
	ensureNoDisposablesAreLeakedInTestSuite();

	test('allows workbench and loopback origins', () => {
		assert.strictEqual(acceptsOrigin(undefined, 9), true);
		assert.strictEqual(acceptsOrigin('vscode-file://vscode-app', 9), true);
		assert.strictEqual(acceptsOrigin('http://127.0.0.1:9', 9), true);
		assert.strictEqual(acceptsOrigin('http://localhost:9', 9), true);
	});

	test('rejects foreign browser origins', () => {
		assert.strictEqual(acceptsOrigin('https://evil.example', 9), false);
		assert.strictEqual(acceptsOrigin('http://127.0.0.1:10', 9), false);
	});
});
