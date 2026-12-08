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
assert.match(attach, /inject\(\['tools'\],\s*\(injected\)/, 'inject callback must take injected ctx')
assert.match(attach, /const tools = injected\.tools/, 'tools must be captured sync inside inject')
assert.match(attach, /registerIdeTools\(tools,\s*inbox\)/, 'register with captured tools, not ctx.tools after await')
assert.match(attach, /subscribePresence/, 'ide.* registration must follow inbox IDE presence (lazy)')
assert.match(attach, /import\('\.\/tools\.js'\)/, 'tools.js must stay dynamically imported')
assert.match(attach, /reportPluginFault/, 'tools load failure must report PLUGIN FAULT detail')
assert.match(attach, /scope\.dispose/, 'tools load failure must dispose plugin scope (not Host-fatal throw)')
assert.doesNotMatch(attach, /\bqueueMicrotask\s*\(/, 'must not call queueMicrotask — crashes Host')
assert.doesNotMatch(attach, /createInbox/)
assert.doesNotMatch(attach, /from ['"]\.\/inbox/)

const inboxSrc = readFileSync(join(agentRoot, 'inbox.mjs'), 'utf8')
assert.match(inboxSrc, /function subscribePresence/)
assert.match(inboxSrc, /presenceListeners/)

const tools = readFileSync(join(agentRoot, 'tools.js'), 'utf8')
const toolsCode = tools.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')
assert.match(tools, /export function registerIdeTools\(tools,\s*inbox\)/)
assert.match(tools, /tools\.register/, 'register via inject-scoped tools service')
assert.doesNotMatch(toolsCode, /ctx\.tools/, 'must not read ctx.tools (async inject gap)')
assert.doesNotMatch(tools, /ide\.attach\./)
assert.doesNotMatch(tools, /name:\s*['"]ide\.format['"]/)

const auto = readFileSync(join(agentRoot, 'auto-context.mjs'), 'utf8')
assert.match(auto, /inbox\.ask\(\s*['"]ide\.context['"]/)
assert.match(auto, /ide\.format/)
assert.match(auto, /subscribePresence/, 'auto-context must wait for IDE inbox presence before ide.context asks')
assert.match(auto, /ideLive/, 'auto-context must gate refreshes on IDE poller presence')
assert.match(
	auto,
	/subscribePresence\(\(live\)\s*=>\s*\{[\s\S]*?auto-context-boot[\s\S]*?\}\)/,
	'force boot refresh must live inside the presence listener',
)

const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
assert.ok(pkg.files.includes('agent/**'), 'package files must ship agent/**')

console.log('OK L4 agent boundary (↛ launch/peer/catalog; ask-only; no attach.* tools)')
