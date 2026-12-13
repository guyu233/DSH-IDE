/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import assert from 'assert';
import { ensureNoDisposablesAreLeakedInTestSuite } from '../../../../../base/test/common/utils.js';
import { createDshInspectorIngestStub } from '../../electron-browser/dshNativeShellTransport.js';
import { isDshInspectorIngestWebSocket } from '../../electron-browser/dshTransportRewrite.js';

suite('DSH inspector ingest guard', () => {
	ensureNoDisposablesAreLeakedInTestSuite();

	test('detects Host inspector Client ingest URLs only', () => {
		assert.strictEqual(isDshInspectorIngestWebSocket('ws://127.0.0.1:9230/ingest'), true);
		assert.strictEqual(isDshInspectorIngestWebSocket('ws://localhost:9230/ingest'), true);
		assert.strictEqual(isDshInspectorIngestWebSocket('ws://127.0.0.1:9230/ingest?x=1'), true);
		assert.strictEqual(isDshInspectorIngestWebSocket('ws://127.0.0.1:9230/devtools/page/abc'), false);
		assert.strictEqual(isDshInspectorIngestWebSocket('ws://127.0.0.1:59450/api/remote.mux'), false);
		assert.strictEqual(isDshInspectorIngestWebSocket('wss://example.com/ingest'), false);
	});

	test('stub opens without error and drops sends', async () => {
		const socket = createDshInspectorIngestStub('ws://127.0.0.1:9230/ingest', 'token');
		assert.strictEqual(socket.readyState, 0);
		await new Promise<void>((resolve, reject) => {
			const timer = setTimeout(() => reject(new Error('open timeout')), 1000);
			socket.addEventListener('open', () => {
				clearTimeout(timer);
				resolve();
			});
			socket.addEventListener('error', () => {
				clearTimeout(timer);
				reject(new Error('unexpected error'));
			});
		});
		assert.strictEqual(socket.readyState, 1);
		assert.doesNotThrow(() => socket.send('{"v":0}'));
		socket.close();
		assert.strictEqual(socket.readyState, 3);
	});
});
