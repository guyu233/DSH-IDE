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

/**
 * Write a minimal asar with the shipped container layout so the fixture mirrors
 * a real install (which carries `@deepseek-ai/*` *inside* `app.asar`, not as an
 * `app.asar/dsh/node_modules` directory — see DSH-005/DSH-010). Members are the
 * literal file bodies; offsets are relative to `8 + headerPickle + 4`.
 */
function writeAsar(target, tree) {
	const payloads = []
	let offset = 0
	const encode = (node) => {
		const out = {}
		for (const [name, child] of Object.entries(node)) {
			if (typeof child === 'string') {
				const body = Buffer.from(child, 'utf8')
				out[name] = { size: body.length, offset: String(offset) }
				payloads.push(body)
				offset += body.length
				continue
			}
			out[name] = { files: encode(child) }
		}
		return out
	}
	const json = Buffer.from(JSON.stringify({ files: encode(tree) }), 'utf8')
	const jsonPadded = Buffer.concat([json, Buffer.alloc(2)])
	const headerPickle = jsonPadded.length + 4
	const head = Buffer.alloc(12)
	head.writeUInt32LE(4, 0)
	head.writeUInt32LE(headerPickle, 4)
	head.writeUInt32LE(jsonPadded.length, 8)
	writeFileSync(target, Buffer.concat([head, jsonPadded, ...payloads]))
}

try {
	// Cold plugin copy: TypeScript src + package.json only, no node_modules.
	const plugin = join(fixture, 'plugin')
	mkdirSync(plugin, { recursive: true })
	cpSync(join(root, 'package.json'), join(plugin, 'package.json'))
	cpSync(join(root, 'src'), join(plugin, 'src'), { recursive: true })

	// Packed Desktop install with a self-contained schemastery stub. The probe
	// owns resolution (plugin graph → Desktop install), not schema semantics —
	// probe-config-exec owns those against a real schemastery.
	const install = join(fixture, 'install')
	mkdirSync(join(install, 'resources'), { recursive: true })
	writeAsar(join(install, 'resources', 'app.asar'), {
		dsh: {
			'node_modules': {
				'@deepseek-ai': {
					'schemastery': {
						'package.json': JSON.stringify({
							name: '@deepseek-ai/schemastery',
							version: '3.19.0',
							type: 'module',
							exports: { '.': { import: './index.js' } },
						}),
						'index.js': [
							'const z = {',
							'\tobject(shape) { return { type: "object", shape, description() { return this } } },',
							'\tstring() { return { type: "string", description() { return this } } },',
							'\tboolean() { return { type: "boolean", default(v) { this._default = v; return this }, description() { return this } } },',
							'\tnumber() { return { type: "number", min() { return this }, max() { return this }, description() { return this } } },',
							'}',
							'export default z',
							'',
						].join('\n'),
					},
				},
			},
		},
	})
	// Mirror the shipped layout: no peer *directory* exists outside the archive.
	assert.equal(
		existsSync(join(install, 'resources', 'app.asar', 'dsh', 'node_modules')),
		false,
		'the fixture must not fake an app.asar directory that a real install does not have',
	)

	const run = spawnSync(process.execPath, ['--input-type=module', '-e', "const m = await import('./src/config.ts'); if (!m.Config) process.exit(3); console.log('CONFIG OK')"], {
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
	assert.match(run.stdout, /CONFIG OK/, 'config.ts must import from a cold profile')
} finally {
	rmSync(fixture, { recursive: true, force: true })
}

console.log('OK cold-profile config import: Desktop package fallback resolves schemastery before apply')
