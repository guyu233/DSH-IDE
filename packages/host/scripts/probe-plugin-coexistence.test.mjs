#!/usr/bin/env node
/**
 * Coexistence: dsh-ide must install beside other DSH plugins without mutating,
 * disabling, or replacing them. Other plugins remain usable after dsh-ide loads.
 *
 * Hard rules:
 * - cordis.patch.yml may only insert this plugin (never remove/disable siblings).
 * - Runtime must not rewrite other packages under the profile node_modules tree.
 * - Host peer wiring stays under THIS plugin's node_modules only.
 * - Client menus / slots / locales stay namespaced under dsh-ide.*.
 */
import assert from 'node:assert/strict'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')

function walk(dir) {
	const out = []
	for (const name of readdirSync(dir)) {
		const abs = join(dir, name)
		if (statSync(abs).isDirectory()) {
			if (name === 'node_modules' || name === 'dist') continue
			out.push(...walk(abs))
		} else if (/\.(ts|js|mjs)$/.test(name)) {
			out.push(abs)
		}
	}
	return out
}

// --- Bundle patch: additive only ------------------------------------------------
const patchText = readFileSync(join(root, 'cordis.patch.yml'), 'utf8')
assert.match(patchText, /^- insert:\s*$/m, 'cordis.patch.yml must use insert')
assert.match(patchText, /name:\s*'dsh-ide'/, 'bundle patch inserts dsh-ide')
assert.doesNotMatch(patchText, /^\s*-\s*(remove|disable|replace|uninstall)\b/m, 'patch must not remove/disable siblings')
assert.equal(
	[...patchText.matchAll(/^- \w+:/gm)].map((m) => m[0]).join('|'),
	'- insert:',
	'cordis.patch.yml may only contain insert ops',
)

// --- No third-party disk mutation -----------------------------------------------
const runtimeDirs = ['src/adapters', 'src/kernel', 'catalog', 'src/shared']
const runtimeFiles = [join(root, 'src/index.ts')]
for (const dir of runtimeDirs) runtimeFiles.push(...walk(join(root, dir)))

const forbiddenMutation = [
	{ re: /dsh-better-sidebar/, msg: 'must not name/mutate dsh-better-sidebar' },
	{ re: /profiles[/\\].*[/\\]node_modules[/\\](?!dsh-ide\b)/, msg: 'must not write other profile packages' },
	{ re: /patchBetterSidebar|rewriteBetterSidebar/, msg: 'must not ship sibling-plugin rewrite helpers' },
	{ re: /writeFileSync\([^)]*better-sidebar/, msg: 'must not writeFile another plugin' },
]

for (const abs of runtimeFiles) {
	const text = readFileSync(abs, 'utf8')
	const rel = relative(root, abs).replaceAll('\\', '/')
	for (const { re, msg } of forbiddenMutation) {
		assert.doesNotMatch(text, re, `${rel}: ${msg}`)
	}
}

const index = readFileSync(join(root, 'src/index.ts'), 'utf8')
assert.doesNotMatch(index, /patchBetterSidebar|better-sidebar/)
assert.match(index, /ensureHostPeers/, 'peers wire into this plugin only')

const hostPeers = readFileSync(join(root, 'src/adapters/runtime/host-peers.ts'), 'utf8')
assert.match(hostPeers, /pluginRoot/, 'peer connect must be rooted at this plugin')
assert.doesNotMatch(hostPeers, /profiles[/\\]desktop[/\\]node_modules[/\\]@deepseek-ai/, 'must not plant Host cores in profile root')

// --- Client surface stays namespaced --------------------------------------------
const client = readFileSync(join(root, 'catalog/client.js'), 'utf8')
assert.match(client, /const NS = "dsh-ide"/)
assert.match(client, /key:\s*"dsh-ide\.editor"/)
const menuIds = [...client.matchAll(/contextMenus\.register\(\{\s*[\s\S]*?id:\s*["']([^"']+)["']/g)].map((m) => m[1])
assert.ok(menuIds.length > 0, 'catalog must register at least one context menu')
for (const id of menuIds) {
	assert.match(id, /^dsh-ide\./, `context menu id must be namespaced: ${id}`)
}


console.log('OK plugin coexistence: insert-only patch; no sibling mutation; namespaced client surface')
