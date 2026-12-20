/**
 * Shared contract for the minimal staged DSH client runtime manifest.
 *
 * Contract: docs/architecture/04-Workbench契约基线.md §5.2 / Q2=A.
 *
 * The staged `app/dsh/client/lib-manifest.json` is a runtime routing manifest,
 * not the dev/build change-detection baseline. It has exactly three top-level
 * keys and a minimal WB-Q21 version pointer. Dev-only files are never staged.
 */
import { existsSync, readdirSync } from 'node:fs'
import { join, relative, sep } from 'node:path'

export const STAGED_MANIFEST_KEYS = ['schema', 'packages', 'baseline']
export const STAGED_BASELINE_KEYS = ['dshTag', 'dshCommit', 'dshVersion', 'acceptedReleaseBuildIds']

const COMMIT_RE = /^[0-9a-f]{40}$/i
const BUILD_ID_RE = /^[0-9a-f]{7,40}$/i
const MAX_ACCEPTED_RELEASE_BUILD_IDS = 64
const FORBIDDEN_BASENAMES = new Set([
	'client-baseline.json',
	'client-overlays.json',
	'dsh-client-change-report.json',
	'dsh-client-changes.json',
	'lib-stamp.json',
])

function isPlainObject(value) {
	return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function unknownKeys(value, allowed) {
	const allowedSet = new Set(allowed)
	return Object.keys(value).filter((key) => !allowedSet.has(key)).sort()
}

function nonemptyString(value) {
	return typeof value === 'string' && value.trim().length > 0
}

/** Validate the staged runtime manifest shape. Returns human-readable problems. */
export function validateStagedManifest(manifest) {
	const problems = []
	if (!isPlainObject(manifest)) {
		return ['manifest must be a JSON object']
	}

	if (manifest.schema !== 2) {
		problems.push(`schema must be 2, got ${JSON.stringify(manifest.schema)}`)
	}

	if (!Array.isArray(manifest.packages)) {
		problems.push('packages must be an array')
	} else {
		if (manifest.packages.length === 0) {
			problems.push('packages must be a non-empty array')
		}
		const bad = manifest.packages
			.map((name, index) => ({ name, index }))
			.filter(({ name }) => !nonemptyString(name) || name !== name.trim() || name.includes('/') || name.includes('\\'))
		if (bad.length > 0) {
			problems.push(`packages must contain local package directory names: ${bad.map(({ index, name }) => `[${index}]=${JSON.stringify(name)}`).join(', ')}`)
		}
		const names = manifest.packages.filter(nonemptyString)
		const sorted = [...names].sort()
		if (names.some((name, index) => name !== sorted[index])) {
			problems.push('packages must be sorted')
		}
		if (new Set(names).size !== names.length) {
			problems.push('packages must not contain duplicates')
		}
	}

	if (!isPlainObject(manifest.baseline)) {
		problems.push('baseline must be an object')
	} else {
		const extra = unknownKeys(manifest.baseline, STAGED_BASELINE_KEYS)
		if (extra.length > 0) {
			problems.push(`baseline contains forbidden key(s): ${extra.join(', ')}`)
		}
		if (!nonemptyString(manifest.baseline.dshCommit) || !COMMIT_RE.test(manifest.baseline.dshCommit)) {
			problems.push('baseline.dshCommit must be a 40-hex commit')
		}
		for (const key of ['dshTag', 'dshVersion']) {
			if (manifest.baseline[key] !== undefined && !nonemptyString(manifest.baseline[key])) {
				problems.push(`baseline.${key} must be a non-empty string when present`)
			}
		}
		const ids = manifest.baseline.acceptedReleaseBuildIds
		if (ids !== undefined) {
			if (!Array.isArray(ids) || ids.length === 0) {
				problems.push('baseline.acceptedReleaseBuildIds must be a non-empty array when present')
			} else if (ids.length > MAX_ACCEPTED_RELEASE_BUILD_IDS) {
				problems.push(`baseline.acceptedReleaseBuildIds exceeds ${MAX_ACCEPTED_RELEASE_BUILD_IDS} entries`)
			} else {
				for (const id of ids) {
					if (!nonemptyString(id) || !BUILD_ID_RE.test(id)) {
						problems.push(`baseline.acceptedReleaseBuildIds entry ${JSON.stringify(id)} must be a 7..40 hex release build id`)
						break
					}
				}
				if (new Set(ids).size !== ids.length) {
					problems.push('baseline.acceptedReleaseBuildIds must not contain duplicates')
				}
			}
		}
	}

	const extraTop = unknownKeys(manifest, STAGED_MANIFEST_KEYS)
	if (extraTop.length > 0) {
		problems.push(`manifest contains forbidden top-level key(s): ${extraTop.join(', ')}`)
	}
	return problems
}

function posixPath(value) {
	return value.split(sep).join('/')
}

function isForbiddenDevArtifact(relativePath) {
	const parts = posixPath(relativePath).split('/')
	const basename = parts.at(-1)
	if (FORBIDDEN_BASENAMES.has(basename)) return true
	if (/^dsh-client-change-report(?:\..*)?$/.test(basename)) return true
	if (/^dsh-client-changes(?:\..*)?$/.test(basename)) return true
	return basename === 'SOURCE.md' && parts.some((part, index) => part === 'dsh' && parts[index + 1] === 'client')
}

/**
 * Check a staged `dsh/client` directory for forbidden dev artifacts.
 * Returns human-readable problem strings.
 */
export function scanClientDirDevArtifacts(clientDir) {
	const problems = []
	if (!existsSync(clientDir)) return problems
	const visit = (dir) => {
		for (const entry of readdirSync(dir, { withFileTypes: true })) {
			const abs = join(dir, entry.name)
			const rel = posixPath(relative(clientDir, abs))
			if (entry.isDirectory()) {
				if (entry.name === '.build' || entry.name === 'node_modules') {
					problems.push(`staged client contains forbidden dev directory: dsh/client/${rel}`)
					continue
				}
				visit(abs)
			} else if (entry.isFile() && isForbiddenDevArtifact(rel)) {
				problems.push(`staged client contains forbidden dev file: dsh/client/${rel}`)
			}
		}
	}
	visit(clientDir)
	return problems
}
