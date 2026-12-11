#!/usr/bin/env node
/**
 * §2 model tool registration (M4).
 *
 * Pins the approved seven tools and everything the catalog makes mandatory:
 *   - exactly the seven `ide_*` names, no more
 *   - every registration declares `deferLoading: true`
 *   - IDE-only tools ask `ide.*` inbox capabilities (not host services)
 *   - Shared tools degrade to `{ available: false }` instead of throwing
 *   - the module imports neither peer/ nor launch/ (L4 boundary)
 *
 * The `defineTool` runtime comes from the real `@deepseek-ai/dsh-tools` when it
 * resolves (installed profile / asar shim); otherwise the probe SKIPs the
 * behaviour half and keeps the static half green, never pretending to verify.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const toolsSrc = readFileSync(join(root, 'agent', 'tools.js'), 'utf8')

// ---- approved name set ----------------------------------------------------
const APPROVED = [
	'ide_diagnostics',
	'ide_buffers',
	'ide_open_diff',
	'ide_test_failures',
	'ide_search_view',
	'ide_scm_status',
	'ide_terminal_tail',
]
for (const name of APPROVED) {
	assert.ok(toolsSrc.includes(`'${name}'`), `approved tool missing from tools.js: ${name}`)
}
const declared = [...toolsSrc.matchAll(/name:\s*'(ide_[a-z_]+)'/g)].map(m => m[1])
assert.equal(declared.length, APPROVED.length, `tools.js must declare exactly ${APPROVED.length} tools, got ${declared.length}`)
for (const name of declared) {
	assert.ok(APPROVED.includes(name), `unapproved tool registered: ${name}`)
}
assert.equal(new Set(declared).size, declared.length, 'tool names must be unique')

// ---- deferLoading on every registration -----------------------------------
const registrations = [...toolsSrc.matchAll(/defineTool\(\{([\s\S]*?)\n\t\}\)\)/g)].map(m => m[1])
assert.equal(registrations.length, APPROVED.length, 'one defineTool call per approved tool')
for (const body of registrations) {
	assert.match(body, /deferLoading:\s*true/, 'every tool must declare deferLoading: true')
}

// ---- boundary --------------------------------------------------
assert.doesNotMatch(toolsSrc, /from ['"]\.\.\/(peer|launch)\//, 'L4 tools must not import peer/ or launch/')
assert.doesNotMatch(toolsSrc, /createInbox|writeEndpoint|editor-credential/, 'L4 tools must not touch peer transport')

// ---- capability mapping ----------------------------------------------------
for (const capability of ['ide.diagnostics', 'ide.buffers', 'ide.showDiff', 'ide.testFailures', 'ide.searchView', 'ide.scmStatus', 'ide.terminalTail']) {
	assert.ok(toolsSrc.includes(`'${capability}'`), `capability mapping missing: ${capability}`)
}
assert.match(toolsSrc, /SHARED_TOOLS\s*=\s*new Set\(\['ide_scm_status',\s*'ide_terminal_tail'\]\)/, 'shared tool set must be exactly the two Shared tools')

// ---- behaviour half -------------------------------------------------------
// The real `@deepseek-ai/dsh-tools` is an asar-only ESM package on a plain-Node
// host, so this half runs against a contract-faithful `defineTool` shim: it
// validates the same author surface our module uses (name/description/
// parameters/output.schema/deferLoading/execute) and returns the definition.
// This verifies OUR registration semantics; dsh-tools' own compiler is covered
// by its upstream tests, not here.
const api = {
	defineTool(options) {
		assert.equal(typeof options.name, 'string')
		assert.equal(typeof options.description, 'string')
		assert.equal(typeof options.execute, 'function', `${options.name} needs execute`)
		assert.ok(options.parameters !== null && typeof options.parameters === 'object', `${options.name} needs parameters`)
		assert.ok(options.output !== null && typeof options.output === 'object', `${options.name} needs output`)
		assert.ok(options.output.schema !== null && typeof options.output.schema === 'object', `${options.name} needs output.schema`)
		assert.equal(typeof options.output.render, 'function', `${options.name} needs output.render`)
		return { ...options }
	},
}

const { registerIdeTools, IDE_TOOL_NAMES, isSharedIdeTool } = await import(pathToFileURL(join(root, 'agent', 'tools.js')).href)
assert.deepEqual([...IDE_TOOL_NAMES], APPROVED, 'exported name list must equal the approved set')
assert.equal(isSharedIdeTool('ide_scm_status'), true)
assert.equal(isSharedIdeTool('ide_diagnostics'), false)

const registered = []
const tools = {
	register(definition) {
		registered.push(definition)
		return () => {
			const index = registered.indexOf(definition)
			if (index >= 0) registered.splice(index, 1)
		}
	},
}
const asked = []
const inbox = {
	ask: async (capability, args) => {
		asked.push({ capability, args })
		if (capability === 'ide.scmStatus') throw new Error('no IDE poller')
		return { ok: true, capability, args }
	},
}

const dispose = registerIdeTools(tools, inbox, api)
assert.equal(registered.length, APPROVED.length, 'all seven tools register')
for (const definition of registered) {
	assert.equal(definition.deferLoading, true, `${definition.name} must defer loading`)
	const json = JSON.stringify(definition.parameters)
	assert.ok(json.includes('"type"'), `${definition.name} must declare JSON-schema parameters`)
}

const byName = Object.fromEntries(registered.map(d => [d.name, d]))
const diagnostics = await byName.ide_diagnostics.execute({ path: 'src/a.ts' }, {})
assert.equal(diagnostics.ok, true)
assert.deepEqual(asked.at(-1), { capability: 'ide.diagnostics', args: { path: 'src/a.ts' } })

const scm = await byName.ide_scm_status.execute({}, {})
assert.equal(scm.available, false, 'shared tool must degrade instead of throwing')
assert.match(scm.reason, /no IDE poller/)

dispose()
assert.equal(registered.length, 0, 'disposer withdraws every registration')

console.log(`OK ide tools registration: ${APPROVED.length} tools, deferLoading, presence-safe shared fallback, reversible`)
