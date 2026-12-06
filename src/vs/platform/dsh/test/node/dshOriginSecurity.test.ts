/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import assert from 'assert';
import { ensureNoDisposablesAreLeakedInTestSuite } from '../../../../base/test/common/utils.js';

/**
 * Origin accept / CORS rules used by DshOrigin (mirrored for unit test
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

function corsAllowOrigin(origin: string | undefined, loopbackPort: number): string | undefined {
	if (origin === undefined || origin === 'null') {
		return undefined;
	}
	if (origin.startsWith('vscode-file://') || origin.startsWith('vscode-webview://')) {
		return origin;
	}
	if (origin === `http://127.0.0.1:${loopbackPort}` || origin === `http://localhost:${loopbackPort}`) {
		return origin;
	}
	return undefined;
}

function corsResponseHeaders(
	origin: string | undefined,
	loopbackPort: number,
	requestHeaders: string | undefined,
): Record<string, string> {
	const allowOrigin = corsAllowOrigin(origin, loopbackPort) ?? `http://127.0.0.1:${loopbackPort}`;
	const allowHeaders = typeof requestHeaders === 'string' && requestHeaders.trim().length > 0
		? requestHeaders
		: 'content-type, authorization, x-requested-with';
	return {
		'access-control-allow-origin': allowOrigin,
		'access-control-allow-credentials': 'true',
		'access-control-allow-headers': allowHeaders,
		'access-control-allow-methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS',
		'vary': 'Origin, Access-Control-Request-Headers',
	};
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

	test('CORS pairs vscode-file ACAO with credentials and echoes plugin headers', () => {
		const headers = corsResponseHeaders(
			'vscode-file://vscode-app',
			61320,
			'content-type,authorization,x-michengai-archive-settings',
		);
		assert.strictEqual(headers['access-control-allow-origin'], 'vscode-file://vscode-app');
		assert.strictEqual(headers['access-control-allow-credentials'], 'true');
		assert.ok(headers['access-control-allow-headers']!.includes('x-michengai-archive-settings'));
	});
});
