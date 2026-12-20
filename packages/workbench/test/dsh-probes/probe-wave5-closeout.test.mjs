#!/usr/bin/env node
/**
 * Wave-5 closeout probe: DEF-29 (settings reveal) + DEF-33 (ideBridge receipt/banner)
 * + DEF-32 (drop extraction dedupe / mutual exclusion / folder kind) at runtime.
 *
 * Executes the real TypeScript sources with esbuild; ideBridge runs against a
 * minimal DOM stub (no jsdom dependency), drop extraction against a fake
 * DataTransfer. Offline only.
 */
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const repo = join(here, '..', '..', '..', '..')
const require = createRequire(join(repo, 'package.json'))
const esbuild = require('esbuild')

const tempDirs = []
async function bundle(entry) {
	const dir = mkdtempSync(join(tmpdir(), 'dsh-w5-closeout-'))
	tempDirs.push(dir)
	const result = await esbuild.build({ entryPoints: [entry], bundle: true, platform: 'neutral', format: 'esm', write: false, logLevel: 'silent' })
	const file = join(dir, 'entry.mjs')
	writeFileSync(file, result.outputFiles[0].text)
	return pathToFileURL(file).href
}

// ---- minimal DOM stub for ideBridge.showCommandFailure ----------------------
class FakeElement {
	constructor(tag) {
		this.tagName = String(tag).toUpperCase()
		this.children = []
		this.attributes = {}
		this.style = { cssText: '' }
		this.textContent = ''
	}
	setAttribute(name, value) { this.attributes[name] = String(value) }
	getAttribute(name) { return this.attributes[name] }
	appendChild(child) { this.children.push(child); child.parent = this; return child }
	remove() { if (this.parent) this.parent.children = this.parent.children.filter(c => c !== this) }
	querySelector(selector) {
		const attr = selector.match(/^\[([^\]]+)\]$/)?.[1]
		const walk = (node) => {
			for (const child of node.children) {
				if (attr && child.attributes[attr] !== undefined) return child
				const hit = walk(child)
				if (hit) return hit
			}
			return null
		}
		return walk(this)
	}
}
globalThis.HTMLElement = FakeElement
function makeElement(tag) { return new FakeElement(tag) }

const body = makeElement('body')
const fakeDocument = {
	body,
	createElement: makeElement,
	querySelector(selector) { return body.querySelector(selector) },
}
globalThis.document = fakeDocument

try {
	// ===== DEF-33: ideBridge outcome + failure banner ==========================
	const bridge = await import(await bundle(join(repo, 'dsh/client/ui-primitives/src/client/ideBridge.ts')))

	// 1. A working request needs only `__DSH_IDE__.request`; the theme bridge is
	//    NOT required (the old isDshIdeShell gate turned commands into no-ops).
	delete globalThis.__DSH_IDE_THEME__
	let calls = 0
	globalThis.__DSH_IDE__ = { request: async () => { calls++; return { ok: true, value: { opened: true } } } }
	const okResult = await bridge.openIdeFile('D:/ws/a.ts', { line: 3 })
	assert.equal(calls, 1, 'openIdeFile dispatches without a theme bridge')
	assert.equal(okResult.ok, true, 'success is a real receipt')
	assert.equal(body.children.length, 0, 'no banner on success')

	// 2. A bridge failure returns the server code/message and shows one banner
	//    in the themed floating root (never document.body when a root exists).
	const floating = makeElement('div')
	globalThis.__DSH_IDE_THEME__ = { getFloatingPortalRoot: () => floating }
	globalThis.__DSH_IDE__ = { request: async () => ({ ok: false, error: { code: 'handler-threw', message: 'open failed: ENOENT' } }) }
	const failResult = await bridge.openIdeFile('D:/ws/missing.ts')
	assert.equal(failResult.ok, false)
	assert.equal(failResult.code, 'handler-threw', 'error code carried')
	assert.match(failResult.error, /ENOENT/, 'error message carried')
	const banner = floating.querySelector('[data-dsh-ide-command-failure]')
	assert.ok(banner, 'failed open shows a failure banner in the floating root')
	assert.equal(banner.attributes.role, 'alert', 'banner is an alert')
	assert.match(banner.textContent, /ENOENT/, 'banner names the failure')
	assert.equal(body.children.length, 0, 'banner does not mount on bare body under IDE theme')

	// 3. Throwing bridge → surface-unavailable, still a receipt (never unhandled).
	globalThis.__DSH_IDE__ = { request: async () => { throw new Error('bus down') } }
	const thrown = await bridge.openIdeFile('D:/ws/a.ts')
	assert.equal(thrown.ok, false)
	assert.equal(thrown.code, 'surface-unavailable', 'throwing bridge maps to surface-unavailable')
	assert.match(thrown.error, /bus down/)

	// 4. Missing bridge → surface-unavailable.
	delete globalThis.__DSH_IDE__
	const missing = await bridge.openIdeFile('D:/ws/a.ts')
	assert.equal(missing.ok, false)
	assert.equal(missing.code, 'surface-unavailable', 'missing bridge is surface-unavailable')
	delete globalThis.__DSH_IDE_THEME__

	// 5. Shipped lib carries the same receipt + banner code.
	const lib = readFileSync(join(repo, 'dsh/client/ui-primitives/lib/client.js'), 'utf8')
	assert.ok(lib.includes('data-dsh-ide-command-failure'), 'shipped ui-primitives lib carries the failure banner')
	assert.ok(lib.includes('reportFailures'), 'shipped lib carries the failure-report wrapper')

	// ===== DEF-29: settings reveal ============================================
	const settingsContribution = readFileSync(join(repo, 'packages/workbench/src/vs/workbench/contrib/dsh/browser/hosts/dshSettings.contribution.ts'), 'utf8')
	assert.match(settingsContribution, /const existing = this\.editorService\.editors\.find\(editor => editor instanceof DshSettingsEditorInput\)/, 'DEF-29: existing settings input is located')
	assert.match(settingsContribution, /this\.editorService\.openEditor\(existing \?\? DshSettingsEditorInput\.getOrCreate\(\), \{[\s\S]{0,120}?activation: EditorActivation\.ACTIVATE/, 'DEF-29: existing settings tab is revealed/activated instead of skipped')
	assert.match(settingsContribution, /import \{ EditorActivation \} from '.*platform\/editor\/common\/editor\.js'/, 'DEF-29: EditorActivation imported')
	const settingsEditor = readFileSync(join(repo, 'packages/workbench/src/vs/workbench/contrib/dsh/browser/hosts/dshSettingsEditor.ts'), 'utf8')
	assert.match(settingsEditor, /this\.stopHosting\(true\)/, 'DEF-29: hide still releases the portal host')
	assert.match(settingsEditor, /this\.closingFromEditor = false;/, 'DEF-29: reveal resets the closing mark')

	// ===== DEF-32: drop extraction (real source) ================================
	const dnd = await import(await bundle(join(repo, 'packages/workbench/src/vs/dsh/surfaces/conversation/browser/ideMimeDnd.ts')))
	const codeEditors = JSON.stringify([{ resource: { scheme: 'file', path: '/ws/a.ts' }, options: { selection: { startLineNumber: 2, endLineNumber: 4 } } }])
	const resourceUrls = JSON.stringify(['file:///ws/a.ts'])
	const kinds = JSON.stringify([{ path: '/ws/a.ts', kind: 'file' }])
	const both = {
		getData(type) {
			if (type === dnd.IDE_DND_MIME.EDITORS) return codeEditors
			if (type === dnd.IDE_DND_MIME.RESOURCES) return resourceUrls
			if (type === dnd.IDE_DND_MIME.RESOURCE_KINDS) return kinds
			return ''
		},
	}
	const refsBoth = await dnd.extractIdeDropReferences(both)
	assert.equal(refsBoth.length, 1, 'DEF-22: CodeEditors + ResourceURLs for one path yields ONE reference')
	assert.equal(refsBoth[0].lineStart, 2, 'DEF-22: editors payload (with range) wins over bare ResourceURLs')
	assert.equal(refsBoth[0].lineEnd, 4)

	// ResourceURLs alone still decodes; folder kind from the published kinds map wins.
	const folderKinds = JSON.stringify([{ path: '/ws/dir', kind: 'folder' }])
	const folderOnly = {
		getData(type) {
			if (type === dnd.IDE_DND_MIME.RESOURCES) return JSON.stringify(['file:///ws/dir'])
			if (type === dnd.IDE_DND_MIME.RESOURCE_KINDS) return folderKinds
			return ''
		},
	}
	const refsFolder = await dnd.extractIdeDropReferences(folderOnly)
	assert.equal(refsFolder.length, 1, 'ResourceURLs-only yields one reference')
	assert.equal(refsFolder[0].kind, 'folder', 'DEF-23: published folder kind survives a file: URI (no trailing slash)')

	// Duplicate entries in CodeFiles collapse by path.
	const dupCodeFiles = {
		getData(type) {
			if (type === dnd.IDE_DND_MIME.CODE_FILES) return JSON.stringify(['D:/ws/x.ts', 'D:/ws/x.ts'])
			if (type === dnd.IDE_DND_MIME.RESOURCE_KINDS) return JSON.stringify([{ path: 'D:/ws/x.ts', kind: 'file' }])
			return ''
		},
	}
	const refsDup = await dnd.extractIdeDropReferences(dupCodeFiles)
	assert.equal(refsDup.length, 1, 'DEF-22: duplicate paths collapse to one reference')

	// Missing CodeEditors but ResourceURLs present → resources path still used.
	const noEditors = {
		getData(type) {
			if (type === dnd.IDE_DND_MIME.EDITORS) return ''
			if (type === dnd.IDE_DND_MIME.RESOURCES) return resourceUrls
			return ''
		},
	}
	const refsNoEditors = await dnd.extractIdeDropReferences(noEditors)
	assert.equal(refsNoEditors.length, 1, 'ResourceURLs path works when CodeEditors is empty')

	// Catalog embedded copy carries the same dedupe/kind logic.
	const catalog = readFileSync(join(repo, 'packages/host/catalog/client.js'), 'utf8')
	assert.match(catalog, /if \(seen\.has\(ref\.path\)\) return/, 'built catalog dedupes by path')
	assert.match(catalog, /const published = resourceKinds\.get\(/, 'built catalog applies published kind')

	console.log('OK wave5 closeout: DEF-33 real receipts + failure banner; DEF-29 existing settings tab revealed; DEF-32 dedupe/folder kind runtime')
} finally {
	delete globalThis.__DSH_IDE__
	delete globalThis.__DSH_IDE_THEME__
	delete globalThis.document
	delete globalThis.HTMLElement
	for (const dir of tempDirs) {
		try { rmSync(dir, { recursive: true, force: true }) } catch { /* ignore */ }
	}
}
