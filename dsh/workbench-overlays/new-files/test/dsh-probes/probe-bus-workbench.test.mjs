/**
 * W3 桥总线 · workbench-side executor (dshIdeBus.ts) unit coverage.
 * Bundles the real source with esbuild and stubs only the CommandsRegistry
 * import (set/get via a global map) — no workbench runtime needed.
 */
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { rmSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'

const here = dirname(fileURLToPath(import.meta.url))
const repoRoot = join(here, '..', '..', '..', '..')
const modulePath = join(repoRoot, 'packages/workbench/src/vs/workbench/contrib/dsh/browser/commands/dshIdeBus.ts')
const source = readFileSync(modulePath, 'utf8')
const require = createRequire(join(repoRoot, 'package.json'))
const esbuild = require('esbuild')

const stub = [
	'export const CommandsRegistry = {',
	'  getCommand(id) { return globalThis.__DSH_BUS_TEST_COMMANDS?.get(id); },',
	'};',
	'export const ICommandService = undefined;',
].join('\n')

const result = await esbuild.build({
	entryPoints: [modulePath], bundle: true, platform: 'node', format: 'esm', write: false,
	plugins: [{
		name: 'stub-commands',
		setup(build) {
			build.onResolve({ filter: /platform\/commands\/common\/commands\.js$/ }, () => ({ path: 'stub', namespace: 'stub' }))
			build.onLoad({ filter: /.*/, namespace: 'stub' }, () => ({ contents: stub, loader: 'js' }))
		},
	}],
})
const outDir = mkdtempSync(join(tmpdir(), 'dsh-bus-probe-'))
const outFile = join(outDir, 'dshIdeBus.mjs')
await (await import('node:fs/promises')).writeFile(outFile, result.outputFiles[0].text)
const mod = await import(pathToFileURL(outFile).href)

// source-level: frozen error vocabulary + no whitelist table
for (const code of ['unknown-command', 'invalid-payload', 'handler-threw']) {
	assert.ok(source.includes(code), `dshIdeBus covers ${code}`)
}
assert.equal(/allowedCommands\s*[:=]|ALLOWED_COMMANDS|COMMAND_ALLOWLIST/i.test(source), false, 'bus is all-transparent (no command allowlist table)')

const calls = []
const commandService = { async executeCommand(id, ...args) { calls.push({ id, args }); if (id === 'boom.cmd') throw new Error('boom'); return { echoed: args }; } }
globalThis.__DSH_BUS_TEST_COMMANDS = new Map([['ok.cmd', {}], ['boom.cmd', {}]])

const ok = await mod.executeDshBusCommand(commandService, 'ok.cmd', { args: [1, 'a'] })
assert.deepEqual(ok, { ok: true, value: { echoed: [1, 'a'] } }, 'success reply carries the command value')
assert.deepEqual(calls[0], { id: 'ok.cmd', args: [1, 'a'] }, 'payload.args spreads into executeCommand positionally')

const missing = await mod.executeDshBusCommand(commandService, 'no.such.command', { args: [] })
assert.equal(missing.ok, false); assert.equal(missing.error.code, 'unknown-command')
assert.equal(missing.error.details.commandId, 'no.such.command')

const badPayload = await mod.executeDshBusCommand(commandService, 'ok.cmd', { args: 'not-array' })
assert.equal(badPayload.ok, false); assert.equal(badPayload.error.code, 'invalid-payload')
const badPayload2 = await mod.executeDshBusCommand(commandService, 'ok.cmd', 'not-an-object')
assert.equal(badPayload2.error.code, 'invalid-payload')
const emptyMethod = await mod.executeDshBusCommand(commandService, '', undefined)
assert.equal(emptyMethod.error.code, 'invalid-payload')

const thrown = await mod.executeDshBusCommand(commandService, 'boom.cmd', { args: [] })
assert.equal(thrown.ok, false); assert.equal(thrown.error.code, 'handler-threw'); assert.equal(thrown.error.details.phase, 'execute')

const defaulted = await mod.executeDshBusCommand(commandService, 'ok.cmd', undefined)
assert.deepEqual(defaulted, { ok: true, value: { echoed: [] } }, 'missing payload defaults to {args:[]}')

assert.equal(typeof mod.DSH_IDE_BUS_CAPABILITY, 'string')
assert.equal(mod.DSH_IDE_BUS_CAPABILITY, 'ide.bus')

rmSync(outDir, { recursive: true, force: true })
console.log('OK workbench bus executor: success / unknown-command / invalid-payload / handler-threw / default args')
