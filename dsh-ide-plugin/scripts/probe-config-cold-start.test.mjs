#!/usr/bin/env node
/**
 * Cold-profile config import.
 *
 * The Host imports the bundle (and therefore `config.mjs`) BEFORE `apply()` can
 * run `ensureHostPeers`. `config.mjs` statically imported `@deepseek-ai/schemastery`,
 * so a profile that has installed dsh-ide but has not yet hoisted the peer fails
 * at import time with `Cannot find package '@deepseek-ai/schemastery'` and the
 * plugin never activates. This probe reproduces that cold layout and requires
 * the same Desktop-package fallback the installed sibling plugin
 * `dsh-update-checker` uses.
 *
 * The fixture is a plain-directory "Desktop install" so the probe runs under
 * plain Node (no asar fs patch); in the real Host the same paths are inside
 * app.asar and Electron's fs patch makes them readable.
 */
import assert from 'node:assert/strict'
import { cpSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const repo = resolve(root, '..')
const fixture = mkdtempSync(join(tmpdir(), 'dsh-ide-cold-config-'))

try {
	// Cold plugin copy: index/config/package only, no node_modules.
	const plugin = join(fixture, 'plugin')
	mkdirSync(plugin, { recursive: true })
	for (const file of ['index.js', 'config.mjs', 'package.json']) {
		cpSync(join(root, file), join(plugin, file))
	}
	mkdirSync(join(plugin, 'shared'), { recursive: true })
	cpSync(join(root, 'shared', 'host-package.mjs'), join(plugin, 'shared', 'host-package.mjs'))

	// Synthetic Desktop install with a self-contained schemastery stub. The probe
	// owns resolution (plugin graph → Desktop install), not schema semantics —
	// probe-config-exec owns those against a real schemastery.
	const install = join(fixture, 'install')
	const schemaDir = join(install, 'resources', 'app.asar', 'dsh', 'node_modules', '@deepseek-ai', 'schemastery')
	mkdirSync(schemaDir, { recursive: true })
	writeFileSync(join(schemaDir, 'package.json'), JSON.stringify({
		name: '@deepseek-ai/schemastery',
		version: '3.19.0',
		type: 'module',
		main: './index.js',
	}), 'utf8')
	writeFileSync(join(schemaDir, 'index.js'), [
		'const z = {',
		'\tobject(shape) { return { type: "object", shape, description() { return this } } },',
		'\tstring() { return { type: "string", description() { return this } } },',
		'\tboolean() { return { type: "boolean", default(v) { this._default = v; return this }, description() { return this } } },',
		'}',
		'export default z',
		'',
	].join('\n'), 'utf8')

	const run = spawnSync(process.execPath, ['--input-type=module', '-e', "const m = await import('./config.mjs'); if (!m.Config) process.exit(3); console.log('CONFIG OK')"], {
		cwd: plugin,
		encoding: 'utf8',
		env: {
			...process.env,
			DSH_DESKTOP_DSH_DIR: install,
			DSH_HOME: join(fixture, 'home'),
			LOCALAPPDATA: join(fixture, 'localappdata'),
		},
	})
	assert.equal(run.status, 0, `cold config import failed:\n${run.stderr || run.stdout}`)
	assert.match(run.stdout, /CONFIG OK/, 'config.mjs must import from a cold profile')
} finally {
	rmSync(fixture, { recursive: true, force: true })
}

console.log('OK cold-profile config import: Desktop package fallback resolves schemastery before apply')
