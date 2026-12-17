#!/usr/bin/env node
/**
 * Host isolation contract: plugin faults must not kill Desktop Host.
 *
 * Allowed: sync throw from apply/inject (Cordis enable failure).
 * Forbidden in runtime layers: queueMicrotask(throw), bare throw in .catch that
 * is re-queued, unhandled async escapes without reportPluginFault/hostSafe*.
 */
import assert from 'node:assert/strict'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const layers = ['src/adapters', 'src/kernel', 'catalog', 'src/shared', 'src/index.ts']

function walk(dir) {
	const out = []
	for (const name of readdirSync(dir)) {
		const abs = join(dir, name)
		if (statSync(abs).isDirectory()) out.push(...walk(abs))
		else if (/\.(ts|js|mjs)$/.test(name)) out.push(abs)
	}
	return out
}

const files = []
for (const entry of layers) {
	const abs = join(root, entry)
	if (statSync(abs).isFile()) {
		files.push(abs)
		continue
	}
	files.push(...walk(abs))
}

const fatalPatterns = [
	{ re: /queueMicrotask\s*\(\s*\(\s*\)\s*=>\s*\{[\s\S]{0,120}?throw\b/, msg: 'queueMicrotask(throw) kills Host' },
	{ re: /queueMicrotask\s*\(\s*\(\s*\)\s*=>\s*throw\b/, msg: 'queueMicrotask(throw) kills Host' },
]

for (const abs of files) {
	const text = readFileSync(abs, 'utf8')
	const code = text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')
	const rel = relative(root, abs).replaceAll('\\', '/')
	for (const { re, msg } of fatalPatterns) {
		assert.doesNotMatch(code, re, `${rel}: ${msg}`)
	}
}

const hostSafe = readFileSync(join(root, 'src/shared/host-safe.ts'), 'utf8')
assert.match(hostSafe, /export function reportPluginFault/)
assert.match(hostSafe, /export function hostSafeCallback/)
assert.match(hostSafe, /export function hostSafePromise/)

const attach = readFileSync(join(root, 'src/adapters/dsh-channel/agent-attach.ts'), 'utf8')
assert.match(attach, /installIdeAutoContext/)
assert.doesNotMatch(attach.replace(/\/\*[\s\S]*?\*\//g, ''), /\bqueueMicrotask\s*\(/)

const peer = readFileSync(join(root, 'src/adapters/dsh-channel/attach.ts'), 'utf8')
assert.match(peer, /hostSafeCallback\(/)
assert.match(peer, /tryPublishDiscovery|reportPluginFault/)

const index = readFileSync(join(root, 'src/index.ts'), 'utf8')
assert.match(index, /reportPluginFault/)
assert.match(index, /Host isolation|host-safe/)

console.log(`OK host isolation: ${files.length} runtime files scanned; L3/L4 report PLUGIN FAULT; no microtask-throw`)
