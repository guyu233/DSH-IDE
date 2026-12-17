#!/usr/bin/env node
/**
 * L4 Agent boundary: auto-context only; L4 ↛ L2; no Door shells;
 * inbox ask-only (no launch / credential / peer HTTP).
 */
import assert from 'node:assert/strict'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const agentRoot = join(root, 'src', 'adapters', 'dsh-channel')
const inboxRoot = join(root, 'src', 'kernel', 'capability')

function walk(dir) {
	const out = []
	for (const name of readdirSync(dir)) {
		const abs = join(dir, name)
		if (statSync(abs).isDirectory()) out.push(...walk(abs))
		else out.push(abs)
	}
	return out
}

const files = [
	join(agentRoot, 'agent-attach.ts'),
	join(agentRoot, 'auto-context.ts'),
	join(agentRoot, 'agent-tools.ts'),
	join(inboxRoot, 'inbox.ts'),
]
assert.equal(files.filter((p) => !existsSync(p)).length, 0, 'L4 source files present after move')
assert.ok(files.some((p) => p.endsWith('agent-attach.ts')), 'src/adapters/dsh-channel/agent-attach.ts required')
assert.ok(files.some((p) => p.endsWith('inbox.ts')), 'src/kernel/capability/inbox.ts required')
assert.ok(files.some((p) => p.endsWith('auto-context.ts')), 'src/adapters/dsh-channel/auto-context.ts required')

const forbidden = [
	/from\s+['"]\.\.\/launch\//,
	/from\s+['"]\.\.\/peer\//,
	/from\s+['"]\.\.\/catalog\//,
	/materializeBorrow|assertReadyStamp|createLaunchController|launch\.start/,
	/createDoor|createTicket|writeEndpoint|editor-credential|DshEditor/,
	/createEditorPeer/,
]

for (const abs of files) {
	const text = readFileSync(abs, 'utf8')
	const rel = relative(root, abs).replaceAll('\\', '/')
	for (const pattern of forbidden) {
		assert.doesNotMatch(text, pattern, `L4 ${rel} must not cross boundary: ${pattern}`)
	}
}

const attach = readFileSync(join(agentRoot, 'agent-attach.ts'), 'utf8')
assert.match(attach, /installIdeAutoContext/)
assert.doesNotMatch(attach, /\bqueueMicrotask\s*\(/, 'must not call queueMicrotask — crashes Host')
assert.doesNotMatch(attach, /createInbox/)
assert.doesNotMatch(attach, /from ['"]\.\/inbox/)

const inboxSrc = readFileSync(join(inboxRoot, 'inbox.ts'), 'utf8')
assert.match(inboxSrc, /function subscribePresence/)
assert.match(inboxSrc, /presenceListeners/)
assert.match(inboxSrc, /function subscribeNotify/, 'IDE→Host notify channel for editor dirty')
assert.match(inboxSrc, /function notify\(/, 'inbox.notify fans out IDE events')

const auto = readFileSync(join(agentRoot, 'auto-context.ts'), 'utf8')
assert.match(auto, /inbox\.ask\(\s*['"]ide\.context['"]/)
assert.match(auto, /ide\.format/)
assert.match(auto, /subscribePresence/, 'auto-context must wait for IDE inbox presence before ide.context asks')
assert.match(auto, /ideLive/, 'auto-context must gate refreshes on IDE poller presence')
assert.match(
	auto,
	/subscribePresence\(\(live\)\s*=>\s*\{[\s\S]*?auto-context-boot[\s\S]*?\}\)/,
	'force boot refresh must live inside the presence listener',
)
assert.match(auto, /subscribeNotify/, 'auto-context must listen for IDE editor dirty notifies')
assert.match(auto, /ide\.context\.dirty/, 'dirty kind must match IDE notifyIde payload')

const pathsMod = readFileSync(join(root, 'src/adapters/dsh-channel/paths.ts'), 'utf8')
assert.match(pathsMod, /notify:\s*`\$\{SESSION_ROOT\}\/ide\/notify`/, 'EditorPeer must expose /ide/notify')

const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
assert.ok(pkg.files.includes('dist/**'), 'package files must ship dist/**')

console.log('OK L4 agent boundary (↛ launch/peer/catalog; ask-only; auto-context only)')
