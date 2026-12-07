#!/usr/bin/env node
/**
 * L4 Agent boundary: ide.* + auto-context only; L4 ↛ L2; no Door shells;
 * inbox ask-only (no launch / credential / peer HTTP).
 */
import assert from 'node:assert/strict'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const agentRoot = join(root, 'agent')

function walk(dir) {
	const out = []
	for (const name of readdirSync(dir)) {
		const abs = join(dir, name)
		if (statSync(abs).isDirectory()) out.push(...walk(abs))
		else out.push(abs)
	}
	return out
}

const files = walk(agentRoot).filter((p) => /\.(js|mjs)$/.test(p))
assert.ok(files.some((p) => p.endsWith('attach.mjs')), 'agent/attach.mjs required')
assert.ok(files.some((p) => p.endsWith('tools.js')), 'agent/tools.js required')
assert.ok(files.some((p) => p.endsWith('inbox.mjs')), 'agent/inbox.mjs required')
assert.ok(files.some((p) => p.endsWith('auto-context.mjs')), 'agent/auto-context.mjs required')

const forbidden = [
	/from\s+['"]\.\.\/launch\//,
	/from\s+['"]\.\.\/peer\//,
	/from\s+['"]\.\.\/catalog\//,
	/materializeBorrow|assertReadyStamp|createLaunchController|launch\.start/,
	/createDoor|createTicket|writeEndpoint|editor-credential|DshEditor/,
	/createEditorPeer|install-editor-peer/,
]

for (const abs of files) {
	const text = readFileSync(abs, 'utf8')
	const rel = relative(root, abs).replaceAll('\\', '/')
	for (const pattern of forbidden) {
		assert.doesNotMatch(text, pattern, `L4 ${rel} must not cross boundary: ${pattern}`)
	}
}

const attach = readFileSync(join(agentRoot, 'attach.mjs'), 'utf8')
assert.match(attach, /registerIdeTools/)
assert.match(attach, /installIdeAutoContext/)
assert.doesNotMatch(attach, /createInbox/)
assert.doesNotMatch(attach, /from ['"]\.\/inbox/)

const tools = readFileSync(join(agentRoot, 'tools.js'), 'utf8')
assert.doesNotMatch(tools, /ide\.attach\./)
assert.doesNotMatch(tools, /name:\s*['"]ide\.format['"]/)

const auto = readFileSync(join(agentRoot, 'auto-context.mjs'), 'utf8')
assert.match(auto, /inbox\.ask\(\s*['"]ide\.context['"]/)
assert.match(auto, /ide\.format/)

const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
assert.ok(pkg.files.includes('agent/**'), 'package files must ship agent/**')

console.log('OK L4 agent boundary (↛ launch/peer/catalog; ask-only; no attach.* tools)')
