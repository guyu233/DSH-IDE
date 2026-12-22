#!/usr/bin/env node
/**
 * Wave 2 (WB-Q4/Q13/Q23): one embedded DSH host box, real geometry.
 *
 * The DSH surfaces are the actual layout roots inside the Workbench Auxiliary
 * Bar ViewPane: the official ui-layout AppFrame renders its grid inside
 * `.dsh-surface-host`, measures that box with its own ResizeObserver, and only
 * the `rightbar` slot is portalled into the IDE editor-tab canvas. There is no
 * parked 1024×768 host, no synthetic viewport floor and no in-pane split.
 *
 * Static by design (runs in `dsh:quality`). Runtime geometry is checked by the
 * CDP audits (`dsh:audit-adaptive` / `dsh:audit-settings` / `dsh:perf-resize`).
 */
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const { repoRoot: repo } = await import(new URL('../../../../scripts/_paths.mjs', import.meta.url).href)
const read = (rel) => readFileSync(join(repo, rel), 'utf8')

const appFrameSrc = read('dsh/ide-overlays/client/ui-layout/src/client/AppFrame.tsx')
const appFrameLib = read('dsh/client/ui-layout/lib/client.js')
const layoutIndexSrc = read('dsh/ide-overlays/client/ui-layout/src/client/index.ts')
const surface = read('packages/workbench/src/vs/workbench/services/dshSurface/electron-browser/dshSurfaceService.ts')
const chatPane = read('packages/workbench/src/vs/workbench/contrib/dsh/browser/hosts/dshChatViewPane.ts')
const viewLayout = read('packages/workbench/src/vs/workbench/contrib/dsh/browser/layout/dshViewLayoutContribution.ts')
const toggle = read('packages/workbench/src/vs/workbench/contrib/dsh/browser/keybindings/dshToggleChat.ts')
const canvasCss = read('packages/workbench/src/vs/workbench/contrib/dsh/browser/media/dshCanvasHost.css')
const chatCss = read('packages/workbench/src/vs/workbench/contrib/dsh/browser/media/dshChatViewPane.css')
const chromeDefaults = read('packages/workbench/src/vs/workbench/contrib/dsh/browser/chrome/dshChromeDefaults.contribution.ts')
const settingsEditor = read('packages/workbench/src/vs/workbench/contrib/dsh/browser/hosts/dshSettingsEditor.ts')
const layoutTs = read('packages/workbench/src/vs/workbench/browser/layout.ts')
const catalog = read('packages/workbench/src/vs/dsh/assembly/surfaceCatalog.ts')

// ── 1. AppFrame: upstream grid inside the host box; only rightbar is portalled.
assert.ok(appFrameSrc.includes('ResizeObserver') && appFrameSrc.includes('actions.setViewportWidth(width)'),
	'AppFrame must measure its own frame box with ResizeObserver → setViewportWidth')
assert.ok(appFrameSrc.includes('getBoundingClientRect().width') && !appFrameSrc.includes('Math.max(measured, 320)'),
	'frame viewport must be the measured box, not a synthetic floor')
assert.ok(appFrameSrc.includes("createPortal(") && appFrameSrc.includes('data-dsh-canvas-slot="rightbar"'),
	'rightbar slot must be portalled into the editor-tab canvas')
assert.ok(!appFrameSrc.includes('data-dsh-shell-park'), 'AppFrame must not have a parked shell host')
assert.ok(appFrameSrc.includes("renderSlot('sidebar'") && appFrameSrc.includes("renderSlot('shell.bottom'"),
	'sidebar + shell.bottom must be rendered inline from the upstream grid')
assert.ok(!appFrameSrc.includes("data-dsh-canvas-slot=\"sidebar\"") && !appFrameSrc.includes("data-dsh-canvas-slot=\"main\""),
	'only rightbar may be portalled (no sidebar/main canvas portals)')
assert.ok(appFrameSrc.includes("renderSlot('main'") || appFrameSrc.includes("renderSlot('main',"), 'main slot rendered inline in the center column')
assert.ok(appFrameSrc.includes('useRightbarTarget') && appFrameSrc.includes('useCanvasWidth(rightbarTarget)'),
	'rightbar owner width comes from the measured editor canvas')
// LY-2: the frame owns no right column any more, and it never asks the IDE for
// a tab through a DOM event - the DSH-side tab bridge publishes the open kinds
// and the Workbench mirrors them (see scripts/probe-dsh-rightbar-tabs.test.mjs).
assert.ok(!appFrameSrc.includes('dsh-ide:rightbar-'), 'AppFrame must not dispatch rightbar DOM events')
assert.ok(!appFrameSrc.includes('rightbarCol') && !appFrameSrc.includes('rightbarTrack'), 'AppFrame has no right column track')
assert.ok(appFrameSrc.includes('minmax(0, 1fr)') && !appFrameSrc.includes('data-rightbar-'), 'frame grid is centre + sidebar only (no rightbar track or attributes)')
// The built lib is what the IDE boots.
assert.ok(appFrameLib.includes('ResizeObserver') && appFrameLib.includes('setViewportWidth'), 'built ui-layout lib keeps real-box measurement')
assert.ok(appFrameLib.includes('createPortal') && appFrameLib.includes('data-dsh-canvas-slot'), 'built lib keeps the rightbar portal')
assert.ok(!appFrameLib.includes('data-dsh-shell-park'), 'built lib has no park host')
console.log('OK 1/6 AppFrame grid: real-box ResizeObserver, inline sidebar/main, rightbar-only portal')

// ── 2. Surface service: one host box, zero-box parking, host-subtree block names.
assert.ok(surface.includes('getSurfaceHost()') && surface.includes('mountSurfaceHost(parent: HTMLElement)') && surface.includes('parkSurfaceHost()'),
	'surface exposes the single host box lifecycle')
assert.ok(!surface.includes("'1024px'") && !surface.includes("'768px'"), 'no fake 1024×768 parked host geometry')
assert.ok(surface.includes("position:fixed;left:0;top:0;width:0;height:0;overflow:hidden;visibility:hidden"),
	'parking must be a zero-box hidden node')
assert.ok(surface.includes('new MutationObserver(') && surface.includes('this.blockBridge.setNames('),
	'block names published from the host subtree')
assert.ok(!surface.includes('getMainCanvas') && !surface.includes('getSidebarCanvas'), 'main/sidebar canvases are gone (inline in the grid)')
assert.ok(surface.includes('pushWorkspace();') && surface.indexOf('this.pushWorkspace();') < surface.indexOf('this.setState(dshSurfaceStateFromBootDecision(decision));'),
	'DEF-26: workspace push before Ready state')
// Runtime-found boot-single-flight (wave 2 CDP run): mountSurfaceHost is called
// again when the ViewPane re-renders/re-parents; a second runBoot executed the
// whole client bundle twice (duplicate client-modules factory registration).
assert.ok(surface.includes('this.bootStarted || this.state.status === DshSurfaceStatus.Ready'),
	'startBoot must be single-flight also when Ready (no second client bundle execution)')
assert.ok(surface.includes('if (this.chrome || this.bootStarted)'),
	'ensureOfflineChrome must not stack a second surface while the native shell loads')
assert.ok(surface.includes('Re-creating an offline chrome here would stack a second'),
	'ensureOfflineChrome documents the single surface rule')
const transportRewrite = read('packages/workbench/src/vs/workbench/services/dshShell/electron-browser/dshTransportRewrite.ts')
assert.ok(transportRewrite.includes('const requestPath = extractWorkbenchPath(path);') && transportRewrite.includes('if (requestPath === undefined) {\n\t\treturn undefined;\n\t}'),
	'vscode-file assets outside the workbench document (lib-manifest.json) must not be forwarded to the Host fallback route')
console.log('OK 2/6 DshSurfaceService: one host box, zero-box parking, host-subtree blocks, DEF-26 order')

// ── 3. AuxBar ViewPane is a thin container; no in-pane split / sash / widening.
assert.ok(chatPane.includes('mountSurfaceHost(') && chatPane.includes('parkSurfaceHost()'), 'chat pane mounts/parks the host box')
assert.ok(!chatPane.includes('new Sash(') && !chatPane.includes('dsh-chat-split') && !chatPane.includes('layoutSplit'),
	'chat pane must not own an in-pane split/sash')
assert.ok(chatPane.includes('this.orientation === Orientation.VERTICAL ? DSH_CHAT_MIN_HEIGHT : DSH_CHAT_MIN_WIDTH'),
	'G14 orientation-aware body minimum stays')
assert.ok(!viewLayout.includes('resizePart') && !viewLayout.includes('innerWidth') && !viewLayout.includes('resolveDshSidebarLayout'),
	'view layout contribution must not resize the AuxBar or compute window-width policy')
// 2026-12-22 (user decision, 2A): the narrow-window primary-sidebar hysteresis is
// REMOVED. Only DSH's native sidebar folding remains; stock VS Code's Explorer
// (Primary Side Bar / Ctrl+B) is kept as stock behaviour, never driven by DSH.
// These negative assertions stop the rule from coming back.
assert.ok(!viewLayout.includes('handleNarrowWindow') && !viewLayout.includes('narrowSidebarHidden') && !viewLayout.includes('narrowSoon'),
	'narrow-window primary-sidebar hysteresis is gone from the contribution')
assert.ok(!viewLayout.includes('setPartHidden') && !viewLayout.includes('IWorkbenchLayoutService'),
	'the layout contribution no longer touches Workbench Part visibility')
assert.ok(!viewLayout.includes('RunOnceScheduler') && !viewLayout.includes('onDidLayoutMainContainer') && !viewLayout.includes('onDidChangePartVisibility'),
	'the layout contribution no longer subscribes to layout/visibility changes')
const sidebarLayout = read('packages/workbench/src/vs/workbench/services/dshShell/common/dshSidebarLayout.ts')
assert.ok(!sidebarLayout.includes('DSH_NARROW_SIDEBAR'), 'narrow-window width constants are gone from dshSidebarLayout.ts')
assert.ok(sidebarLayout.includes('DSH_CHAT_MIN_WIDTH') && sidebarLayout.includes('DSH_CHAT_MIN_HEIGHT'), 'the host-box floor constants stay')
assert.ok(!toggle.includes('resizePart') && !toggle.includes('DSH_AVAILABLE_RESERVE') && !toggle.includes('DSH_SIDE_BY_SIDE_MIN_WIDTH'),
	'dsh.toggleSidebar must not widen the AuxBar (no one-shot widening)')
assert.ok(toggle.includes("invokeDshShortcutCommandWhenReady('sidebar.left.toggle'"), 'dsh.toggleSidebar forwards the official DSH sidebar shortcut')
// 2026-12-22 (user decision, 2A): one chord, one meaning. Ctrl/Cmd+B toggles the
// DSH main sidebar (dsh.toggleSidebar), the stock primary-sidebar command releases it.
const productKeys = read('packages/workbench/src/vs/workbench/contrib/dsh/browser/keybindings/dshProductKeybindings.ts')
assert.ok(/id: DSH_TOGGLE_SIDEBAR_COMMAND_ID,[\s\S]{0,160}primary: KeyMod\.CtrlCmd \| KeyCode\.KeyB,/.test(productKeys),
	'Ctrl/Cmd+B is bound to dsh.toggleSidebar')
assert.ok(productKeys.includes('secondary: [KeyMod.CtrlCmd | KeyMod.Alt | KeyCode.KeyJ]'), 'Ctrl/Cmd+Alt+J stays as the secondary DSH sidebar chord')
const keyCatalog = read('packages/workbench/src/vs/workbench/services/keybinding/common/dshKeybindingCatalog.ts')
assert.ok(keyCatalog.includes("command: 'workbench.action.toggleSidebarVisibility', key: KeyMod.CtrlCmd | KeyCode.KeyB"), 'stock primary-sidebar Ctrl/Cmd+B default is released')
assert.ok(!chatCss.includes('dsh-chat-split') && chatCss.includes('.dsh-surface-host'), 'chat pane CSS is a plain host-box container')
console.log('OK 3/6 AuxBar ViewPane is a thin host container; no split/sash/widening')

// ── 4. DEF-18 withdrawn: no forced-zero Session panel probe.
assert.ok(!canvasCss.includes('[data-session-panel-probe]') && !canvasCss.includes('width: 0 !important'),
	'DEF-18: the Session panel probe must not be forced to zero width')
assert.ok(canvasCss.includes('[data-dsh-canvas="rightbar"]'), 'rightbar editor canvas CSS stays')
assert.ok(canvasCss.includes('[data-dsh-floating-portal] > *'), 'floating portal children remain clickable')
console.log('OK 4/6 DEF-18 withdrawn: session panel probe no longer forced to zero')

// ── 5. Theme: DSH tokens/dark attribute reach bridge roots; no bare body only.
assert.ok(layoutIndexSrc.includes('mirrorRoots') && layoutIndexSrc.includes("getAttribute('data-ds-theme-source')")
	&& layoutIndexSrc.includes("hasAttribute('data-ds-dark-theme')"),
	'ui-layout ThemePresenter must mirror tokens/dark attr to __DSH_IDE_THEME__ roots')
assert.ok(appFrameLib.includes('data-ds-dark-theme'), 'built ui-layout lib mirrors the dark theme attribute')
assert.ok(!surface.includes('mainCanvas') && !surface.includes('sidebarCanvas'), 'theme roots are host + rightbar canvas + floating/adopted/orphans')
console.log('OK 5/6 theme roots: host box + rightbar canvas + floating/adopted/orphans receive tokens')

// ── 6. WB-Q23 default layout & DEF-29 settings lifecycle.
assert.ok(chromeDefaults.includes("'workbench.secondarySideBar.defaultVisibility': 'visibleInWorkspace'"),
	'WB-Q23: default Auxiliary Bar visibility is visibleInWorkspace')
assert.ok(layoutTs.includes("PANEL_HIDDEN: new RuntimeStateKey<boolean>('panel.hidden', StorageScope.WORKSPACE, StorageTarget.MACHINE, true)"),
	'WB-Q23: Terminal panel default collapsed')
assert.ok(catalog.includes("id: 'conversation'") && catalog.includes("defaultSlot: 'auxiliaryBar'"), 'conversation defaults to auxiliaryBar')
assert.ok(catalog.includes("id: 'settings'") && catalog.includes("allowedSlots: Object.freeze(['editorTab'])"), 'settings is editorTab-only (on demand)')
assert.ok(/id: 'rightbar',[\s\S]{0,500}?defaultSlot: 'editorTab'/.test(catalog), 'rightbar default slot editorTab when enabled')
assert.ok(/id: 'plugin-manager',[\s\S]{0,500}?defaultSlot: 'editorTab'/.test(catalog), 'plugin-manager default slot editorTab when enabled')
// LY-8: the rebuilt rightbar ships enabled by default (editorTab), not behind a manifest switch.
assert.ok(catalog.includes("rightbar: Object.freeze({ installed: true, enabled: true })"), 'rightbar default installed+enabled')
assert.ok(catalog.includes("'plugin-manager': Object.freeze({ installed: true, enabled: false })"), 'plugin-manager default installed+disabled')
assert.ok(settingsEditor.includes('this.stopHosting(true);') && settingsEditor.includes('if (!visible)'),
	'DEF-29: hiding the Settings editor must release the Host settings portal host')
assert.ok(settingsEditor.includes('this.closingFromEditor = false;'), 'DEF-29: reveal resets the closing mark')
console.log('OK 6/6 WB-Q23 default layout + DEF-29 settings reveal/hide lifecycle')

// ── 7. Rightbar editor-tab round trip (LY-5, rebuilt): the DSH-side tab bridge
// is the only channel now; the old dsh-ide:rightbar-* DOM event chain is gone.
const sidebarRightSrc = read('dsh/ide-overlays/client/ui-sidebar-right/src/client/shell/SidebarRight.tsx')
const sidebarRightLib = read('dsh/client/ui-sidebar-right/lib/client.js')
const rightbarBridgeSrc = read('dsh/ide-overlays/client/ui-sidebar-right/src/client/shell/ide-rightbar-bridge.ts')
assert.ok(!sidebarRightSrc.includes('dsh-ide:rightbar-'), 'the rightbar overlay no longer listens to DOM events')
assert.ok(!sidebarRightLib.includes('dsh-ide:rightbar-dispose'), 'built ui-sidebar-right lib dropped the dispose listener')
assert.ok(rightbarBridgeSrc.includes('setRightbarTabs') && rightbarBridgeSrc.includes('kinds'), 'rightbar publishes the tab bridge')
assert.ok(sidebarRightSrc.includes('hideStrip={isDshIdeShell()}'), 'hideStrip keeps the nested dockkit strip unmounted in the IDE')
assert.ok(!sidebarRightSrc.includes('data-sidebar-right-mode') && !sidebarRightSrc.includes('data-sidebar-right-toggle'),
	'panel header fullscreen/collapse buttons are gone (the editor tab owns closing)')
console.log('OK 7/7 rightbar editor-tab round trip (tab bridge publishes kinds; no DOM events, no header buttons)')

console.log('\nlayout root probe: 7/7 groups green')
