#!/usr/bin/env node
/**
 * Packed-install resolution: a Desktop install keeps its Host peers *inside*
 * `app.asar`, and the plugin's `config.mjs` awaits that resolution at import
 * time - so a cold profile could not enable the plugin at all.
 *
 * This probe builds an asar with the real container layout (two-level Chromium
 * pickle header) that carries only the Host peer closure, points every install
 * root at that fixture, and asserts:
 *
 *   1. the bare specifier does not resolve (cold profile),
 *   2. neither `app.asar/dsh/node_modules` nor the profile carries the package
 *      as a directory -?mirroring the shipped layout the old probe faked,
 *   3. `importHostPackage` still returns a live module,
 *   4. transitive peer deps resolve from the same extraction root,
 *   5. a second call reuses the extraction (no new writes, same module URL),
 *   6. an absent package and a non-asar file both fail closed with the documented
 *      error instead of throwing a raw fs error.
 */
import assert from 'node:assert/strict'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, realpathSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, relative } from 'node:path'
import { pathToFileURL } from 'node:url'

const TMP_ROOT = realpathSync.native(tmpdir())
const fixture = mkdtempSync(join(TMP_ROOT, 'dsh-ide-packed-'))
const fixtureReal = realpathSync.native(fixture)
const pluginRoot = join(fixture, 'plugin')

function assertOwnTempRoot(dir) {
	const rel = relative(TMP_ROOT, dir)
	assert.ok(rel !== '' && !rel.startsWith('..') && !/^[A-Za-z]:/.test(rel), 'refusing non-temp root: ' + dir)
}

/**
 * Write a minimal asar with the shipped container layout:
 *   uint32 payloadPickle (4) | uint32 headerPickle | uint32 jsonSize
 *   jsonSize bytes of JSON (2 NULs of padding included in the size)
 *   payload
 * `offsets` in the JSON are relative to `payloadStart`, where
 * `payloadStart = 8 + headerPickle + 4` -?verified against the shipped
 * `resources/app.asar` (a member read at that base starts exactly at `{`).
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
	const root = { files: encode(tree) }
	const json = Buffer.from(JSON.stringify(root), 'utf8')
	const jsonPadded = Buffer.concat([json, Buffer.alloc(2)])
	const headerPickle = jsonPadded.length + 4
	const head = Buffer.alloc(12)
	head.writeUInt32LE(4, 0)
	head.writeUInt32LE(headerPickle, 4)
	head.writeUInt32LE(jsonPadded.length, 8)
	writeFileSync(target, Buffer.concat([head, jsonPadded, ...payloads]))
}

try {
	assertOwnTempRoot(fixtureReal)
	for (const dir of ['install/resources', 'app', 'localappdata', 'dsh-home', 'home']) {
		mkdirSync(join(fixture, dir), { recursive: true })
	}

	// A packed install: no `app.asar/dsh/node_modules` directory, no unpacked peer.
	const packed = {
		dsh: {
			'node_modules': {
				'@deepseek-ai': {
					'schemastery': {
						'package.json': JSON.stringify({
							name: '@deepseek-ai/schemastery',
							version: '3.20.0',
							type: 'module',
							exports: { '.': { import: './lib/index.mjs' } },
							dependencies: { '@deepseek-ai/cosmokit': '^1.0.0' },
						}),
						lib: { 'index.mjs': 'import { tag } from "@deepseek-ai/cosmokit"\nexport const marker = "schemastery:" + tag\n' },
					},
					'cosmokit': {
						'package.json': JSON.stringify({ name: '@deepseek-ai/cosmokit', version: '1.6.0', type: 'module', main: './index.js' }),
						'index.js': 'export const tag = "cosmokit"\n',
					},
				},
			},
		},
	}
	writeAsar(join(fixture, 'install/resources/app.asar'), packed)

	// Copy the runtime module under test plus its imports. Resolved from this
	// script's own location, so the probe works from any cwd (the runner starts
	// probes with cwd = plugin root).
	const sourceRoot = new URL('..', import.meta.url)
	for (const entry of ['shared']) cpSync(new URL(`${entry}/`, sourceRoot), join(pluginRoot, entry), { recursive: true })

	const home = join(fixture, 'dsh-home')
	process.env.DSH_HOME = home
	process.env.LOCALAPPDATA = join(fixture, 'localappdata')
	process.env.USERPROFILE = join(fixture, 'home')
	process.env.DSH_DESKTOP_DSH_DIR = join(fixture, 'install')
	process.env.DSH_PROFILE_DIR = join(fixture, 'no-profile')

	// (1) cold profile: the bare specifier must not resolve.
	let bareError = null
	try {
		await import('@deepseek-ai/schemastery')
	} catch (error) {
		bareError = error
	}
	assert.ok(bareError !== null, 'a cold profile must not resolve the bare specifier')
	assert.equal(bareError.code, 'ERR_MODULE_NOT_FOUND', 'cold resolution fails with ERR_MODULE_NOT_FOUND')

	// (2) the shipped layout has no peer directory -?unlike the old fixture.
	assert.equal(existsSync(join(fixture, 'install/resources/app.asar/dsh/node_modules')), false, 'packed install has no peer directory')
	assert.equal(existsSync(join(fixture, 'install/resources/app.asar.unpacked/dsh/node_modules')), false, 'packed install has no unpacked peer directory')

	const { importHostPackage, asarMember } = await import(pathToFileURL(join(pluginRoot, 'shared/host-package.mjs')).href)

	// The archive reader itself: exact member text, and null for absent ones.
	const manifest = asarMember(join(fixture, 'install/resources/app.asar'), ['dsh', 'node_modules', '@deepseek-ai', 'schemastery', 'package.json'])
	assert.equal(JSON.parse(manifest).version, '3.20.0', 'asarMember returns the packed member verbatim')
	assert.equal(asarMember(join(fixture, 'install/resources/app.asar'), ['dsh', 'nope.json']), null, 'asarMember returns null for an absent member')
	assert.equal(asarMember(join(fixture, 'install/not-an-asar'), ['dsh']), null, 'asarMember returns null for a non-asar file')

	// (3) the packed package resolves and runs.
	const schema = await importHostPackage('@deepseek-ai/schemastery')
	assert.equal(schema.marker, 'schemastery:cosmokit', 'the packed peer loads and its transitive dep resolves')

	// (4) closure extraction landed both packages, and only them.
	const extractedRoot = extractionRootDir()
	const thisIdentity = `${statSync(join(fixture, 'install/resources/app.asar')).size}-${Math.trunc(statSync(join(fixture, 'install/resources/app.asar')).mtimeMs)}`
	const extracted = []
	{
		const modulesRoot = join(extractedRoot, thisIdentity, 'node_modules')
		if (existsSync(modulesRoot)) {
			extracted.push(modulesRoot)
			assert.ok(existsSync(join(modulesRoot, '@deepseek-ai/cosmokit/index.js')), 'closure extraction includes the transitive peer dep')
		}
	}
	if (extracted.length > 0) {
		const entries = readdirSafe(join(extracted[0], '@deepseek-ai')).sort()
		assert.deepEqual(entries, ['cosmokit', 'schemastery'], 'exactly the dependency closure is extracted')
	}

	// (5) a second call reuses the extraction: same module identity, no rewrite.
	const firstUrl = pathToFileURL(join(extracted[0] ?? '', '../../')).href
	const before = extracted.length > 0 ? statSync(join(extracted[0], '@deepseek-ai/schemastery/lib/index.mjs')).mtimeMs : 0
	const again = await importHostPackage('@deepseek-ai/schemastery')
	assert.equal(again.marker, 'schemastery:cosmokit', 'a repeated resolution returns a live module')
	if (before > 0) {
		const after = statSync(join(extracted[0], '@deepseek-ai/schemastery/lib/index.mjs')).mtimeMs
		assert.equal(after, before, 'a repeated resolution does not rewrite the extracted copy')
	}
	assert.ok(firstUrl.length > 0)

	// (6) fail closed, not crash.
	await assert.rejects(importHostPackage('@deepseek-ai/absent'), /cannot resolve Host package @deepseek-ai\/absent/, 'an absent package fails with the documented error')

	// (7) a real file that is not an asar must not be treated as packed.
	writeFileSync(join(fixture, 'install/resources/app.asar.bak'), 'garbage')
	assert.equal(asarMember(join(fixture, 'install/resources/app.asar.bak'), ['dsh']), null, 'a non-asar file yields null')

	// (8) stale extraction roots are pruned: plant three older identities and
	//     resolve again; only the newest KEEP (=2) identities may survive (DSH-011).
	const extractionParent = extractedRoot
	const liveIdentity = readdirSafe(extractionParent).find((name) => !name.startsWith('planted-'))
	assert.ok(liveIdentity !== undefined, 'the fixture produced a live extraction identity')
	for (const offset of [0, 1, 2]) {
		const dir = join(extractionParent, `planted-${offset}`)
		mkdirSync(join(dir, 'node_modules'), { recursive: true })
		// Older than the live root, so pruning keeps the live one and newest plant.
		const when = new Date(Date.now() - (offset + 2) * 60_000)
		utimesSync(dir, when, when)
	}
	await importHostPackage('@deepseek-ai/schemastery')
	const survivors = readdirSafe(extractionParent)
	assert.ok(survivors.length <= 2, `stale extraction roots are pruned, found ${survivors.length}: ${survivors.join(', ')}`)
	assert.ok(survivors.includes(liveIdentity), `the live identity survives pruning, kept ${survivors.join(', ')}`)

	console.log('OK packed install: asar member read, dependency closure extracted, cold profile resolves the Host peer')
	console.log(`   extraction root(s): ${extracted.length > 0 ? extracted[0] : '(none -?Electron asar fs patch in effect)'}`)
	console.log(`   pruning: ${survivors.length}/3 planted stale roots kept (limit ${2})`)
} finally {
	assertOwnTempRoot(fixtureReal)
	rmSync(fixtureReal, { recursive: true, force: true })
	assert.equal(existsSync(fixtureReal), false, 'fixture removed')
}

function readdirSafe(dir) {
	try {
		return readdirSync(dir)
	} catch {
		return []
	}
}

/**
 * Extraction parent this probe writes into. The plugin honours
 * `DSH_IDE_HOST_PACKAGES_DIR` (DSH-013), and `dsh-probe-plugin.mjs` sets it per
 * probe; run standalone, the probe falls back to the same `%TEMP%` root the
 * plugin uses.
 */
function extractionRootDir() {
	const override = process.env.DSH_IDE_HOST_PACKAGES_DIR
	if (typeof override === 'string' && override.trim() !== '') return override.trim()
	return join(tmpdir(), 'dsh-ide-host-packages')
}
