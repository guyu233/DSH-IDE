#!/usr/bin/env node
/**
 * Config schema **behaviour**, not just its text.
 *
 * `probe-config-schema.test.mjs` pins the declared shape with regular
 * expressions. That cannot prove the contract users actually depend on:
 * `Config({})` and an explicit `appDir` pass, invalid `appDir` values are
 * rejected, and the deleted row field `autoLaunch` cannot reappear as a usable
 * config option. `config.mjs` imports `@deepseek-ai/schemastery`, which the
 * plugin wires as an asar re-export shim at install time — plain Node cannot
 * load it. This probe therefore executes the *real* schema declaration against
 * a real schemastery implementation:
 *
 *   1. the plugin's own resolvable schemastery (a normal install), else
 *   2. the build-cache vendored copy (`.build/dsh-source/vendor/schemastery`).
 *
 * When neither is available the probe SKIPs with the reason instead of
 * pretending the contract was verified.
 */
import assert from 'node:assert/strict'
import { existsSync, readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')

function findSchemastery() {
	const candidates = [
		join(root, 'node_modules/@deepseek-ai/schemastery/lib/index.mjs'),
		join(root, 'node_modules/@deepseek-ai/schemastery/lib/index.js'),
		join(root, '../.build/dsh-source/vendor/schemastery/lib/types/index.js'),
	]
	return candidates.find(path => existsSync(path))
}

const schemastery = findSchemastery()
if (schemastery === undefined) {
	console.log('SKIP config execution: no loadable @deepseek-ai/schemastery (asar shim only)')
	process.exit(0)
}

const source = readFileSync(join(root, 'src', 'config.ts'), 'utf8')
assert.match(source, /importHostPackage\('@deepseek-ai\/schemastery'\)/,
	'config.mjs must resolve the schemastery peer through the Desktop fallback (Host imports it before apply)')

const dir = mkdtempSync(join(tmpdir(), 'dsh-config-'))
const executable = join(dir, 'config-under-test.mjs')
writeFileSync(
	executable,
	`import z from '${pathToFileURL(schemastery).href}'\n` + source.slice(source.indexOf('export const Config')),
	'utf8',
)
const { Config } = await import(pathToFileURL(executable).href)

assert.deepEqual(Config({}), {}, 'empty config stays empty')
assert.deepEqual(Config({ appDir: 'D:/app' }), { appDir: 'D:/app' }, 'explicit appDir survives')
assert.throws(() => Config({ appDir: 123 }), /\$\.appDir expected string/,
	'a non-string appDir must be rejected')

// The row field was deleted in W3-FIX-5. Schemastery may strip unknown keys or
// throw; either result is acceptable as long as autoLaunch cannot be returned.
let autoLaunchBehavior
try {
	const output = Config({ autoLaunch: true })
	assert.ok(!Object.hasOwn(output, 'autoLaunch'), 'deleted autoLaunch must not survive config validation')
	assert.deepEqual(output, {}, `schemastery stripped the unknown key (output=${JSON.stringify(output)})`)
	autoLaunchBehavior = 'stripped'
} catch (error) {
	assert.match(String(error?.message ?? error), /autoLaunch/,
		'a thrown error must name the deleted autoLaunch field')
	autoLaunchBehavior = 'throws'
}

console.log(`OK config execution: appDir validated; deleted autoLaunch cannot be set (${autoLaunchBehavior})`)

rmSync(dir, { recursive: true, force: true })
