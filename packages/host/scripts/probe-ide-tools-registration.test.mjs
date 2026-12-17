#!/usr/bin/env node
/**
 * §2/§3 capability-channel split (R8).
 *
 * Pins the single HOST-TOOL (`scm_status`) and proves the six IDE-CAP names are
 * absent from the Host registration surface. `scm_status` must use Host git
 * directly: no inbox long-poll, presence gate, or IDE-only visibility filter.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const { pluginRoot: root, repoRoot } = await import(new URL('../../../scripts/_paths.mjs', import.meta.url).href)
const toolsSrc = readFileSync(join(root, 'src', 'adapters', 'dsh-channel', 'agent-tools.ts'), 'utf8')

// ---- approved name set ----------------------------------------------------
const APPROVED = ['scm_status']
const IDE_CAPS = [
	'ide_diagnostics',
	'ide_buffers',
	'ide_open_diff',
	'ide_test_failures',
	'ide_search_view',
	'ide_terminal_tail',
]
for (const name of IDE_CAPS) {
	assert.equal(toolsSrc.includes(`'${name}'`), false, `IDE-CAP must not be a Host tool: ${name}`)
}
const declared = [...toolsSrc.matchAll(/name:\s*'([a-z_]+)'/g)].map(m => m[1])
assert.deepEqual(declared, APPROVED, 'tools.js must declare only the HOST-TOOL set')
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
assert.match(toolsSrc, /execFileAsync\('git'/, 'scm_status must read Host git, not IDE inbox')
assert.match(toolsSrc, /'rev-parse',\s*'--is-inside-work-tree'/, 'clean work tree must still count as one repository')
assert.doesNotMatch(toolsSrc, /askShared|SHARED_TOOLS|isLive\(|inbox\.ask/, 'HOST-TOOLs must have no IDE presence/inbox gate')

// ---- IDE-side handler truth: IDE-CAP stays on the inbox path ------------------
const handlersSrc = readFileSync(
	join(repoRoot, 'packages/workbench/src/vs/workbench/contrib/dsh/browser/capabilities/dshCapabilityHandlers.ts'),
	'utf8',
)
assert.doesNotMatch(handlersSrc, /data-dsh-search-view/, 'ide.searchView must not use a phantom DOM selector')
assert.match(handlersSrc, /searchViewModelService\.searchModel/, 'ide.searchView must read the live Search model')
for (const capability of ['ide.testFailures', 'ide.searchView', 'ide.scmStatus', 'ide.terminalTail']) {
	const marker = "case '" + capability + "':"
	assert.ok(handlersSrc.includes(marker), 'IDE handler missing: ' + capability)
}

// ---- behaviour half -------------------------------------------------------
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

const { registerIdeTools, IDE_TOOL_NAMES } = await import(pathToFileURL(join(root, 'src', 'adapters', 'dsh-channel', 'agent-tools.ts')).href)
assert.deepEqual([...IDE_TOOL_NAMES], APPROVED, 'exported name list must equal the approved set')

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
const dispose = registerIdeTools(tools, null, api)
assert.equal(registered.length, APPROVED.length, 'all approved tools register')
for (const definition of registered) {
	assert.equal(definition.deferLoading, true, `${definition.name} must defer loading`)
	const json = JSON.stringify(definition.parameters)
	assert.ok(json.includes('"type"'), `${definition.name} must declare JSON-schema parameters`)
	assert.equal('maxRepositories' in definition.parameters, false, 'no declared-but-unused maxRepositories parameter')
}

const byName = Object.fromEntries(registered.map(d => [d.name, d]))
const failed = await byName.scm_status.execute({ path: join(process.cwd(), '__no_such_repository_for_probe__') }, {})
assert.equal(failed.available, false, 'missing git/work tree must fail fast, not hang on IDE')
assert.match(failed.reason, /\S/, 'failed status must carry a reason')

const ok = await byName.scm_status.execute({ path: process.cwd() }, {})
assert.equal(ok.repositoryCount, 1, 'any detected git work tree counts as one repository (clean or dirty)')
assert.equal(ok.repositories.length, 1, 'one repository entry is returned')
assert.equal(ok.repositories[0].label, 'git')
assert.ok(Array.isArray(ok.repositories[0].groups), 'change groups are always an array (empty on a clean tree)')

dispose()
assert.equal(registered.length, 0, 'disposer withdraws every registration')

console.log(`OK ide tools registration: ${APPROVED.length} HOST-TOOL, deferLoading, host git, reversible`)
