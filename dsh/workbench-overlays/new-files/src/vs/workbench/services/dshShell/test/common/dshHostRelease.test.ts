/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import assert from 'assert';
import { checkDshHostRelease, type IDshClientBaseline } from '../../common/dshHostRelease.js';
import { ensureNoDisposablesAreLeakedInTestSuite } from '../../../../../base/test/common/utils.js';

const FULL_COMMIT = '741a7ae1a55f760398cf93ae3fd9dbd97cb07e90';
const RC4_COMMIT = '22a53e17f6b4c38096bfa655da76c46f2f9887b3';
const RC4_BUILD_ID = '63fc956';

suite('DSH host release compatibility gate', () => {
	ensureNoDisposablesAreLeakedInTestSuite();

	test('accepts matching full commits', () => {
		const result = checkDshHostRelease(
			{ version: '0.3.0-alpha.1', commit: FULL_COMMIT },
			{ dshCommit: FULL_COMMIT, dshVersion: '0.3.0-alpha.1' },
		);
		assert.deepStrictEqual(result, { ok: true });
	});

	test('accepts a short commit prefix (>= 7 hex chars) on either side', () => {
		assert.deepStrictEqual(
			checkDshHostRelease({ commit: FULL_COMMIT.slice(0, 12) }, { dshCommit: FULL_COMMIT }),
			{ ok: true },
		);
		assert.deepStrictEqual(
			checkDshHostRelease({ commit: FULL_COMMIT }, { dshCommit: FULL_COMMIT.slice(0, 12) }),
			{ ok: true },
		);
	});

	test('normalizes commit case before comparing', () => {
		assert.deepStrictEqual(
			checkDshHostRelease({ commit: FULL_COMMIT.toUpperCase() }, { dshCommit: FULL_COMMIT }),
			{ ok: true },
		);
	});

	test('rejects a too-short commit prefix (< 7 hex chars)', () => {
		const result = checkDshHostRelease({ commit: FULL_COMMIT.slice(0, 6) }, { dshCommit: FULL_COMMIT });
		assert.equal(result.ok, false);
		assert.equal(result.code, 'DSH_IDE_HOST_VERSION_MISMATCH');
	});

	test('falls back to the version when the Host publishes no commit', () => {
		const result = checkDshHostRelease(
			{ version: '0.3.0-alpha.1' },
			{ dshCommit: FULL_COMMIT, dshVersion: '0.3.0-alpha.1' },
		);
		assert.deepStrictEqual(result, { ok: true });
	});

	test('version fallback fails closed on a version mismatch', () => {
		const result = checkDshHostRelease(
			{ version: '0.3.0-rc.4' },
			{ dshCommit: FULL_COMMIT, dshVersion: '0.3.0-alpha.1' },
		);
		assert.equal(result.ok, false);
		assert.equal(result.code, 'DSH_IDE_HOST_VERSION_MISMATCH');
	});

	test('version fallback fails closed when the baseline has no version', () => {
		const result = checkDshHostRelease({ version: '0.3.0-alpha.1' }, { dshCommit: FULL_COMMIT });
		assert.equal(result.ok, false);
		assert.equal(result.code, 'DSH_IDE_HOST_VERSION_MISMATCH');
	});

	test('commit mismatch fails closed', () => {
		const result = checkDshHostRelease(
			{ commit: '9e7a0955611d0ce6ad198b8b750cbb90ee1d120b' },
			{ dshCommit: FULL_COMMIT },
		);
		assert.equal(result.ok, false);
		assert.equal(result.code, 'DSH_IDE_HOST_VERSION_MISMATCH');
	});

	test('missing baseline identity fails closed', () => {
		for (const baseline of [undefined, {}, { dshCommit: '', dshVersion: '' }, { dshCommit: null }] as (IDshClientBaseline | undefined)[]) {
			const result = checkDshHostRelease({ commit: FULL_COMMIT }, baseline);
			assert.equal(result.ok, false, `baseline ${JSON.stringify(baseline)} must be rejected`);
			assert.equal(result.code, 'DSH_IDE_HOST_VERSION_UNVERIFIED');
		}
	});

	test('missing release identity fails closed', () => {
		for (const release of [undefined, null, {}, { version: '  ' }, { commit: '' }]) {
			const result = checkDshHostRelease(release, { dshCommit: FULL_COMMIT, dshVersion: '0.3.0-alpha.1' });
			assert.equal(result.ok, false, `release ${JSON.stringify(release)} must be rejected`);
			assert.equal(result.code, 'DSH_IDE_HOST_VERSION_UNVERIFIED');
		}
	});

	test('a Host commit cannot be checked against a version-only baseline', () => {
		const result = checkDshHostRelease({ commit: FULL_COMMIT }, { dshVersion: '0.3.0-alpha.1' });
		assert.equal(result.ok, false);
		assert.equal(result.code, 'DSH_IDE_HOST_VERSION_UNVERIFIED');
	});

	// ── D1: acceptedReleaseBuildIds (release build id namespace) ────────────────

	const rc4Baseline: IDshClientBaseline = {
		dshTag: 'dsh-v0.3.0-rc.4',
		dshCommit: RC4_COMMIT,
		dshVersion: '0.3.0-rc.4',
		acceptedReleaseBuildIds: [RC4_BUILD_ID],
	};

	test('D1 accepts an accepted official release build id with matching version', () => {
		assert.deepStrictEqual(
			checkDshHostRelease({ version: '0.3.0-rc.4', commit: RC4_BUILD_ID }, rc4Baseline),
			{ ok: true },
		);
	});

	test('D1 rejects an accepted build id when the version differs', () => {
		const result = checkDshHostRelease({ version: '0.3.0-rc.3', commit: RC4_BUILD_ID }, rc4Baseline);
		assert.equal(result.ok, false);
		assert.equal(result.code, 'DSH_IDE_HOST_VERSION_MISMATCH');
	});

	test('D1 rejects an unknown release build id', () => {
		const result = checkDshHostRelease({ version: '0.3.0-rc.4', commit: 'deadbee' }, rc4Baseline);
		assert.equal(result.ok, false);
		assert.equal(result.code, 'DSH_IDE_HOST_VERSION_MISMATCH');
	});

	test('D1 does not prefix-match a release build id against the source commit', () => {
		// Build id that happens to be a prefix of the source commit must not be
		// accepted by the source-commit namespace unless it is a real source prefix.
		const baseline: IDshClientBaseline = { dshCommit: 'abcdef0123456789abcdef0123456789abcdef01', dshVersion: '1.0.0' };
		const hit = checkDshHostRelease({ version: '1.0.0', commit: 'abcdef0' }, baseline);
		// abcdef0 IS a source prefix, so this is namespace 1 (source commit) → accepted.
		assert.equal(hit.ok, true);
		// A non-prefix short id remains rejected.
		const miss = checkDshHostRelease({ version: '1.0.0', commit: '1234567' }, baseline);
		assert.equal(miss.ok, false);
	});

	test('D1 rejects malformed, empty and duplicate acceptedReleaseBuildIds (fail-closed)', () => {
		for (const ids of [[], ['63fc956', '63fc956'], ['xyz'], [123], '63fc956', ['63f'], ['a'.repeat(41)]] as unknown[]) {
			const result = checkDshHostRelease(
				{ version: '0.3.0-rc.4', commit: RC4_BUILD_ID },
				{ ...rc4Baseline, acceptedReleaseBuildIds: ids as readonly string[] },
			);
			assert.equal(result.ok, false, `ids ${JSON.stringify(ids)} must be rejected`);
			assert.equal(result.code, 'DSH_IDE_HOST_VERSION_UNVERIFIED');
		}
	});

	test('D1 source-commit matching still works when a whitelist exists', () => {
		assert.deepStrictEqual(
			checkDshHostRelease({ version: '0.3.0-rc.4', commit: RC4_COMMIT.slice(0, 12) }, rc4Baseline),
			{ ok: true },
		);
	});

	test('D1 version-only fallback still works when Host publishes no commit', () => {
		assert.deepStrictEqual(checkDshHostRelease({ version: '0.3.0-rc.4' }, rc4Baseline), { ok: true });
	});
});
