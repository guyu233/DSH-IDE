/**
 * Static + runtime depth checks for IDE→DSH attach (chips / ensureAttachReady / absolute mentions).
 * Complements probe-client-runtime: proves the catalog source contains the root APIs, not just menus.
 */
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import vm from 'node:vm'

const { pluginRoot: root } = await import(new URL('../../../../scripts/_paths.mjs', import.meta.url).href)
const clientPath = path.join(root, 'catalog', 'client.js')
const { repoRoot } = await import(new URL('../../../../scripts/_paths.mjs', import.meta.url).href)
const source = fs.readFileSync(clientPath, 'utf8')

assert.match(source, /function ensureAttachReady\(/)
assert.match(source, /function ensureEditableSession\(/)
assert.match(source, /function resolveMentionPath\(/)
assert.match(source, /ensureAttachReady\(/)
assert.match(source, /uiWorkspace/)
assert.match(source, /openWorkspace/)
assert.match(source, /addFileReference/)
assert.match(source, /withMentionLineFragment/)
assert.match(source, /attachSelection/)
assert.match(source, /getAttachBlocker|attachBlocker/)
assert.match(source, /canInsertReferences\(\)/, 'ensureAttachReady must require real canInsertReferences')
assert.match(source, /acceptPartialOnAbort/)
assert.match(source, /insertQuote/)
assert.match(source, /canAttachReferences/)
assert.match(source, /getEditorContext/)
assert.match(source, /dsh\.ide\.getEditorContext/, 'W3: editor context query goes over the bridge bus command')
assert.match(source, /request\.onDelta\(text\)/, 'onDelta must pass accumulated text, not raw delta')

// No degradation lane: openWorkspace is the only cold-start path (AGENTS.md).
// Empty IDE (no folders[0]): must not adopt Host registry items[0].
{
	const start = source.indexOf('async function ensureEditableSession')
	assert.ok(start >= 0)
	const end = source.indexOf('\nfunction readComposerPhase', start)
	const block = source.slice(start, end > start ? end : undefined)
	assert.match(block, /openWorkspace/)
	assert.match(block, /if\s*\(\s*!want\s*\)\s*return\s+false/, 'empty folders[0] must refuse ensureEditableSession')
	assert.doesNotMatch(block, /sessions\?\.create|sessions\.create/, 'must not create a second session lane')
	assert.doesNotMatch(block, /Fallback:\s*create a session/)
}
{
	const start = source.indexOf('function pickWorkspaceForIde')
	assert.ok(start >= 0)
	const end = source.indexOf('\n/**\n * Reveal an editable', start)
	const block = source.slice(start, end > start ? end : start + 800)
	assert.doesNotMatch(block, /return items\[0\]/, 'pickWorkspaceForIde must not fall back to Host items[0]')
}
assert.match(source, /detail:\s*\{\s*path:\s*null\s*\}/, 'setWorkspace must be able to clear identity')
{
	const surfaceSrc = fs.readFileSync(
		path.join(repoRoot, 'packages', 'workbench', 'src', 'vs', 'workbench', 'services', 'dshSurface', 'electron-browser', 'dshSurfaceService.ts'),
		'utf8',
	)
	assert.match(surfaceSrc, /setWorkspace\(''\)/, 'pushWorkspace clears bridge when no folders[0]')
	assert.match(
		surfaceSrc,
		/folders\[0\] === undefined/,
		'warmAttachReady must skip when workbench has no folder',
	)
}
{
	const navSrc = fs.readFileSync(
		path.join(repoRoot, 'dsh', 'client', 'ui-workspace', 'src', 'client', 'navigation.ts'),
		'utf8',
	)
	assert.match(navSrc, /ideBlocksHostRestore/, 'IDE empty window must block Host last-used restore')
}
assert.doesNotMatch(
	source,
	/return typeof finalInput\.addReferences === 'function'/,
	'ensureAttachReady must not treat addReferences existence as ready',
)
assert.doesNotMatch(
	source,
	/return typeof input\.addReferences === 'function' \|\| typeof input\.insertQuote === 'function'/,
	'canAttachReferences must not soft-pass on method existence',
)
assert.doesNotMatch(
	source,
	/typeof input\.canInsertReferences !== 'function' \|\| input\.canInsertReferences\(\)/,
	'ensureAttachReady loop must not soft-pass when canInsertReferences is missing',
)
assert.match(source, /function resolveEditorAiRoute\(/, 'complete must resolve via editor-ai slots')
assert.match(source, /listProviders\s*\(/, 'settings/default resolve may list provider catalog')
assert.match(source, /listModels\s*\(/, 'settings/default resolve may list models')
assert.match(source, /EDITOR_AI_ROUTE|\/dsh-ide\/editor-ai/, 'complete reads persisted editor-ai slots')
assert.match(source, /request\?\.kind|normalizeEditorAiKind/, 'complete must accept explicit kind')
assert.doesNotMatch(source, /faceOf\?\.\('modelSelection'\)|projections\?\.faceOf\?\.\('modelSelection'\)/, 'complete must not read session modelSelection')
assert.doesNotMatch(source, /function resolveIdeModelRequired\(/, 'session-required resolve must be gone')


const quotePreview = fs.readFileSync(
	path.join(repoRoot, 'dsh/client/ui-primitives/src/client/QuotePreview.tsx'),
	'utf8',
)
assert.match(quotePreview, /openIdeFile/, 'QuotePreview must open IDE file on activate')
assert.match(quotePreview, /lineRangeFromQuoteSummary|L\(\d\+\)/, 'QuotePreview must parse line range from summary')
assert.match(quotePreview, /isDshIdeShell/, 'Quote open-back is IDE-shell gated')

const fileRef = fs.readFileSync(
	path.join(repoRoot, 'dsh/client/ui-reference/src/client/FileReference.tsx'),
	'utf8',
)
assert.match(fileRef, /lineRangeFromMention/, 'sent FileReference must prefer #L mention lines')
assert.match(fileRef, /lineRangeFromChipLabel/, 'sent FileReference must parse chip label lines')
assert.match(fileRef, /openFile\(path,\s*range\)/, 'sent FileReference must pass line range into openFile')

const userTextRules = fs.readFileSync(
	path.join(repoRoot, 'dsh/client/ui-reference/src/client/user-text-rules.ts'),
	'utf8',
)
assert.match(userTextRules, /export function lineRangeFromMention/, 'mention grammar carries #L open-back')
assert.match(userTextRules, /export function lineRangeFromChipLabel/, 'label (L) fallback shared')
assert.match(userTextRules, /#L/, 'mentionPath strips #L fragment from filesystem path')

const refIndex = fs.readFileSync(
	path.join(repoRoot, 'dsh/client/ui-reference/src/client/index.ts'),
	'utf8',
)
assert.match(refIndex, /lineRangeFromMention/, 'composer openReference prefers #L mention')
assert.match(refIndex, /lineRangeFromChipLabel/, 'composer openReference falls back to chip label')
assert.match(refIndex, /endLine/, 'openIdeFile path must carry endLine for ranges')

const tabSrc = fs.readFileSync(
	path.join(repoRoot, 'packages/workbench/src/vs/workbench/contrib/dsh/browser/ai/dshInlineCompletions.contribution.ts'),
	'utf8',
)
assert.match(tabSrc, /acceptPartialOnAbort/, 'Tab settles early via partial-on-abort')
assert.match(tabSrc, /CancellationTokenSource/, 'Tab early settle cancels the stream token')
assert.match(tabSrc, /getVersionId\(\) !== versionId/, 'Tab version gate survives streaming')

const surfaceSrc = fs.readFileSync(
	path.join(repoRoot, 'packages/workbench/src/vs/workbench/services/dshSurface/electron-browser/dshSurfaceService.ts'),
	'utf8',
)
assert.match(surfaceSrc, /warmAttachReady/, 'Surface Ready warms ensureAttachReady')

const composeSrc = fs.readFileSync(
	path.join(repoRoot, 'packages/workbench/src/vs/workbench/contrib/dsh/browser/commands/dshCompose.ts'),
	'utf8',
)
assert.match(composeSrc, /attachSelection/, 'IDE selection attach prefers atomic Host API')

const openHandlers = fs.readFileSync(
	path.join(repoRoot, 'packages/workbench/src/vs/workbench/contrib/dsh/browser/capabilities/dshCapabilityHandlers.ts'),
	'utf8',
)
assert.match(openHandlers, /endLine/, 'ide.openFile must accept endLine')

const toggleChat = fs.readFileSync(
	path.join(repoRoot, 'packages/workbench/src/vs/workbench/contrib/dsh/browser/keybindings/dshToggleChat.ts'),
	'utf8',
)
assert.match(toggleChat, /facts\.empty/, 'toggle-when-open must inspect selection')
assert.match(toggleChat, /attachSelectionIntoDsh/, 'toggle-when-open with selection attaches')

const workspaceBrowser = fs.readFileSync(
	path.join(repoRoot, 'dsh/client/ui-workspace/src/client/rows/WorkspaceBrowser.tsx'),
	'utf8',
)
assert.match(workspaceBrowser, /ideScopePending|scopedSessionIds/, 'IDE session membership must be scoped')
assert.match(workspaceBrowser, /isDshIdeShell/, 'empty-flash gate uses isDshIdeShell')

// Runtime: relative path + workspace root → absolute @mention (Desktop-aligned).
await (async () => {
	const ModuleLoader = {
		load(entry) {
			this._last = entry
		},
	}
	const sandbox = {
		window: {
			__ModuleLoader__: ModuleLoader,
			dispatchEvent() {},
			addEventListener() {},
			removeEventListener() {},
		},
		document: {
			querySelector() { return null },
			execCommand() { return false },
			createElement() { return { style: {}, appendChild() {}, addEventListener() {} } },
			body: { appendChild() {} },
			addEventListener() {},
			removeEventListener() {},
		},
		CustomEvent: class CustomEvent {
			constructor(type, init) { this.type = type; this.detail = init?.detail }
		},
		HTMLElement: class {},
		InputEvent: class {},
		Node: class {},
		Element: class {},
		AbortController,
		AbortSignal,
		setTimeout,
		clearTimeout,
		console,
		fetch: async () => { throw new Error('fetch must not run') },
	}
	sandbox.globalThis = sandbox
	vm.runInNewContext(source, sandbox, { filename: clientPath })
	const React = {
		createElement() { return {} },
		useState() { return [false, () => {}] },
		useEffect() {},
		useRef() { return { current: null } },
		useCallback(fn) { return fn },
	}
	const plugin = ModuleLoader._last.factory((id) => {
		if (id === 'react') return React
		throw new Error(id)
	})
	const inserted = []
	const ctx = {
		effect(factory) {
			const d = factory()
			return typeof d === 'function' ? d : () => {}
		},
		inject() {},
		locale: { register() { return () => {} }, bind() { return (k) => k } },
		contextMenus: { register() { return () => {} }, notify() {} },
		slots: { inject(_n, cb) { cb(); return () => {} }, register() { return () => {} }, entriesOfSlot() { return [] }, subscribe() { return () => {} } },
		sessions: {
			list: { getSnapshot: () => ({ byId: { s1: { retainedBy: { mainView: 1 } } } }) },
			binding: () => ({ sessionId: 's1', ctx: {} }),
			create: async () => 's2',
		},
		workspaces: {
			list: { getSnapshot: () => ({ items: [{ workspaceId: 'w1', path: 'D:/repo', sessionIds: ['s1'] }] }) },
			create: async () => ({}),
		},
		uiWorkspace: { openWorkspace: async () => {}, openSession() {} },
		conversation: {
			input: {
				for: () => ({
					canInsertReferences: () => true,
					addReferences: (refs) => { inserted.push(...refs); return true },
					insertQuote: () => true,
					state: { getSnapshot: () => ({ phase: 'plain' }) },
					focus() {},
				}),
			},
		},
		llm: { listProviders: () => [], stream: async function* () {} },
	}
	plugin.apply(ctx)
	const api = sandbox.window.__DSH_IDE__
	assert.equal(await api.ensureAttachReady({ timeoutMs: 100 }), true)
	api.setWorkspace('D:/repo')
	assert.equal(api.addFileReference({ path: 'src/a.ts', lineStart: 2, lineEnd: 4 }), true)
	assert.equal(inserted.at(-1).ref, '@D:/repo/src/a.ts#L2-L4')
	assert.equal(inserted.at(-1).label, 'a.ts (2-4)')
	assert.equal(api.insertQuote('hello', { label: 'a.ts (2-4)', title: 'D:/repo/src/a.ts', body: 'hello' }), true)
	inserted.length = 0
	assert.equal(api.attachSelection({
		path: 'src/b.ts',
		lineStart: 9,
		lineEnd: 9,
		text: 'const x = 1',
		summary: { label: 'b.ts (9)', title: 'D:/repo/src/b.ts', body: 'const x = 1' },
	}), true)
	assert.equal(inserted.at(-1).ref, '@D:/repo/src/b.ts#L9')
	assert.equal(api.getAttachBlocker(), null, 'plain phase leaves no attach blocker')
})()

// G5: claimed / busy must refuse atomic attachSelection (not silent empty composer).
await (async () => {
	const ModuleLoader = {
		load(entry) {
			this._last = entry
		},
	}
	const sandbox = {
		window: {
			__ModuleLoader__: ModuleLoader,
			dispatchEvent() {},
			addEventListener() {},
			removeEventListener() {},
		},
		document: {
			querySelector() { return null },
			execCommand() { return false },
			createElement() { return { style: {}, appendChild() {}, addEventListener() {} } },
			body: { appendChild() {} },
			addEventListener() {},
			removeEventListener() {},
		},
		CustomEvent: class CustomEvent {
			constructor(type, init) { this.type = type; this.detail = init?.detail }
		},
		HTMLElement: class {},
		InputEvent: class {},
		Node: class {},
		Element: class {},
		AbortController,
		AbortSignal,
		setTimeout,
		clearTimeout,
		console,
		fetch: async () => { throw new Error('fetch must not run') },
	}
	sandbox.globalThis = sandbox
	vm.runInNewContext(source, sandbox, { filename: clientPath })
	const React = {
		createElement() { return {} },
		useState() { return [false, () => {}] },
		useEffect() {},
		useRef() { return { current: null } },
		useCallback(fn) { return fn },
	}
	const plugin = ModuleLoader._last.factory((id) => {
		if (id === 'react') return React
		throw new Error(id)
	})

	function applyWithPhase(phase) {
		const inserted = []
		const quotes = []
		const ctx = {
			effect(factory) {
				const d = factory()
				return typeof d === 'function' ? d : () => {}
			},
			inject() {},
			locale: { register() { return () => {} }, bind() { return (k) => k } },
			contextMenus: { register() { return () => {} }, notify() {} },
			slots: { inject(_n, cb) { cb(); return () => {} }, register() { return () => {} }, entriesOfSlot() { return [] }, subscribe() { return () => {} } },
			sessions: {
				list: { getSnapshot: () => ({ byId: { s1: { retainedBy: { mainView: 1 } } } }) },
				binding: () => ({ sessionId: 's1', ctx: {} }),
				create: async () => 's2',
			},
			workspaces: {
				list: { getSnapshot: () => ({ items: [{ workspaceId: 'w1', path: 'D:/repo', sessionIds: ['s1'] }] }) },
				create: async () => ({}),
			},
			uiWorkspace: { openWorkspace: async () => {}, openSession() {} },
			conversation: {
				input: {
					for: () => ({
						canInsertReferences: () => phase === 'plain' || phase === 'claimed',
						addReferences: (refs) => { inserted.push(...refs); return true },
						insertQuote: (body) => { quotes.push(body); return true },
						state: { getSnapshot: () => ({ phase }) },
						focus() {},
					}),
				},
			},
			llm: { listProviders: () => [], stream: async function* () {} },
		}
		plugin.apply(ctx)
		sandbox.window.__DSH_IDE__.setWorkspace('D:/repo')
		return { api: sandbox.window.__DSH_IDE__, inserted, quotes }
	}

	{
		const { api, inserted, quotes } = applyWithPhase('sending')
		assert.equal(api.getAttachBlocker(), 'busy', 'sending phase reports busy')
		assert.equal(api.attachSelection({
			path: 'src/c.ts',
			lineStart: 1,
			lineEnd: 1,
			text: 'x',
			summary: { label: 'c.ts (1)', title: 'D:/repo/src/c.ts', body: 'x' },
		}), false, 'busy must refuse atomic attachSelection')
		assert.equal(inserted.length, 0, 'busy must not leave a dangling chip')
		assert.equal(quotes.length, 0, 'busy must not insert a quote')
		assert.equal(api.getAttachBlocker(), 'busy')
	}

	{
		const { api, inserted, quotes } = applyWithPhase('claimed')
		assert.equal(api.getAttachBlocker(), 'claimed', 'claimed (/ command) reports claimed')
		assert.equal(api.attachSelection({
			path: 'src/d.ts',
			lineStart: 3,
			lineEnd: 3,
			text: 'y',
			summary: { label: 'd.ts (3)', title: 'D:/repo/src/d.ts', body: 'y' },
		}), false, 'claimed must refuse atomic attachSelection (quotes need plain)')
		assert.equal(inserted.length, 0, 'claimed atomic path must not leave a chip without quote')
		assert.equal(quotes.length, 0)
		assert.equal(api.getAttachBlocker(), 'claimed')
		// Chips alone remain allowed in claimed; only the atomic selection path refuses.
		assert.equal(api.addFileReference({ path: 'src/e.ts', lineStart: 1 }), true)
		assert.equal(inserted.at(-1).ref, '@D:/repo/src/e.ts#L1')
	}
})()

// Chip label + mention #L range parse (same contract as ui-reference).
{
	const lineRangeFromChipLabel = (label) => {
		const match = /\((\d+)(?:-(\d+))?\)\s*$/u.exec(label)
		if (match === null) return undefined
		const line = Number(match[1])
		if (!Number.isSafeInteger(line) || line < 1) return undefined
		const endRaw = match[2] !== undefined ? Number(match[2]) : undefined
		const endLine = endRaw !== undefined && Number.isSafeInteger(endRaw) && endRaw >= line ? endRaw : undefined
		return endLine === undefined || endLine === line ? { line } : { line, endLine }
	}
	const lineRangeFromMention = (mention) => {
		const raw = mention.slice(1).replace(/^"|"$/gu, '')
		const hash = raw.indexOf('#')
		if (hash < 0) return undefined
		const match = /^L(\d+)(?:-L(\d+))?$/iu.exec(raw.slice(hash + 1))
		if (match === null) return undefined
		const line = Number(match[1])
		if (!Number.isSafeInteger(line) || line < 1) return undefined
		const endRaw = match[2] !== undefined ? Number(match[2]) : undefined
		const endLine = endRaw !== undefined && Number.isSafeInteger(endRaw) && endRaw >= line ? endRaw : undefined
		return endLine === undefined || endLine === line ? { line } : { line, endLine }
	}
	assert.deepEqual(lineRangeFromChipLabel('a.ts (2-4)'), { line: 2, endLine: 4 })
	assert.deepEqual(lineRangeFromChipLabel('a.ts (12)'), { line: 12 })
	assert.equal(lineRangeFromChipLabel('a.ts'), undefined)
	assert.deepEqual(lineRangeFromMention('@D:/repo/a.ts#L2-L4'), { line: 2, endLine: 4 })
	assert.deepEqual(lineRangeFromMention('@D:/repo/a.ts#L12'), { line: 12 })
	assert.equal(lineRangeFromMention('@D:/repo/a.ts'), undefined)
}

console.log('OK attach depth: ensureAttachReady + #L mention + atomic attach + open-back + G5 busy/claimed')
