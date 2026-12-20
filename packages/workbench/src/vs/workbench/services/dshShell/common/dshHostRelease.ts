/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

/**
 * Host release compatibility gate for the hybrid client split (WB-Q21).
 *
 * Modified DSH client packages ship in-tree from our pinned source baseline;
 * untouched packages are borrowed from the running Host. Mixing the two is only
 * sound when the Host frontend is the same upstream release our in-tree forks
 * were built against, so boot refuses to proceed when the Host's boot-manifest
 * `release` does not match the baseline recorded in `lib-manifest.json`.
 *
 * Two identity namespaces are compared separately (D1, 2026-12-18):
 * - source commit: the 40-hex upstream git commit (`baseline.dshCommit`). A
 *   Host `release.commit` is only compared against it when the Host value is
 *   itself a source commit (long enough / equal-prefix rule below);
 * - release build id: official release builds may publish a build identifier
 *   (e.g. `63fc956`) that is NOT resolvable in upstream git history. Such a
 *   value is accepted only when it is listed in
 *   `baseline.acceptedReleaseBuildIds` AND the Host `release.version` equals
 *   `baseline.dshVersion`. The list comes from staged evidence, never from a
 *   hardcoded whitelist in this file.
 *
 * The whitelist only prevents an official release build from being misjudged
 * as a version mismatch; it does not prove artifact integrity and adds no
 * signature verification.
 */

export interface IDshClientBaseline {
	readonly dshTag?: string | null;
	readonly dshCommit?: string | null;
	readonly dshVersion?: string | null;
	readonly acceptedReleaseBuildIds?: readonly string[] | null;
}

export type DshHostReleaseMismatchCode =
	| 'DSH_IDE_HOST_VERSION_UNVERIFIED'
	| 'DSH_IDE_HOST_VERSION_MISMATCH';

export type DshHostReleaseCheckResult =
	| { readonly ok: true }
	| { readonly ok: false; readonly code: DshHostReleaseMismatchCode; readonly message: string };

function normalizeCommit(value: unknown): string | undefined {
	if (typeof value !== 'string') {
		return undefined;
	}
	const commit = value.trim().toLowerCase();
	return commit.length > 0 ? commit : undefined;
}

function nonemptyString(value: unknown): string | undefined {
	if (typeof value !== 'string') {
		return undefined;
	}
	const trimmed = value.trim();
	return trimmed.length > 0 ? trimmed : undefined;
}

function commitsMatch(expected: string, actual: string): boolean {
	if (expected === actual) {
		return true;
	}
	// Host builds may record a short commit hash; require at least 7 hex chars
	// before accepting a prefix match.
	if (expected.length < 7 || actual.length < 7) {
		return false;
	}
	return expected.startsWith(actual) || actual.startsWith(expected);
}

const BUILD_ID_RE = /^[0-9a-f]{7,40}$/i;

/** Normalized accepted release build ids, or undefined when malformed/empty. */
function acceptedBuildIds(baseline: IDshClientBaseline | undefined): string[] | undefined {
	const raw = baseline?.acceptedReleaseBuildIds;
	if (raw === undefined || raw === null) {
		return [];
	}
	if (!Array.isArray(raw) || raw.length === 0) {
		return undefined;
	}
	const ids: string[] = [];
	for (const entry of raw) {
		const id = normalizeCommit(entry);
		if (id === undefined || !BUILD_ID_RE.test(id)) {
			return undefined;
		}
		ids.push(id);
	}
	if (new Set(ids).size !== ids.length) {
		return undefined;
	}
	return ids;
}

/**
 * Compare the Host's boot-manifest `release` with our baseline identity.
 * Fail closed: a missing baseline or missing release information is rejected
 * instead of silently mixing modules from different releases.
 */
export function checkDshHostRelease(release: unknown, baseline: IDshClientBaseline | undefined): DshHostReleaseCheckResult {
	const expectedCommit = normalizeCommit(baseline?.dshCommit);
	const expectedVersion = nonemptyString(baseline?.dshVersion);
	const expectedBuildIds = acceptedBuildIds(baseline);
	if (expectedCommit === undefined && expectedVersion === undefined) {
		return {
			ok: false,
			code: 'DSH_IDE_HOST_VERSION_UNVERIFIED',
			message: 'lib-manifest.json has no baseline identity',
		};
	}

	let actualVersion: string | undefined;
	let actualCommit: string | undefined;
	if (typeof release === 'object' && release !== null) {
		const row = release as { readonly version?: unknown; readonly commit?: unknown };
		actualVersion = nonemptyString(row.version);
		actualCommit = normalizeCommit(row.commit);
	}
	if (actualVersion === undefined && actualCommit === undefined) {
		return {
			ok: false,
			code: 'DSH_IDE_HOST_VERSION_UNVERIFIED',
			message: 'Host boot manifest published no release identity',
		};
	}

	if (expectedBuildIds === undefined) {
		return {
			ok: false,
			code: 'DSH_IDE_HOST_VERSION_UNVERIFIED',
			message: 'baseline.acceptedReleaseBuildIds is malformed, empty or contains duplicates (fail-closed)',
		};
	}

	if (actualCommit !== undefined) {
		// Namespace 2 first: an explicit accepted official release build id is
		// never compared as a source commit prefix. It requires exact version.
		if (expectedBuildIds.includes(actualCommit)) {
			if (expectedVersion !== undefined && actualVersion === expectedVersion) {
				return { ok: true };
			}
			return {
				ok: false,
				code: 'DSH_IDE_HOST_VERSION_MISMATCH',
				message: `Host client version ${actualVersion ?? '(none)'} != baseline version ${expectedVersion ?? '(none)'} for accepted release build id ${actualCommit}`,
			};
		}
		// Namespace 1: source commit prefix/equality when both values are source
		// commits. A build id is never allowed to prefix-match a source commit.
		if (expectedCommit !== undefined && commitsMatch(expectedCommit, actualCommit)) {
			return { ok: true };
		}
		if (expectedCommit === undefined) {
			return {
				ok: false,
				code: 'DSH_IDE_HOST_VERSION_UNVERIFIED',
				message: `Host release commit ${actualCommit} cannot be checked: baseline has no commit`,
			};
		}
		return {
			ok: false,
			code: 'DSH_IDE_HOST_VERSION_MISMATCH',
			message: `Host client commit ${actualCommit} is neither a source-commit match for baseline commit ${expectedCommit} nor an accepted release build id`,
		};
	}

	if (expectedVersion !== undefined && actualVersion === expectedVersion) {
		return { ok: true };
	}
	return {
		ok: false,
		code: 'DSH_IDE_HOST_VERSION_MISMATCH',
		message: `Host client version ${actualVersion ?? '(none)'} != baseline version ${expectedVersion ?? '(none)'}`,
	};
}
