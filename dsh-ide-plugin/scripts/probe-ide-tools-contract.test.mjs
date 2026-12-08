#!/usr/bin/env node
/**
 * Stage 2 / §1.1 model-tool allowlist: only the four ide.* tools; no banned names.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const toolsSrc = readFileSync(join(root, 'agent', 'tools.js'), 'utf8')
const autoSrc = readFileSync(join(root, 'agent', 'auto-context.mjs'), 'utf8')
const attachSrc = readFileSync(join(root, 'agent', 'attach.mjs'), 'utf8')

const required = ['ide.diagnostics', 'ide.openFile', 'ide.showDiff', 'ide.buffers']
for (const name of required) {
	assert.ok(toolsSrc.includes(`name: '${name}'`) || toolsSrc.includes(`name: "${name}"`), `missing tool ${name}`)
}

const banned = [
	'ide.goTo',
	'ide.selection',
	'ide.workspace',
	'ide.git',
	'ide.format',
	'ide.attach.diff',
	'ide.attach.terminal',
	'ide.tasks.run',
	'ide.tests.run',
	'ide.debug',
]
for (const name of banned) {
	assert.ok(!toolsSrc.includes(`name: '${name}'`) && !toolsSrc.includes(`name: "${name}"`), `banned model tool registered: ${name}`)
}
assert.ok(!toolsSrc.includes('ide.attach.'), 'explicit attach is F1 compose, not tools')

assert.ok(attachSrc.includes('registerIdeTools'), 'attach must register ide tools')
assert.ok(attachSrc.includes("import('./tools.js')") || attachSrc.includes('import("./tools.js")'), 'tools.js must load lazily')
assert.ok(attachSrc.includes('installIdeAutoContext'), 'attach must install auto-context')
assert.ok(autoSrc.includes('ide.format'), 'auto-context must ask ide.format (hook, not tool)')
assert.ok(autoSrc.includes('ide.diagnostics'), 'auto-context must ask ide.diagnostics after edits')
assert.ok(autoSrc.includes('systemPrompt') || autoSrc.includes('formatContextSnapshot'), 'auto-context must contribute system context')

console.log('OK ide.* tools contract: 4 allowed, banned absent, auto-context hooks present')
