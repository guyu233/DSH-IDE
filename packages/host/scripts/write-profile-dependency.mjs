#!/usr/bin/env node
/**
 * Register the Host plugin in a DSH profile's `dependencies` (refactor plan R-12).
 *
 * Why this exists: `dsh-ide` is installed into a profile's `node_modules` but is
 * NOT listed in that profile's `package.json` dependencies, so any `pnpm install`
 * wipes it while the ready-stamp stays valid (architecture §6.9#3 "pnpm blind
 * spot"). Listing it makes the install location the package manager's business.
 *
 * Owner ruling (BLOCK-01/R-12 裁决, 2026-12-13): approve the SCRIPT, not a write.
 * Three gates, all mandatory:
 *
 *   1. DRY RUN BY DEFAULT. Prints the target path and the JSON fragment it would
 *      write. Nothing touches disk without `--apply`.
 *   2. BACKUP + READ-BACK VERIFY. Before writing, the current package.json is
 *      copied to `package.json.bak-<timestamp>`. After writing, the file is read
 *      back and verified: `dependencies['dsh-ide']` is present with the intended
 *      version AND every other key is byte-for-byte what it was. Any mismatch
 *      restores the backup and exits non-zero.
 *   3. IDEMPOTENT. Same version already present → no write, exit 0. A DIFFERENT
 *      version present → refuse and exit non-zero; never silently overwrite.
 *
 * The real profile is the user's environment. This script is exercised against a
 * temporary fixture; the user runs the real `--apply` themselves.
 *
 * Usage:
 *   node packages/host/scripts/write-profile-dependency.mjs [--profile <dir>]
 *   node packages/host/scripts/write-profile-dependency.mjs --apply [--profile <dir>]
 *
 * `--profile` defaults to %USERPROFILE%/.dsh/profiles/desktop
 */
import { copyFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

const PLUGIN_NAME = 'dsh-ide'

function arg(name, fallback = null) {
	const i = process.argv.indexOf(name)
	return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback
}

const apply = process.argv.includes('--apply')
const profileDir = arg('--profile', join(homedir(), '.dsh', 'profiles', 'desktop'))
const pkgPath = join(profileDir, 'package.json')

function fail(message) {
	console.error(`write-profile-dependency: ${message}`)
	process.exit(1)
}

if (!existsSync(pkgPath)) fail(`profile package.json not found: ${pkgPath}`)

// The version to pin is the Host plugin's own, read from its package.json so the
// two can never drift.
const hostPkgPath = join(import.meta.dirname, '..', 'package.json')
if (!existsSync(hostPkgPath)) fail(`host package.json not found: ${hostPkgPath}`)
const hostPkg = JSON.parse(readFileSync(hostPkgPath, 'utf8'))
const version = hostPkg.version
if (typeof version !== 'string' || version.length === 0) fail('host package.json has no version')

const beforeRaw = readFileSync(pkgPath, 'utf8')
// A UTF-8 BOM is legal in the wild (editors add it) but `JSON.parse` rejects it.
// Strip it for parsing and re-emit it on write so the file's existing encoding
// convention is preserved rather than silently converted.
const hadBom = beforeRaw.charCodeAt(0) === 0xfeff
const before = hadBom ? beforeRaw.slice(1) : beforeRaw
let parsed
try {
	parsed = JSON.parse(before)
} catch (error) {
	fail(`profile package.json is not valid JSON: ${error.message}`)
}

const current = parsed.dependencies?.[PLUGIN_NAME]

// Gate 3: idempotent / refuse silent overwrite.
if (typeof current === 'string') {
	if (current === version) {
		console.log(`already registered: ${PLUGIN_NAME}@${current} — nothing to do`)
		process.exit(0)
	}
	fail(
		`${PLUGIN_NAME} is already at version "${current}", refusing to overwrite with "${version}". ` +
			'Resolve the version by hand, then re-run.',
	)
}

// Build the intended document without mutating the parsed original yet.
const intended = {
	...parsed,
	dependencies: { ...(parsed.dependencies ?? {}), [PLUGIN_NAME]: version },
}
const fragment = JSON.stringify({ [PLUGIN_NAME]: version }, null, '\t')

console.log(`target : ${pkgPath}`)
console.log(`plugin : ${PLUGIN_NAME}@${version}`)
console.log(`fragment to merge into "dependencies":`)
console.log(
	fragment
		.split('\n')
		.map((line) => `  ${line}`)
		.join('\n'),
)

if (!apply) {
	console.log('\nDRY RUN — nothing written. Re-run with --apply to write.')
	process.exit(0)
}

// Gate 2: backup, write, verify, roll back on any mismatch.
const stamp = new Date().toISOString().replace(/[:.]/g, '-')
const backupPath = `${pkgPath}.bak-${stamp}`
copyFileSync(pkgPath, backupPath)
console.log(`backup : ${backupPath}`)

writeFileSync(pkgPath, `${hadBom ? '\uFEFF' : ''}${JSON.stringify(intended, null, '\t')}\n`, 'utf8')

const after = JSON.parse(readFileSync(pkgPath, 'utf8'))
const problems = []
if (after.dependencies?.[PLUGIN_NAME] !== version) {
	problems.push(`dependencies["${PLUGIN_NAME}"] is ${JSON.stringify(after.dependencies?.[PLUGIN_NAME])}, expected "${version}"`)
}
// Every other top-level key must survive unchanged.
for (const key of new Set([...Object.keys(parsed), ...Object.keys(after)])) {
	if (key === 'dependencies') continue
	if (JSON.stringify(parsed[key]) !== JSON.stringify(after[key])) problems.push(`top-level key "${key}" changed`)
}
// Every other dependency must survive unchanged.
for (const key of new Set([...Object.keys(parsed.dependencies ?? {}), ...Object.keys(after.dependencies ?? {})])) {
	if (key === PLUGIN_NAME) continue
	if (parsed.dependencies?.[key] !== after.dependencies?.[key]) problems.push(`dependency "${key}" changed`)
}

if (problems.length > 0) {
	copyFileSync(backupPath, pkgPath)
	console.error('\nverification failed — restored from backup:')
	for (const problem of problems) console.error(`  - ${problem}`)
	process.exit(1)
}

console.log(`\nOK wrote ${PLUGIN_NAME}@${version}; all other keys verified unchanged.`)
