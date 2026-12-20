#!/usr/bin/env node
/**
 * Wave-3 product migration probe: surface independence, lifecycle dispose and
 * the migrated M5 modules (conversation DnD / composer DOM / settings UI home).
 *
 * Executes the real TypeScript sources (esbuild + jsdom) for the pure modules
 * and statically pins each surface's entry contract + manifest. Offline only.
 */
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const repoRoot = join(here, '..')
const require = createRequire(join(repoRoot, 'package.json'))
const esbuild = require('esbuild')

function resolveJsdom() {
	for (const base of [join(repoRoot, 'node_modules', '.pnpm', 'node_modules'), join(repoRoot, 'node_modules')]) {
		try {
			const resolved = require.resolve('jsdom', { paths: [base] })
			return require(resolved)
		} catch { /* try next */ }
	}
	throw new Error('jsdom not found')
}

const tempDirs = []
async function bundle(entry) {
	const dir = mkdtempSync(join(tmpdir(), 'dsh-w3-lifecycle-'))
	tempDirs.push(dir)
	const result = await esbuild.build({ entryPoints: [entry], bundle: true, platform: 'browser', format: 'esm', write: false, logLevel: 'silent' })
	const file = join(dir, 'entry.mjs')
	writeFileSync(file, result.outputFiles[0].text)
	return pathToFileURL(file).href
}

const SURFACES = ['conversation', 'settings', 'rightbar', 'plugin-manager']
const surfaceDir = (id) => join(repoRoot, 'packages/workbench/src/vs/dsh/surfaces', id)

try {
	// 1) Every surface has its own directory, manifest, entry returning a disposer.
	for (const id of SURFACES) {
		const manifest = JSON.parse(readFileSync(join(surfaceDir(id), 'surface.json'), 'utf8'))
		assert.equal(manifest.schema, 1, `${id}: schema 1`)
		assert.equal(manifest.id, id, `${id}: manifest id`)
		assert.equal(manifest.entry, './index', `${id}: entry ./index`)
		assert.ok(Array.isArray(manifest.allowedSlots) && manifest.allowedSlots.includes(manifest.defaultSlot), `${id}: default slot allowed`)
		if (id === 'settings') {
			assert.deepEqual(manifest.allowedSlots, ['editorTab'], 'settings is editorTab-only')
			assert.deepEqual(manifest.requires, ['dshSurface'], 'settings requires only dshSurface')
		}
		const entry = readFileSync(join(surfaceDir(id), 'index.ts'), 'utf8')
		assert.match(entry, /export async function activate\(/, `${id}: activate exported`)
		assert.match(entry, /return \(\) => \{/, `${id}: activate returns a disposer`)
		assert.match(entry, /\.dispose\(\)|disposeConversationDnd\(\)|disposeDshSettingsSurface\(\)|disposeDshRightbarSurface\(\)/, `${id}: disposer releases registrations`)
	}
	// Disabled-by-default surfaces stay installed:true enabled:false.
	const catalogSrc = readFileSync(join(repoRoot, 'packages/workbench/src/vs/dsh/assembly/surfaceCatalog.ts'), 'utf8')
	assert.match(catalogSrc, /rightbar: Object\.freeze\(\{ installed: true, enabled: false \}\)/, 'rightbar default disabled')
	assert.match(catalogSrc, /'plugin-manager': Object\.freeze\(\{ installed: true, enabled: false \}\)/, 'plugin-manager default disabled')
	assert.match(catalogSrc, /conversation: Object\.freeze\(\{ installed: true, enabled: true \}\)/, 'conversation default enabled')
	assert.match(catalogSrc, /settings: Object\.freeze\(\{ installed: true, enabled: true \}\)/, 'settings default enabled')

	// 2) Assembly service supports per-surface dispose (idempotent, isolated).
	const serviceSrc = readFileSync(join(repoRoot, 'packages/workbench/src/vs/dsh/assembly/surfaceAssemblyService.ts'), 'utf8')
	assert.match(serviceSrc, /disposeSurface\(id: string\): void/, 'assembly exposes disposeSurface')
	assert.match(serviceSrc, /const dispose = await entry\.activate\?\.\(\)/, 'assembly captures the entry disposer')
	assert.match(serviceSrc, /override dispose\(\): void \{[\s\S]*?disposeSurface\(id\)/, 'assembly disposes all surfaces on shutdown')

	// 3) Conversation surface owns the IDE MIME DnD adapter (not Host catalog when embedded).
	const conversationEntry = readFileSync(join(surfaceDir('conversation'), 'index.ts'), 'utf8')
	assert.match(conversationEntry, /dshConversationDndContribution\.js/, 'conversation entry loads the DnD owner')
	const bridge60 = readFileSync(join(repoRoot, 'packages/host/catalog/src/60-bridge-apply.ts'), 'utf8')
	assert.match(bridge60, /isEmbeddedInDshIde\(\) \? \(\) => \{\} : installIdeMimeDropAdapter\(api\)/, 'catalog skips its DnD copy inside IDE (no duplicate chips)')

	// 4) Runtime behavior of the migrated DnD module in jsdom.
	const { JSDOM } = resolveJsdom()
	const dom = new JSDOM('<!doctype html><div data-composer-input contenteditable="true"><span id="inner"></span></div>')
	const prevWindow = globalThis.window
	const prevDocument = globalThis.document
	const prevElement = globalThis.Element
	globalThis.window = dom.window
	globalThis.document = dom.window.document
	globalThis.Element = dom.window.Element
	try {
		const dnd = await import(await bundle(join(surfaceDir('conversation'), 'browser/ideMimeDnd.ts')))
		assert.equal(dnd.IDE_DND_MIME.EDITORS, 'CodeEditors')
		const calls = []
		const api = {
			addFileReference: (req) => { calls.push(req); return true },
			getAttachBlocker: () => null,
			queueAttach: () => false,
			request: async () => ({ ok: true, value: { kind: 'file' } }),
		}
		const dispose = dnd.installIdeMimeDropAdapter(api)
		const target = dom.window.document.querySelector('[data-composer-input]')
		assert.equal(dnd.isComposerDropTarget(target), true, 'composer target recognized')
		const dataTransfer = {
			types: ['CodeFiles'],
			getData(type) {
				if (type === 'CodeFiles') return JSON.stringify(['D:/ws/a.ts'])
				if (type === 'application/vnd.dsh-ide.resource-kinds') return JSON.stringify([{ path: 'D:/ws/a.ts', kind: 'file' }])
				return ''
			},
		}
		const drop = new dom.window.Event('drop', { bubbles: true, cancelable: true })
		Object.defineProperty(drop, 'dataTransfer', { value: dataTransfer })
		target.dispatchEvent(drop)
		await new Promise((r) => setTimeout(r, 20))
		assert.equal(calls.length, 1, 'drop produces one addFileReference')
		assert.equal(calls[0].path, 'D:/ws/a.ts')
		dispose()
		target.dispatchEvent(drop)
		await new Promise((r) => setTimeout(r, 20))
		assert.equal(calls.length, 1, 'disposed adapter no longer handles drops')
	} finally {
		globalThis.window = prevWindow
		globalThis.document = prevDocument
		globalThis.Element = prevElement
	}

	// 5) Migrated composer DOM helpers keep the mention/path contract.
	const domHelpers = await import(await bundle(join(surfaceDir('conversation'), 'browser/composerDom.ts')))
	assert.equal(domHelpers.withMentionLineFragment('@a.ts', 3, 5), '@a.ts#L3-L5')
	assert.equal(domHelpers.formatFileMention('D:/ws/a b.ts', 'file'), '@"D:/ws/a b.ts"')
	assert.equal(domHelpers.formatFileMention('D:/ws/dir', 'folder'), '@D:/ws/dir/')
	assert.equal(domHelpers.formatFileMention('D:/ws/my dir', 'folder'), '@"D:/ws/my dir/')
	assert.equal(domHelpers.resolveMentionPath('src/x.ts', 'D:/ws'), 'D:/ws/src/x.ts')
	assert.equal(domHelpers.pathBasename('D:/ws/x.ts'), 'x.ts')

	// 6) Settings UI canonical home + build-time embedding (single source of truth).
	const settingsUi = readFileSync(join(surfaceDir('settings'), 'browser/settingsSectionUi.ts'), 'utf8')
	assert.match(settingsUi, /export function DshIdeSettingsSection\(/, 'settings section UI lives in Workbench settings')
	assert.match(settingsUi, /export function DshEditorAiSettingsRow\(/, 'Editor AI settings row lives in Workbench settings')
	assert.match(settingsUi, /export function DshStartupWindowRow\(/, 'startup row lives in Workbench settings')
	const buildScript = readFileSync(join(repoRoot, 'packages/host/scripts/build-catalog-client.mjs'), 'utf8')
	assert.match(buildScript, /packages\/workbench\/src\/vs\/dsh\/surfaces\/settings\/browser\/settingsSectionUi\.ts/, 'catalog build embeds settings UI from Workbench')
	assert.match(buildScript, /packages\/workbench\/src\/vs\/dsh\/surfaces\/conversation\/browser\/composerDom\.ts/, 'catalog build embeds composer DOM helpers from Workbench')
	assert.match(buildScript, /packages\/workbench\/src\/vs\/dsh\/surfaces\/conversation\/browser\/ideMimeDnd\.ts/, 'catalog build embeds DnD adapter from Workbench')
	assert.match(buildScript, /verifyCatalogRoutes\(\)/, 'catalog build reconciles route literals against the C1 table')

	// 7) Host catalog shells no longer duplicate the moved implementations.
	const part30 = readFileSync(join(repoRoot, 'packages/host/catalog/src/30-catalog-ui.ts'), 'utf8')
	const part40 = readFileSync(join(repoRoot, 'packages/host/catalog/src/40-composer.ts'), 'utf8')
	const part50 = readFileSync(join(repoRoot, 'packages/host/catalog/src/50-face-dnd.ts'), 'utf8')
	assert.ok(!/function DshIdeSettingsSection\(/.test(part30), '30 shell does not duplicate settings UI')
	assert.ok(!/function visibleComposer\(/.test(part40), '40 shell does not duplicate composer DOM')
	assert.ok(!/function installIdeMimeDropAdapter\(/.test(part50), '50 shell does not duplicate DnD adapter')

	// 8) Workbench nls mirror stays key-identical with the Host catalog copy (M5 10-i18n).
	const hostI18n = readFileSync(join(repoRoot, 'packages/host/catalog/src/10-i18n.ts'), 'utf8')
	const mirror = readFileSync(join(surfaceDir('settings'), 'browser/dshIdeNls.ts'), 'utf8')
	const keysOf = (text) => [...text.matchAll(/^\t\t([a-zA-Z0-9_]+): '/gm)].map((m) => m[1])
	const hostKeys = keysOf(hostI18n)
	const mirrorKeys = keysOf(mirror)
	assert.ok(hostKeys.length > 20, 'host i18n keys parsed')
	assert.deepEqual(mirrorKeys, hostKeys, 'workbench nls mirror has zh+en keys identical to Host catalog')

	console.log('OK wave3 surface lifecycle + migrated modules: 4 surfaces, DnD install/dispose, composer helpers, build embedding, route reconciliation')
} finally {
	for (const dir of tempDirs) {
		try { rmSync(dir, { recursive: true, force: true }) } catch { /* ignore */ }
	}
}
