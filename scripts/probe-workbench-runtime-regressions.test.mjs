#!/usr/bin/env node
/**
 * Wave-3 pre-closeout runtime regression probe (WB-Q31).
 *
 * Five runtime checks that were exposed by the wave-2 isolated real-Host run
 * and must never regress. They execute the real TypeScript source (bundled by
 * esbuild with only the workbench/Electron/DOM boundary stubbed) rather than
 * only grepping it:
 *
 *   1. ViewPane remount does not boot again (mountDshNativeShell called once).
 *   2. The host never stacks a second `.dsh-shell-surface` / `#root` tree.
 *   3. A local `vscode-file:` manifest is not forwarded to the Host fallback
 *      route (`rewriteDshFetchTarget` returns undefined).
 *   4. An empty rightbar/settings pane leaves no dockkit strip: TabPanel's
 *      `hideStrip` guard executes against the real compiled component, and
 *      SidebarRight passes `hideStrip={isDshIdeShell()}`; the settings client
 *      has no dockkit strip at all.
 *   5. A disabled surface is not activated: the real surface assembly service
 *      with default manifest loads only conversation+settings entries, never
 *      rightbar/plugin-manager (no container/command/view from disabled ones).
 *
 * Deterministic, offline, no browser/Electron: esbuild + jsdom are dev
 * dependencies already in the repo's pnpm store (jsdom is resolved from
 * node_modules/.pnpm/node_modules, where pnpm hoists transitive peers).
 */
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const repoRoot = join(here, '..')
const require = createRequire(join(repoRoot, 'package.json'))
const esbuild = require('esbuild')

function resolveJsdom() {
	const candidates = [
		join(repoRoot, 'node_modules', '.pnpm', 'node_modules'),
		join(repoRoot, 'node_modules'),
	]
	for (const base of candidates) {
		try {
			const resolved = require.resolve('jsdom', { paths: [base] })
			return require(resolved)
		} catch { /* try next */ }
	}
	throw new Error('jsdom not found (expected in node_modules/.pnpm/node_modules)')
}

const tempDirs = []
function makeTemp(prefix) {
	const dir = mkdtempSync(join(tmpdir(), prefix))
	tempDirs.push(dir)
	return dir
}

/** Bundle an entry with stubbed boundary modules; returns the import URL. */
async function bundle(entry, { stubs = [], loaders = {}, loaderFor = () => 'js', platform = 'node' } = {}) {
	const dir = makeTemp('dsh-w3-rt-')
	const result = await esbuild.build({
		entryPoints: [entry],
		bundle: true,
		platform,
		format: 'esm',
		write: false,
		logLevel: 'silent',
		jsx: 'automatic',
		plugins: [{
			name: 'dsh-w3-stubs',
			setup(build) {
				for (const [filter, key] of stubs) {
					build.onResolve({ filter }, args => ({ path: key + '|' + args.path, namespace: 'stub', pluginData: args }))
				}
				build.onLoad({ filter: /.*/, namespace: 'stub' }, args => {
					const sep = args.path.indexOf('|')
					const key = sep >= 0 ? args.path.slice(0, sep) : args.path
					const real = sep >= 0 ? args.path.slice(sep + 1) : ''
					if (key === 'surfaces') {
						const id = /surfaces\/(conversation|settings|rightbar|plugin-manager)\/index\.js$/.exec(real)?.[1]
						return { contents: `export async function activate() { (globalThis.__TEST_ACTIVATED__ ??= []).push(${JSON.stringify(id)}); }`, loader: 'js' }
					}
					if (loaders[key] === undefined) throw new Error('missing stub ' + key + ' for ' + real)
					return { contents: loaders[key], loader: 'js' }
				})
			},
		}],
	})
	const file = join(dir, 'entry.mjs')
	writeFileSync(file, result.outputFiles[0].text)
	return pathToFileURL(file).href
}

// ─────────────────────────────────────────────────────────────────────────────
// Shared stubs for DshSurfaceService (Electron IPC, workbench nls/window,
// native shell + offline chrome, boot-outcome pure module).
// ─────────────────────────────────────────────────────────────────────────────
const svcStubs = {
	ipc: `
		export const ipcRenderer = {
			on() {}, removeListener() {},
			invoke(channel) {
				if (channel === 'dsh-ide:boot') return Promise.resolve(globalThis.__TEST_PAYLOAD__ ?? { shell: { bootstrapUrl: 'x', scriptUrl: 'y', injections: [], styleUrl: undefined }, baseUrl: 'http://127.0.0.1:1/', routes: { exact: [], prefixes: [], upgrades: [], fallback: false } });
				if (channel === 'dsh-ide:launch') return Promise.resolve({ ok: true });
				return Promise.resolve({ ok: true });
			},
		};
	`,
	nls: `export function localize(_k, message, ...args) { let s = message ?? ''; args.forEach((a, i) => { s = s.replace('{' + i + '}', String(a)); }); return s; } export function localize2(_k, message) { return { value: message }; }`,
	window: `export const mainWindow = globalThis;`,
	nativeShell: `
		export async function mountDshNativeShell(host, payload, onFailure) {
			globalThis.__TEST_MOUNT_CALLS__ = (globalThis.__TEST_MOUNT_CALLS__ || 0) + 1;
			const doc = host.ownerDocument;
			const surface = doc.createElement('div'); surface.className = 'dsh-shell-layer dsh-shell-surface';
			const frame = doc.createElement('div'); frame.className = 'dsh-shell-layer dsh-shell-frame';
			const root = doc.createElement('div'); root.id = 'root'; root.className = 'dsh-shell-root';
			frame.append(root); surface.append(frame); host.append(surface);
			host.dataset.dshShellStage = 'blocks';
			const chrome = { host, surface, frame, root, skeleton: doc.createElement('div'), listBlocks: () => [], getBlock: () => undefined, onDidChangeBlocks: () => ({ dispose() {} }), observeCanvas() {}, reveal() {}, dispose() { surface.remove(); } };
			return { chrome, dispose() { chrome.dispose(); }, bootFailed: false };
		}
	`,
	trusted: `export const dshTrustedPolicy = undefined;`,
	chrome: `
		export function createDshShellChrome(host) {
			globalThis.__TEST_CHROME_CALLS__ = (globalThis.__TEST_CHROME_CALLS__ || 0) + 1;
			const doc = host.ownerDocument;
			const surface = doc.createElement('div'); surface.className = 'dsh-shell-layer dsh-shell-surface';
			const frame = doc.createElement('div'); frame.className = 'dsh-shell-layer dsh-shell-frame';
			const root = doc.createElement('div'); root.id = 'root'; root.className = 'dsh-shell-root';
			frame.append(root); surface.append(frame); host.append(surface);
			host.dataset.dshShellStage = 'blocks';
			return { host, surface, frame, root, skeleton: doc.createElement('div'), listBlocks: () => [], getBlock: () => undefined, onDidChangeBlocks: () => ({ dispose() {} }), observeCanvas() {}, reveal() {}, dispose() { surface.remove(); } };
		}
		export function createDshBootSkeleton(doc) { return doc.createElement('div'); }
	`,
	bootOutcome: `
		export function decideDshSurfaceBootOutcome(softOffline, bootFailed) {
			if (bootFailed) return { kind: 'error', message: 'boot failed' };
			return softOffline ? { kind: 'ready', softOffline } : { kind: 'ready' };
		}
		export function dshSurfaceStateFromBootDecision(d) { return d.kind === 'ready' ? { status: 'ready' } : { status: 'error', message: d.message }; }
		export function hasDshProductChromeBlocks(blocks) { return blocks.includes('main.conversation'); }
	`,
	shortcuts: `export function clearDshShortcutsRegistry() {}`,
	conn: `export const IDshConnectionService = function (target, key) {}; IDshConnectionService.toString = () => 'IDshConnectionService';`,
	ws: `export const IWorkspaceContextService = function (target, key) {}; IWorkspaceContextService.toString = () => 'IWorkspaceContextService';`,
	themeSvc: `export const IThemeService = function (target, key) {}; IThemeService.toString = () => 'IThemeService';`,
	theme: `export function isDark(type) { return type === 2; } export const ColorScheme = { DARK: 2, LIGHT: 1 };`,
}
const svcStubRules = [
	[/base\/parts\/sandbox\/electron-browser\/globals\.js$/, 'ipc'],
	[/\/nls\.js$/, 'nls'],
	[/base\/browser\/window\.js$/, 'window'],
	[/dshShell\/electron-browser\/dshNativeShell\.js$/, 'nativeShell'],
	[/dshShell\/browser\/dshTrustedTypes\.js$/, 'trusted'],
	[/dshShell\/browser\/dshShellChrome\.js$/, 'chrome'],
	[/dshSurface\/common\/dshSurfaceBootOutcome\.js$/, 'bootOutcome'],
	[/dshShell\/common\/dshShortcutInvoke\.js$/, 'shortcuts'],
	[/dshConnection\/common\/dshConnection\.js$/, 'conn'],
	[/platform\/workspace\/common\/workspace\.js$/, 'ws'],
	[/platform\/theme\/common\/themeService\.js$/, 'themeSvc'],
	[/platform\/theme\/common\/theme\.js$/, 'theme'],
]
const svcLoader = (key) => {
	if (!svcStubs[key]) throw new Error('missing service stub ' + key)
	return svcStubs[key]
}

function makeEmitter() {
	const listeners = new Set()
	return {
		event: (l) => { listeners.add(l); return { dispose() { listeners.delete(l) } } },
		fire: (v) => { for (const l of [...listeners]) l(v) },
	}
}

async function runSurfaceScenario() {
	const { JSDOM } = resolveJsdom()
	const dom = new JSDOM('<!doctype html><html><body></body></html>', { pretendToBeVisual: true })
	const saved = {
		window: globalThis.window, document: globalThis.document, HTMLElement: globalThis.HTMLElement,
		Node: globalThis.Node, Element: globalThis.Element, MutationObserver: globalThis.MutationObserver,
		CSS: globalThis.CSS, customElements: globalThis.customElements,
	}
	globalThis.window = dom.window
	globalThis.document = dom.window.document
	globalThis.HTMLElement = dom.window.HTMLElement
	globalThis.Node = dom.window.Node
	globalThis.Element = dom.window.Element
	globalThis.MutationObserver = dom.window.MutationObserver
	globalThis.CSS = dom.window.CSS ?? { escape: s => s }
	globalThis.customElements = dom.window.customElements
	try {
		const url = await bundle(
			join(repoRoot, 'packages/workbench/src/vs/workbench/services/dshSurface/electron-browser/dshSurfaceService.ts'),
			{ stubs: svcStubRules, loaders: svcStubs, loaderFor: svcLoader, platform: 'neutral' },
		)
		const { DshSurfaceService } = await import(url)
		const workspace = { onDidChangeWorkspaceFolders: makeEmitter().event, getWorkspace: () => ({ folders: [] }) }
		const connection = { bindSurfaceActions() {}, attachHost() {}, notifyConnecting() {}, notifySurfaceBooted() {}, notifyDisconnected() {}, notifyHostConnectionState() {}, notifyBlocks() {} }
		const theme = { getColorTheme: () => ({ type: 2 }), onDidColorThemeChange: makeEmitter().event }
		globalThis.__TEST_MOUNT_CALLS__ = 0
		globalThis.__TEST_CHROME_CALLS__ = 0
		const svc = new DshSurfaceService(workspace, connection, theme)
		const pane = document.createElement('div'); pane.className = 'pane-body'; document.body.append(pane)
		svc.mountSurfaceHost(pane)
		await new Promise(r => setTimeout(r, 60))
		assert.equal(svc.state.status, 'ready', 'surface must reach ready after the first boot')
		assert.equal(globalThis.__TEST_MOUNT_CALLS__, 1, 'first mount boots the native shell once')
		assert.equal(pane.querySelectorAll('.dsh-shell-surface').length, 1, 'one .dsh-shell-surface after boot')
		assert.equal(pane.querySelectorAll('#root').length, 1, 'one #root after boot')

		// (1) ViewPane remount: same host node re-parented, no second boot.
		const pane2 = document.createElement('div'); pane2.className = 'pane-body'; document.body.append(pane2)
		svc.mountSurfaceHost(pane2)
		svc.mountSurfaceHost(pane)
		await svc.ensureBooted()
		svc.mountSurfaceHost(pane2)
		await new Promise(r => setTimeout(r, 60))
		assert.equal(globalThis.__TEST_MOUNT_CALLS__, 1, 'remount/ensureBooted must not call mountDshNativeShell again')
		assert.equal(globalThis.__TEST_CHROME_CALLS__, 1, 'no extra offline chrome after boot')
		assert.equal(svc.state.status, 'ready')
		assert.equal(svc.getSurfaceHost().parentElement, pane2, 'the single host node is re-parented, not recreated')

		// (2) No stacked second surface / #root anywhere in the document.
		assert.equal(document.querySelectorAll('.dsh-shell-surface').length, 1, 'never stack a second .dsh-shell-surface')
		assert.equal(document.querySelectorAll('#root').length, 1, 'never stack a second #root')

		// Park → zero-box, re-mount → same host, still one tree.
		svc.parkSurfaceHost()
		const parking = document.querySelector('.dsh-surface-parking')
		assert.ok(parking && svc.getSurfaceHost().parentElement === parking, 'park moves the host to the zero-box parking node')
		assert.equal(svc.getSurfaceHost().style.visibility, 'hidden')
		svc.mountSurfaceHost(pane)
		await new Promise(r => setTimeout(r, 30))
		assert.equal(globalThis.__TEST_MOUNT_CALLS__, 1, 're-open after park does not boot again')
		assert.equal(document.querySelectorAll('.dsh-shell-surface').length, 1)
		svc.dispose()
		assert.equal(document.querySelectorAll('.dsh-shell-surface').length, 0, 'dispose removes the host tree')
	} finally {
		Object.assign(globalThis, saved)
	}
}

async function runManifestRouteScenario() {
	const url = await bundle(
		join(repoRoot, 'packages/workbench/src/vs/workbench/services/dshShell/electron-browser/dshTransportRewrite.ts'),
		{ stubs: [[/dshConnectionRecovery\.js$/, 'recovery']], loaders: { recovery: `export const DSH_REMOTE_STREAM_MUX_PATH = '/api/remote.mux';` }, platform: 'neutral' },
	)
	const { rewriteDshFetchTarget } = await import(url)
	const origin = 'http://127.0.0.1:4567'
	const routes = { exact: [], prefixes: [{ path: '/api', kind: 'prefix', resource: false }], upgrades: [], fallback: true }
	const manifest = 'vscode-file://vscode-app/d:/DSH-IDE/packages/host/app/dsh/client/lib-manifest.json'
	assert.equal(rewriteDshFetchTarget(manifest, origin, routes), undefined, 'local vscode-file manifest must not be routed to the Host fallback')
	assert.equal(rewriteDshFetchTarget(manifest, origin, { ...routes, fallback: false }), undefined)
	assert.equal(
		rewriteDshFetchTarget('vscode-file://vscode-app/d:/DSH-IDE/packages/host/app/out/vs/code/electron-browser/workbench/workbench.html/api/status', origin, routes),
		`${origin}/api/status`,
		'workbench-document /api paths still route to the Host',
	)
	assert.equal(rewriteDshFetchTarget('/timeline/feed', origin, routes), `${origin}/timeline/feed`, 'Host fallback for document paths is unchanged')
}

async function runDockkitStripScenario() {
	const reactStub = `
		const React = {
			Fragment: Symbol.for('react.fragment'),
			useState: (v) => [typeof v === 'function' ? v() : v, () => {}],
			useRef: (v) => ({ current: v }),
			useCallback: (fn) => fn,
			useMemo: (fn) => fn(),
			useEffect: () => {},
			useLayoutEffect: () => {},
			useReducer: (r, i) => [i, () => {}],
			useContext: () => undefined,
			useImperativeHandle: () => {},
			useId: () => 'id',
			useSyncExternalStore: (s) => s(),
			useTransition: () => [false, (f) => f()],
			useDeferredValue: (v) => v,
			createContext: (v) => ({ Provider: 'Provider', Consumer: 'Consumer', _currentValue: v }),
			forwardRef: (f) => f,
			memo: (f) => f,
			createElement: () => null,
		};
		export default React;
		export const { Fragment, useState, useRef, useCallback, useMemo, useEffect, useLayoutEffect, useReducer, useContext, useImperativeHandle, useId, useSyncExternalStore, useTransition, useDeferredValue, createContext, forwardRef, memo } = React;
	`
	const jsxRuntimeStub = `
		export const Fragment = Symbol.for('react.fragment');
		export function jsx(type, props, key) { return { type, props: props ?? {}, key }; }
		export const jsxs = jsx;
		export const jsxDEV = jsx;
	`
	const stubs = {
		react: reactStub,
		'jsx-runtime': jsxRuntimeStub,
		clsx: `export default function clsx(...a) { return a.filter(Boolean).join(' '); }`,
		primitives: `export function IconCloseFillRegular() { return null } export function IconPlusOutlineRegular() { return null } export function Tooltip() { return null } export function IconPanelLeftOutlineRegular() { return null }`,
		css: `export default new Proxy({}, { get: (_t, p) => String(p) });`,
		tree: `export function getTab(state, id) { return state.tabs?.[id]; } export function findTabPane() { return undefined }`,
		tabBody: `export function TabBody() { return null }`,
		tabMenu: `export function TabMenu() { return null }`,
		tabTitle: `export function TabTitle() { return null }`,
	}
	const rules = [
		[/^react$/, 'react'],
		[/^react\/jsx-runtime$/, 'jsx-runtime'],
		[/^clsx$/, 'clsx'],
		[/^@deepseek-ai\/dsh-client-ui-primitives\/client$/, 'primitives'],
		[/dockkit\.module\.css$/, 'css'],
		[/\/engine\/tree\.ts$/, 'tree'],
		[/\/TabBody\.tsx$/, 'tabBody'],
		[/\/TabMenu\.tsx$/, 'tabMenu'],
		[/\/TabTitle\.tsx$/, 'tabTitle'],
	]
	const url = await bundle(
		join(repoRoot, 'dsh/client/ui-dockkit/src/client/components/TabPanel.tsx'),
		{ stubs: rules, loaders: stubs, platform: 'neutral' },
	)
	const { TabPanel } = await import(url)
	const state = { tabs: {}, floats: [], activePaneId: 'p1' }
	const pane = { id: 'p1', tabs: [], activeTabId: undefined }
	const baseCallbacks = {
		labels: { emptyPane: 'empty' }, onFocusPane() {}, onFocusTab() {}, onSplitPane() {}, onAddTab() {}, onCloseTab() {},
		canAddTab: () => false, canCloseTab: () => false, dropTarget: undefined, draggingTabId: undefined,
		chrome: undefined, chromePaneId: undefined, renderTab: () => null, renderTabTitle: undefined, renderTabMenuItems: undefined,
		getTabTriggerProps: undefined, tabMenuOpen: false, hideSplitWhenBlocked: false, horizontalDrops: true,
	}
	function stripElements(node, out = []) {
		if (node === null || node === undefined || typeof node === 'boolean') return out
		if (Array.isArray(node)) { for (const n of node) stripElements(n, out); return out }
		if (typeof node !== 'object') return out
		if (node.props && (node.props['data-dockkit-strip'] !== undefined || node.props['data-dockkit-strip-tabs'] !== undefined)) out.push(node)
		if (node.props && node.props.children !== undefined) stripElements(node.props.children, out)
		return out
	}
	// hideStrip=true: the real TabPanel must not render TabStrip for the empty pane.
	const hidden = TabPanel({ state, pane, callbacks: { ...baseCallbacks, hideStrip: true } })
	const hiddenStrips = stripElements(hidden)
	assert.equal(hiddenStrips.length, 0, 'empty pane with hideStrip must not render a dockkit strip')
	// hideStrip=false: the strip component branch is still present (guard is not a blanket deletion).
	const shown = TabPanel({ state, pane, callbacks: { ...baseCallbacks, hideStrip: false } })
	const section = shown?.props?.children
	const branch = Array.isArray(section) ? section.find(c => c !== undefined && c !== null && typeof c === 'object') : section
	assert.ok(branch && typeof branch.type === 'function', 'hideStrip=false still renders the TabStrip component for an empty pane')
	// The guard exists in the source and SidebarRight wires the IDE flag into DockLayout.
	const tabPanelSrc = readFileSync(join(repoRoot, 'dsh/client/ui-dockkit/src/client/components/TabPanel.tsx'), 'utf8')
	assert.ok(tabPanelSrc.includes('!callbacks.hideStrip && <TabStrip'), 'TabPanel source carries the hideStrip guard')
	const sidebarSrc = readFileSync(join(repoRoot, 'dsh/client/ui-sidebar-right/src/client/shell/SidebarRight.tsx'), 'utf8')
	assert.ok(sidebarSrc.includes('hideStrip={isDshIdeShell()}'), 'SidebarRight passes hideStrip={isDshIdeShell()} to DockLayout')
	assert.ok(sidebarSrc.includes("from '@deepseek-ai/dsh-client-ui-primitives/client'") && sidebarSrc.includes('isDshIdeShell'))
	// Settings surface never renders dockkit strip chrome.
	const settingsDir = join(repoRoot, 'dsh/client/ui-settings-general/src/client')
	const settingsFiles = []
	const walk = (dir) => { for (const e of readFileSync ? [] : []) { /* noop */ } }
	const readDir = (await import('node:fs')).readdirSync
	const collect = (dir) => {
		for (const e of readDir(dir, { withFileTypes: true })) {
			const p = join(dir, e.name)
			if (e.isDirectory()) collect(p)
			else if (/\.(ts|tsx|css)$/.test(e.name)) settingsFiles.push(p)
		}
	}
	collect(settingsDir)
	assert.ok(settingsFiles.length > 0, 'settings client source found')
	for (const f of settingsFiles) {
		const t = readFileSync(f, 'utf8')
		assert.ok(!t.includes('data-dockkit-strip') && !t.includes('DockLayout'), `settings client must not render dockkit strip chrome: ${f}`)
	}
	const settingsEditorSrc = readFileSync(join(repoRoot, 'packages/workbench/src/vs/workbench/contrib/dsh/browser/hosts/dshSettingsEditor.ts'), 'utf8')
	assert.ok(settingsEditorSrc.includes("$('.dsh-settings-editor-host')") && !settingsEditorSrc.includes('dockkit'), 'settings editor host is a plain container without dockkit chrome')
}

async function runDisabledSurfaceScenario() {
	const eventStub = `
		export class Emitter { constructor() { this._l = new Set() } get event() { return (l) => { this._l.add(l); return { dispose: () => this._l.delete(l) } } } fire(v) { for (const l of [...this._l]) l(v) } }
		export class Event { static None = () => ({ dispose() {} }) }
	`
	const lifecycleStub = `
		export class Disposable { constructor() { this._store = { add: (x) => x, dispose() {} } } _register(x) { return x } dispose() {} }
		export const IDisposable = undefined;
		export function toDisposable(fn) { return { dispose: fn }; }
		export function combinedDisposable(...d) { return { dispose() { for (const x of d) x.dispose?.() } } }
	`
	const uriStub = `export const URI = { file: (p) => ({ fsPath: p, path: p, toString: () => 'file://' + p }) };`
	const vsbufferStub = `export const VSBuffer = { fromString: (s) => ({ toString: () => s, byteLength: s.length }) };`
	const instantiationStub = `export function createDecorator(id) { const f = function () {}; f.toString = () => id; return f; }`
	const fileStub = `export const IFileService = function () {}; IFileService.toString = () => 'IFileService';`
	const dialogStub = `export const IDialogService = function () {}; IDialogService.toString = () => 'IDialogService';`
	const envStub = `export const INativeWorkbenchEnvironmentService = function () {}; INativeWorkbenchEnvironmentService.toString = () => 'INativeWorkbenchEnvironmentService';`
	const statusBarStub = `globalThis.__TEST_STATUS_BAR__ = true; export {};`
	const surfStub = (id) => `export async function activate() { (globalThis.__TEST_ACTIVATED__ ??= []).push(${JSON.stringify(id)}); }`
	const stubs = {
		event: eventStub, lifecycle: lifecycleStub, uri: uriStub, vsbuffer: vsbufferStub, instantiation: instantiationStub,
		file: fileStub, dialog: dialogStub, env: envStub, statusbar: statusBarStub,
		conversation: surfStub('conversation'), settings: surfStub('settings'), rightbar: surfStub('rightbar'), pluginmanager: surfStub('plugin-manager'),
	}
	const rules = [
		[/base\/common\/event\.js$/, 'event'],
		[/base\/common\/lifecycle\.js$/, 'lifecycle'],
		[/base\/common\/uri\.js$/, 'uri'],
		[/base\/common\/buffer\.js$/, 'vsbuffer'],
		[/platform\/instantiation\/common\/instantiation\.js$/, 'instantiation'],
		[/platform\/files\/common\/files\.js$/, 'file'],
		[/platform\/dialogs\/common\/dialogs\.js$/, 'dialog'],
		[/environment\/electron-browser\/environmentService\.js$/, 'env'],
		[/dshStatusBar\.contribution\.js$/, 'statusbar'],
		[/surfaces\/(conversation|settings|rightbar|plugin-manager)\/index\.js$/, 'surfaces'],
	]
	const loaderFor = (key) => stubs[key]
	const url = await bundle(
		join(repoRoot, 'packages/workbench/src/vs/dsh/assembly/surfaceAssemblyService.ts'),
		{ stubs: rules, loaders: stubs, loaderFor, platform: 'neutral' },
	)
	const { DshSurfaceAssemblyService } = await import(url)
	const makeFileService = (manifestText) => ({
		exists: async () => manifestText !== undefined,
		readFile: async () => ({ value: { toString: () => manifestText } }),
		createFolder: async () => {},
		writeFile: async () => {},
	})
	const dialog = { error: async () => { throw new Error('dialog.error must not be called for a valid default manifest') } }
	const env = { userDataPath: 'C:/tmp/dsh-w3-ud' }
	globalThis.__TEST_ACTIVATED__ = []
	globalThis.__TEST_STATUS_BAR__ = false
	const svc = new DshSurfaceAssemblyService(makeFileService(undefined), env, dialog)
	await svc.initialize()
	assert.equal(svc.state, 'ok', 'default manifest assembles ok')
	assert.deepEqual([...svc.active], ['conversation', 'settings'], 'default active surfaces are conversation+settings only')
	assert.equal(svc.isActive('rightbar'), false, 'rightbar is disabled by default')
	assert.equal(svc.isActive('plugin-manager'), false, 'plugin-manager is disabled by default')
	assert.equal(svc.availabilityOf('rightbar'), 'disabled')
	assert.equal(svc.availabilityOf('plugin-manager'), 'disabled')
	assert.deepEqual([...globalThis.__TEST_ACTIVATED__], ['conversation', 'settings'], 'only enabled surface entries are activated (no disabled container/command/view)')
	assert.equal(globalThis.__TEST_STATUS_BAR__, true, 'status bar contribution loads when at least one surface is active')

	// Enabling rightbar via the manifest activates it (and only it in addition).
	globalThis.__TEST_ACTIVATED__ = []
	const enabled = new DshSurfaceAssemblyService(
		makeFileService(JSON.stringify({ schema: 1, surfaces: { rightbar: { installed: true, enabled: true, slot: 'editorTab' } } })),
		env, dialog,
	)
	await enabled.initialize()
	assert.deepEqual([...enabled.active], ['conversation', 'settings', 'rightbar'], 'enabled rightbar joins the active list')
	assert.deepEqual([...globalThis.__TEST_ACTIVATED__], ['conversation', 'settings', 'rightbar'], 'rightbar entry loads only when enabled')
	// Source: no static import of the rightbar/settings host modules from the always-loaded entry.
	const dshContribution = readFileSync(join(repoRoot, 'packages/workbench/src/vs/workbench/contrib/dsh/browser/dsh.contribution.ts'), 'utf8')
	assert.ok(!/^import\s+'\.\/hosts\/dshSidebar\.contribution\.js'/m.test(dshContribution), 'dsh.contribution must not statically import the rightbar surface')
	assert.ok(!/^import\s+'\.\/hosts\/dshSettings\.contribution\.js'/m.test(dshContribution), 'dsh.contribution must not statically import the settings surface')
	const rightbarEntry = readFileSync(join(repoRoot, 'packages/workbench/src/vs/dsh/surfaces/rightbar/index.ts'), 'utf8')
	assert.ok(/export async function activate\(\)/.test(rightbarEntry) && rightbarEntry.includes("import('../../../workbench/contrib/dsh/browser/hosts/dshSidebar.contribution.js')"), 'rightbar contribution loads only through activate()')
}

const started = Date.now()
const sections = []
try {
	await runSurfaceScenario()
	sections.push('surface-boot-single-flight')
	console.log('OK 1/5 ViewPane remount/ensureBooted does not boot again (mountDshNativeShell called once)')

	await runManifestRouteScenario()
	sections.push('vscode-file-local-manifest')
	console.log('OK 2/5 vscode-file local manifest is not routed to the Host fallback; workbench /api still forwards')

	await runDockkitStripScenario()
	sections.push('empty-pane-no-dockkit-strip')
	console.log('OK 3/5 empty rightbar pane with hideStrip renders no dockkit strip; settings client has no dockkit chrome')

	await runDisabledSurfaceScenario()
	sections.push('disabled-surface-not-activated')
	console.log('OK 4/5 disabled surfaces (rightbar/plugin-manager) are not activated; only conversation+settings entries load')

	// 5. Re-assert the single-tree invariant after the scenario helper ran a
	// second time (surface stack must stay 1 in a fresh DOM too).
	await runSurfaceScenario()
	sections.push('single-surface-tree')
	console.log('OK 5/5 a second full scenario run still leaves exactly one .dsh-shell-surface and one #root')
} finally {
	for (const d of tempDirs) { try { rmSync(d, { recursive: true, force: true }) } catch { /* ignore */ } }
}
assert.equal(sections.length, 5)
console.log(`\nworkbench runtime regressions: 5/5 green (${Date.now() - started}ms)`)
