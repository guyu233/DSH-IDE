#!/usr/bin/env node
/**
 * Wave 1 (WB-Q15): theme / keybinding / focus single-authority probe.
 *
 * Static assertions over the real product source (no browser/Electron runtime):
 *
 *   1. Theme: DSH sync subscribes to Workbench `IWorkbenchThemeService`; the DSH
 *      surface service bridges tokens from that theme and publishes them only via
 *      the existing `__DSH_IDE_THEME__` roots channel. No DSH product module
 *      writes a second global theme root on documentElement/body.
 *   2. Keybindings: DSH mappings are registered as Workbench commands / keybinding
 *      rules; the Host ShortcutsService dispatch is fenced to `{status:'pass'}` so
 *      Workbench `IKeybindingService` is the sole global dispatcher; local DSH
 *      input scope keeps priority through the captured `invoke` path.
 *   3. Focus: DSH surfaces are Workbench ViewPane/EditorPane (Workbench part
 *      tracking); DSH focus delegate is the existing `__DSH_IDE__.focus()` bridge
 *      called from Workbench commands; no global focus bypass listener exists in
 *      DSH product modules.
 */
import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

const { repoRoot } = await import(new URL('../../../../scripts/_paths.mjs', import.meta.url).href)
const vs = join(repoRoot, 'packages', 'workbench', 'src', 'vs')
const read = (rel) => {
	const p = join(vs, rel)
	assert.ok(existsSync(p), `missing source file: ${rel}`)
	return readFileSync(p, 'utf8')
}

function walk(dir, acc = []) {
	for (const e of readdirSync(dir, { withFileTypes: true })) {
		const p = join(dir, e.name)
		if (e.isDirectory()) walk(p, acc)
		else if (e.name.endsWith('.ts') && !e.name.endsWith('.d.ts') && !e.name.includes('.test.')) acc.push(p)
	}
	return acc
}
const dshProductFiles = [
	...walk(join(vs, 'dsh')),
	...walk(join(vs, 'workbench', 'contrib', 'dsh')),
	...walk(join(vs, 'workbench', 'services', 'dshSurface')),
	...walk(join(vs, 'workbench', 'services', 'dshShell')),
	...walk(join(vs, 'workbench', 'services', 'dshAccount')),
	...walk(join(vs, 'workbench', 'services', 'dshConnection')),
	...walk(join(vs, 'workbench', 'services', 'dshEditorAi')),
]
assert.ok(dshProductFiles.length > 40, `expected DSH product source set, got ${dshProductFiles.length}`)

// ── 1) Theme: Workbench theme service is the sole source ────────────────────────
const themeSync = read('workbench/contrib/dsh/browser/chrome/dshThemeSync.ts')
assert.ok(themeSync.includes("import { IWorkbenchThemeService, ThemeSettings } from '../../../../services/themes/common/workbenchThemeService.js';"), 'theme sync uses Workbench IWorkbenchThemeService')
assert.ok(themeSync.includes('@IWorkbenchThemeService'), 'theme sync injects Workbench theme service')
assert.ok(themeSync.includes('bridge.setHostPreferenceApplier('), 'theme sync installs the Host preference applier on the bridge')
assert.ok(themeSync.includes('this.themeService.setColorTheme('), 'Host preference writes go through Workbench setColorTheme')
assert.ok(!/document\.documentElement\.style\.setProperty\(['"]--dsw/.test(themeSync), 'theme sync must not write global DSH tokens directly')
assert.ok(!/document\.body\.(style|setAttribute)\(/.test(themeSync), 'theme sync must not theme document.body globally')

const surfaceService = read('workbench/services/dshSurface/electron-browser/dshSurfaceService.ts')
assert.ok(surfaceService.includes('this.themeService.onDidColorThemeChange('), 'DSH surface service subscribes to Workbench theme changes')
assert.ok(surfaceService.includes('createDshThemeBridge('), 'DSH surface service creates the token bridge from the Workbench theme')
assert.ok(surfaceService.includes('installDshThemeBridge(this.themeBridge)'), 'DSH surface service publishes the single theme bridge channel')
assert.ok(surfaceService.includes('clearDshThemeBridge(this.themeBridge)'), 'theme bridge is disposed with the surface service')
assert.ok(!/document\.documentElement\.(classList|setAttribute|style\.setProperty)\(/.test(surfaceService), 'surface service must not create a second global theme root')
assert.ok(!/document\.body\.(classList|setAttribute|style\.setProperty)\(/.test(surfaceService), 'surface service must not theme document.body')

// No DSH product module may create a competing global theme root.
for (const f of dshProductFiles) {
	const text = readFileSync(f, 'utf8')
	const rel = f.slice(vs.length + 1).replace(/\\/g, '/')
	if (rel.includes('/stubs/')) continue
	assert.ok(!/document\.documentElement\.style\.setProperty\(\s*['"]--dsw/.test(text), `${rel} writes global DSH tokens directly`)
	assert.ok(!/document\.body\.setAttribute\(\s*['"]data-theme/.test(text), `${rel} writes a second global theme root`)
}
const themeBridge = read('workbench/services/dshShell/common/dshThemeBridge.ts')
assert.ok(themeBridge.includes("export const DSH_THEME_GLOBAL = '__DSH_IDE_THEME__';"), 'theme tokens are published only through the existing __DSH_IDE_THEME__ channel')

// ── 2) Keybindings: Workbench is the sole global dispatcher ─────────────────────
const productKeys = read('workbench/contrib/dsh/browser/keybindings/dshProductKeybindings.ts')
assert.ok(productKeys.includes('KeybindingsRegistry.registerKeybindingRule('), 'DSH mappings are registered as Workbench keybinding rules')
assert.ok(productKeys.includes('registerAction2('), 'DSH mappings target registered Workbench commands')
assert.ok(productKeys.includes("import { KeybindingWeight, KeybindingsRegistry } from '../../../../../platform/keybinding/common/keybindingsRegistry.js';"), 'DSH uses the Workbench keybinding registry')
for (const id of ['DSH_TOGGLE_CHAT_COMMAND_ID', 'DSH_TOGGLE_SIDEBAR_COMMAND_ID', 'dsh.sendSelection', 'DSH_OPEN_SETTINGS_COMMAND_ID']) {
	assert.ok(productKeys.includes(id), `DSH keybinding mapping must reference ${id}`)
}
// The referenced constants must resolve to the documented command ids.
const toggleChatSource = read('workbench/contrib/dsh/browser/keybindings/dshToggleChat.ts')
assert.ok(toggleChatSource.includes("export const DSH_TOGGLE_CHAT_COMMAND_ID = 'dsh.toggleChat';"), 'dsh.toggleChat command id constant')
assert.ok(toggleChatSource.includes("export const DSH_TOGGLE_SIDEBAR_COMMAND_ID = 'dsh.toggleSidebar';"), 'dsh.toggleSidebar command id constant')
assert.ok(read('workbench/contrib/dsh/browser/hosts/dshSettingsIds.ts').includes("export const DSH_OPEN_SETTINGS_COMMAND_ID = 'dsh.openSettings';"), 'dsh.openSettings command id constant')
assert.ok(!/document\.addEventListener\(\s*['"](keydown|keyup|keypress)/.test(productKeys), 'product keybindings must not bypass Workbench with raw document key listeners')

const keybindingContribution = read('workbench/contrib/dsh/browser/keybindings/dshKeybindings.contribution.ts')
assert.ok(keybindingContribution.includes("import './dshProductKeybindings.js';"), 'DSH keybindings contribution loads the product mapping')
assert.ok(keybindingContribution.includes("import './dshKeybindingMigration.js';"), 'DSH keybindings contribution loads the migration')

const shortcutFence = read('workbench/services/dshShell/common/dshShortcutServiceFence.ts')
assert.ok(shortcutFence.includes('fenceDshShortcutDispatch(registry);'), 'Host ShortcutsService construction fences dispatch')
const shortcutInvoke = read('workbench/services/dshShell/common/dshShortcutInvoke.ts')
assert.ok(shortcutInvoke.includes("registry.dispatch = () => ({ status: 'pass' });"), 'Host dispatch is neutralized (Workbench owns global keys)')
assert.ok(shortcutInvoke.includes('export function invokeDshShortcutCommand('), 'Host invoke path stays for local DSH input scope')
assert.ok(shortcutInvoke.includes('registry.invoke(id, {'), 'invoke calls the captured DSH registry for local scope')
const bootDrop = read('workbench/services/dshShell/electron-browser/dshBootModuleDrop.ts')
assert.ok(bootDrop.includes('wrapDshShortcutsCoreRegistration(registration)'), 'boot module drop applies the shortcuts fence')
assert.ok(shortcutInvoke.includes("export const DSH_SHORTCUTS_CORE_MODULE_ID = '@deepseek-ai/dsh-client-shortcuts';"), 'fence targets the official shortcuts core module id')

// No DSH product module may register a global keyboard listener outside Workbench.
for (const f of dshProductFiles) {
	const text = readFileSync(f, 'utf8')
	const rel = f.slice(vs.length + 1).replace(/\\/g, '/')
	if (rel.includes('/stubs/') || rel.endsWith('/ai/dshInlineEditWidget.ts')) continue
	assert.ok(!/(?:document|mainWindow|window)\.addEventListener\(\s*['"](keydown|keyup|keypress)/.test(text), `${rel} installs a raw global keyboard listener`)
}

// ── 3) Focus: Workbench part tracking + DSH focus delegate ─────────────────────
const views = read('workbench/contrib/dsh/browser/hosts/dshViews.contribution.ts')
assert.ok(views.includes('ctorDescriptor: new SyncDescriptor(DshChatViewPane)'), 'conversation is a Workbench ViewPane (part tracking)')
assert.ok(views.includes('DSH_CHAT_VIEW_ID'), 'conversation keeps the persisted DSH view id')
const settingsContrib = read('workbench/contrib/dsh/browser/hosts/dshSettings.contribution.ts')
assert.ok(settingsContrib.includes('EditorPaneDescriptor.create('), 'settings is a Workbench EditorPane (part tracking)')
const sidebarContrib = read('workbench/contrib/dsh/browser/hosts/dshSidebar.contribution.ts')
assert.ok(sidebarContrib.includes('EditorPaneDescriptor.create('), 'rightbar is a Workbench EditorPane (part tracking)')

// DSH focus delegate: the existing bridge entry point, invoked from Workbench commands.
const toggleChat = read('workbench/contrib/dsh/browser/keybindings/dshToggleChat.ts')
assert.ok(toggleChat.includes('getDshClientBridge()?.focus()'), 'DSH toggle focuses the DSH composer through the focus delegate')
assert.ok(toggleChat.includes('getDshClientBridge()'), 'focus goes through the single client bridge, not DOM globals')
const clientBridge = read('workbench/services/dshSurface/common/dshClientBridge.ts')
assert.ok(clientBridge.includes('focus(): boolean;'), 'client bridge exposes the DSH focus delegate')
assert.ok(clientBridge.includes('export function getDshClientBridge('), 'focus delegate accessor exists')
const catalogBridge = readFileSync(join(repoRoot, 'packages', 'host', 'catalog', 'src', '60-bridge-apply.ts'), 'utf8')
assert.ok(catalogBridge.includes('focus() {'), 'Host catalog implements the DSH focus delegate')
assert.ok(catalogBridge.includes('resolveSessionInput(pluginCtx)'), 'focus delegate targets the DSH session input')
assert.ok(catalogBridge.includes('window.__DSH_IDE__ = Object.freeze(api)'), 'focus delegate is published on the existing __DSH_IDE__ DTO')

// No global focus bypass: no document-level focus listeners in DSH product modules.
for (const f of dshProductFiles) {
	const text = readFileSync(f, 'utf8')
	const rel = f.slice(vs.length + 1).replace(/\\/g, '/')
	if (rel.includes('/stubs/')) continue
	assert.ok(!/(?:document|window)\.addEventListener\(\s*['"](focus|focusin|focusout|blur)['"]/.test(text), `${rel} installs a global focus bypass listener`)
}

console.log('OK workbench authority: theme (IWorkbenchThemeService bridge), keybindings (Workbench registry + Host dispatch fence), focus (ViewPane/EditorPane tracking + DSH focus delegate)')
