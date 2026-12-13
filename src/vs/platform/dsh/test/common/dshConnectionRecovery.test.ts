/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import assert from 'assert';
import {
	DSH_CONNECTION_LABELS_ZH,
	DSH_CONNECTION_RECOVERY_DEFAULTS,
	DSH_REMOTE_STREAM_MUX_PATH,
	dshConnectionBackoffCap,
	dshConnectionBackoffDelay,
	isDshRemoteMuxUrl,
	resolveDshConnectionConfig,
} from '../../common/dshConnectionRecovery.js';
import { ensureNoDisposablesAreLeakedInTestSuite } from '../../../../base/test/common/utils.js';

suite('DSH connection recovery policy', () => {
	ensureNoDisposablesAreLeakedInTestSuite();

	test('keeps the Host defaults when nothing is configured', () => {
		assert.deepStrictEqual(resolveDshConnectionConfig(), DSH_CONNECTION_RECOVERY_DEFAULTS);
		assert.deepStrictEqual(resolveDshConnectionConfig(undefined), DSH_CONNECTION_RECOVERY_DEFAULTS);
	});

	test('replaces invalid values with defaults instead of failing at runtime', () => {
		const resolved = resolveDshConnectionConfig({
			backoffBaseMs: 0,
			backoffFactor: 0.5,
			backoffMaxMs: Number.NaN,
			generationReadyWarnMs: -1,
			generationReadyTimeoutMs: 0,
			followBrowserNetwork: 'yes' as unknown as boolean,
		});
		assert.deepStrictEqual(resolved, DSH_CONNECTION_RECOVERY_DEFAULTS);
	});

	test('defaults followBrowserNetwork to false for the IDE Origin carrier', () => {
		assert.strictEqual(DSH_CONNECTION_RECOVERY_DEFAULTS.followBrowserNetwork, false);
		assert.strictEqual(resolveDshConnectionConfig().followBrowserNetwork, false);
	});

	test('accepts an explicit followBrowserNetwork override', () => {
		assert.strictEqual(resolveDshConnectionConfig({ followBrowserNetwork: true }).followBrowserNetwork, true);
		assert.strictEqual(resolveDshConnectionConfig({ followBrowserNetwork: false }).followBrowserNetwork, false);
	});

	test('accepts an explicit factor of 1 for a fixed cap', () => {
		const resolved = resolveDshConnectionConfig({ backoffFactor: 1, backoffBaseMs: 250 });
		assert.strictEqual(resolved.backoffFactor, 1);
		assert.strictEqual(dshConnectionBackoffCap(5, resolved), 250);
	});

	test('doubles the cap per attempt and stops at the maximum', () => {
		assert.strictEqual(dshConnectionBackoffCap(1), 500);
		assert.strictEqual(dshConnectionBackoffCap(2), 1_000);
		assert.strictEqual(dshConnectionBackoffCap(3), 2_000);
		assert.strictEqual(dshConnectionBackoffCap(20), 10_000);
	});

	test('treats attempt 0 as the first attempt', () => {
		assert.strictEqual(dshConnectionBackoffCap(0), 500);
	});

	test('jitters the delay inside 50–100% of the cap', () => {
		assert.strictEqual(dshConnectionBackoffDelay(3, DSH_CONNECTION_RECOVERY_DEFAULTS, () => 0), 1_000);
		assert.strictEqual(dshConnectionBackoffDelay(3, DSH_CONNECTION_RECOVERY_DEFAULTS, () => 1), 2_000);
		assert.strictEqual(dshConnectionBackoffDelay(3, DSH_CONNECTION_RECOVERY_DEFAULTS, () => 0.5), 1_500);
	});

	test('recognizes the official Host mux path only', () => {
		assert.strictEqual(isDshRemoteMuxUrl(DSH_REMOTE_STREAM_MUX_PATH), true);
		assert.strictEqual(isDshRemoteMuxUrl(`ws://127.0.0.1:1234${DSH_REMOTE_STREAM_MUX_PATH}`), true);
		assert.strictEqual(isDshRemoteMuxUrl('/dsh-ide/ws'), false);
		assert.strictEqual(isDshRemoteMuxUrl('/dsh-market/status'), false);
		assert.strictEqual(isDshRemoteMuxUrl('ws://127.0.0.1:1234/sidebar/ws/sidechat'), false);
	});

	test('keeps the Host Chinese connection labels verbatim', () => {
		assert.deepStrictEqual(Object.keys(DSH_CONNECTION_LABELS_ZH).sort(), [
			'connected', 'connecting', 'error', 'reconnect', 'restart',
		]);
		assert.strictEqual(DSH_CONNECTION_LABELS_ZH.error, '连接异常，刷新重试');
	});
});
