#!/usr/bin/env node
/**
 * The product is only real when the **installed** plugin matches the repo.
 *
 * Runtime bridge capabilities (`attachSelection`, `getAttachBlocker`,
 * `queueAttach`, `getQueuedAttach`, workspace projection) live in
 * `packages/host/catalog/client.js`, which the Host loads from the profile's
 * installed copy — not from this repo. A stale profile silently runs an older
 * bridge, so every bridge-level acceptance (atomic attach, blockers, the G12
 * next-round queue) is exercised against code that is not shipped here.
 *
 * This probe fails when an installed copy exists but is behind the repo, and
 * skips when nothing is installed (fresh machine / CI).
 * Set DSH_SKIP_INSTALLED_PLUGIN_CHECK=1 to opt out.
 */
import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const { repoRoot: repo } = await import(new URL('../../../scripts/_paths.mjs', import.meta.url).href)
const repoPlugin = join(repo, 'packages/host')
const repoPkg = JSON.parse(readFileSync(join(repo, 'packages/host/package.json'), 'utf8'))
const repoClient = readFileSync(join(repo, 'packages/host/catalog/client.js'), 'utf8')

const REQUIRED_BRIDGE = ['attachSelection', 'getAttachBlocker', 'queueAttach', 'getQueuedAttach', 'setWorkspace']

/**
 * Runtime files only. A same-version installed copy can still be stale (that is
 * exactly how D1 shipped an 18 KB bridge); version + marker checks cannot see
 * it, so compare the shipped runtime bytes.
 */
function runtimeFiles(root) {
	const out = ['dist/index.js', 'dist/config.js', 'catalog/client.js']
	const walk = (dir, prefix) => {
		if (!existsSync(dir)) return
		for (const entry of readdirSync(dir, { withFileTypes: true })) {
			const rel = `${prefix}/${entry.name}`
			if (entry.isDirectory()) walk(join(dir, entry.name), rel)
			else if (/\.(mjs|js)$/.test(entry.name)) out.push(rel)
		}
	}
	// Host rewrite (629d32b6): runtime ESM lives under dist/, no root index.js/config.mjs.
	for (const dir of ['dist/adapters', 'dist/kernel', 'dist/shared']) walk(join(root, ...dir.split('/')), dir)
	return out
}

if (process.env.DSH_SKIP_INSTALLED_PLUGIN_CHECK === '1') {
	console.log('SKIP installed-plugin freshness (DSH_SKIP_INSTALLED_PLUGIN_CHECK=1)')
	process.exit(0)
}

// The probe runner isolates every probe under a throwaway DSH_HOME; the
// installed-plugin check is the one probe that must read the real profile.
const profilesRoot = join(
	process.env.DSH_PROBE_REAL_HOME ?? process.env.DSH_HOME ?? join(homedir(), '.dsh'),
	'profiles',
)
const installed = []
if (existsSync(profilesRoot)) {
	for (const profile of readdirSync(profilesRoot, { withFileTypes: true })) {
		if (!profile.isDirectory()) continue
		const dir = join(profilesRoot, profile.name, 'node_modules', 'dsh-ide')
		if (existsSync(join(dir, 'package.json'))) installed.push({ profile: profile.name, dir })
	}
}

if (installed.length === 0) {
	console.log('SKIP installed-plugin freshness: no profile has dsh-ide installed')
	process.exit(0)
}

for (const { profile, dir } of installed) {
	const pkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'))
	const clientPath = join(dir, 'catalog', 'client.js')
	const client = existsSync(clientPath) ? readFileSync(clientPath, 'utf8') : ''
	const missing = REQUIRED_BRIDGE.filter(marker => !client.includes(marker))
	assert.equal(
		missing.length,
		0,
		`installed dsh-ide in profile "${profile}" (v${pkg.version}) is behind the repo (v${repoPkg.version}): ` +
		`bridge is missing ${missing.join(', ')}. Reinstall the plugin built from this repo ` +
		'(packages/host directory) so runtime matches source; or set DSH_SKIP_INSTALLED_PLUGIN_CHECK=1 to ignore.',
	)
	assert.equal(
		pkg.version,
		repoPkg.version,
		`installed dsh-ide v${pkg.version} in profile "${profile}" differs from repo v${repoPkg.version}`,
	)
	const drifted = runtimeFiles(repoPlugin).filter((rel) => {
		const expected = readFileSync(join(repoPlugin, rel))
		const actualPath = join(dir, rel)
		return !existsSync(actualPath) || !expected.equals(readFileSync(actualPath))
	})
	assert.deepEqual(
		drifted,
		[],
		`installed dsh-ide in profile "${profile}" differs from the repo runtime: ${drifted.join(', ')}. ` +
		'Rebuild and reinstall the plugin so a restarted Host cannot load older bytes.',
	)
	console.log(`OK installed-plugin freshness: profile "${profile}" v${pkg.version} matches repo bytes`)
}
