#!/usr/bin/env node
/**
 * Offline gate: every package named in dsh/client/lib-manifest.json must ship a
 * runnable lib entry (client.js | client.browser.js | index.js). Prevents the
 * “manifest lists package / asar blocked / lib missing” footgun.
 */
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const { repoRoot } = await import(new URL('../../../scripts/_paths.mjs', import.meta.url).href)
const clientRoot = join(repoRoot, 'dsh', 'client')
const manifestPath = join(clientRoot, 'lib-manifest.json')
assert.ok(existsSync(manifestPath), 'lib-manifest.json missing')

const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
assert.ok(Array.isArray(manifest.packages), 'manifest.packages required')
assert.ok(Array.isArray(manifest.missing), 'manifest.missing required')
assert.equal(manifest.missing.length, 0, `manifest.missing must be empty, got: ${manifest.missing.join(', ')}`)

function hasEntry(libDir) {
	return existsSync(join(libDir, 'client.js'))
		|| existsSync(join(libDir, 'client.browser.js'))
		|| existsSync(join(libDir, 'index.js'))
}

const broken = []
for (const name of manifest.packages) {
	const libDir = join(clientRoot, name, 'lib')
	if (!hasEntry(libDir)) {
		broken.push(name)
	}
}
assert.equal(broken.length, 0, `lib entry missing for: ${broken.join(', ')}`)
assert.ok(manifest.packages.includes('compose-shell'), 'compose-shell must be in lib-manifest')
assert.ok(hasEntry(join(clientRoot, 'compose-shell', 'lib')), 'compose-shell lib/client.js required')

console.log(`OK client lib-manifest: ${manifest.packages.length} packages with entries`)
