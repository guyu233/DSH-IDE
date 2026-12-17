#!/usr/bin/env node
/**
 * Protocol single-source guard (refactor plan R-09 / S1).
 *
 * R-09 requires `dshProtocol.ts` to be the ONE truth and the plugin-side
 * `src/adapters/dsh-channel/paths.ts` to be derived from it. Today both are hand-written:
 * `dshProtocol.ts:39` says so in a comment ("mirrored from
 * `packages/host/src/adapters/dsh-channel/paths.ts`"), which is a C-class contract defect: the two
 * tables can drift with no build step catching it.
 *
 * Until the generator exists, this probe is the mechanical check: it parses both
 * files and asserts every path entry is identical, so a drift fails here instead
 * of at runtime. It is deliberately a STATIC check (no runs of the product), and
 * it prints the exact mismatching keys.
 *
 * Usage: node packages/host/scripts/probe-protocol-single-source.test.mjs
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const pluginRoot = join(here, '..')
const { repoRoot } = await import(new URL('../../../scripts/_paths.mjs', import.meta.url).href)

const PLUGIN_PATHS = join(pluginRoot, 'src', 'adapters', 'dsh-channel', 'paths.ts')
const HOST_PROTOCOL = join(repoRoot, 'packages', 'workbench', 'src', 'vs', 'platform', 'dsh', 'common', 'dshProtocol.ts')

const pluginSource = readFileSync(PLUGIN_PATHS, 'utf8')
const hostSource = readFileSync(HOST_PROTOCOL, 'utf8')

/** Extract `key: `${ROOT}/seg`` entries from one source file. */
function collectPaths(source, rootName) {
	const entries = new Map()
	const pattern = new RegExp('(\\w+):\\s*`\\$\\{' + rootName + '\\}([^`]*)`', 'g')
	for (const match of source.matchAll(pattern)) {
		entries.set(match[1], match[2])
	}
	return entries
}

const pluginRootMatch = pluginSource.match(/export const SESSION_ROOT = '([^']+)'/)
const hostRootMatch = hostSource.match(/export const DSH_SESSION_ROOT = '([^']+)'/)
assert.ok(pluginRootMatch, 'src/adapters/dsh-channel/paths.ts must declare SESSION_ROOT')
assert.ok(hostRootMatch, 'dshProtocol.ts must declare DSH_SESSION_ROOT')

assert.equal(
	pluginRootMatch[1],
	hostRootMatch[1],
	`session root drifted: src/adapters/dsh-channel/paths.ts has '${pluginRootMatch[1]}', dshProtocol.ts has '${hostRootMatch[1]}'`,
)

const pluginPaths = collectPaths(pluginSource, 'SESSION_ROOT')
const hostPaths = collectPaths(hostSource, 'DSH_SESSION_ROOT')

assert.ok(pluginPaths.size > 0, 'src/adapters/dsh-channel/paths.ts must declare SESSION_PATHS entries')
assert.ok(hostPaths.size > 0, 'dshProtocol.ts must declare its mirrored path table')

const onlyPlugin = [...pluginPaths.keys()].filter((key) => !hostPaths.has(key))
const onlyHost = [...hostPaths.keys()].filter((key) => !pluginPaths.has(key))
const mismatched = [...pluginPaths.keys()]
	.filter((key) => hostPaths.has(key))
	.map((key) => ({ key, plugin: pluginPaths.get(key), host: hostPaths.get(key) }))
	.filter((row) => row.plugin !== row.host)

assert.deepEqual(
	{ onlyPlugin, onlyHost, mismatched },
	{ onlyPlugin: [], onlyHost: [], mismatched: [] },
	`protocol tables drifted — onlyPlugin=${onlyPlugin.join(',')} onlyHost=${onlyHost.join(',')} ` +
		`mismatched=${mismatched.map((row) => `${row.key}:${row.plugin}!=${row.host}`).join(',')}`,
)

console.log(
	`OK protocol single-source: root '${pluginRootMatch[1]}', ${pluginPaths.size} paths identical on both sides`,
)
