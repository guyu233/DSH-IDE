import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const root = process.cwd()
const read = (path) => readFileSync(join(root, path), 'utf8')

const policy = await import(pathToFileURL(join(root, 'packages/workbench/src/vs/platform/dsh/common/dshBrowserPolicy.ts')).href)

assert.equal(policy.allowedNavigation('https://example.com', []), true)
assert.equal(policy.allowedNavigation('javascript:alert(1)', []), false)
assert.equal(policy.allowedNavigation('file:///C:/secret', []), false)
assert.equal(policy.allowedNavigation('https://user:pass@example.com', []), false)
assert.equal(policy.allowedNavigation('http://127.0.0.1:65215', policy.applicationHosts('http://127.0.0.1:65215')), false)
assert.equal(policy.allowedWebRequest('data:text/plain,ok', []), true)
assert.equal(policy.allowedWebRequest('ws://example.com/socket', []), true)
assert.equal(policy.allowedWebRequest('ftp://example.com', []), false)

const owner = { id: 1 }
const lease = { lease: 'lease-1', owner, partition: 'dsh-sidebar-browser-a', appHosts: [], attached: false }
assert.equal(policy.validateAttach({ params: { src: 'about:blank#lease-1', partition: lease.partition }, lease, owner }), true)
assert.equal(policy.validateAttach({ params: { src: 'about:blank#lease-2', partition: lease.partition }, lease, owner }), false)
assert.equal(policy.validateAttach({ params: { src: 'about:blank#lease-1', partition: 'wrong' }, lease, owner }), false)
assert.equal(policy.validateAttach({ params: { src: 'about:blank#lease-1', partition: lease.partition }, lease, owner: {} }), false)
lease.attached = true
assert.equal(policy.validateAttach({ params: { src: 'about:blank#lease-1', partition: lease.partition }, lease, owner }), false)

const preferences = { nodeIntegration: true, disablePopups: true, plugins: true }
policy.validateWebPreferences(preferences, false, 'partition-a')
assert.deepEqual({ ...preferences, disablePopups: undefined }, { ...policy.enforcedWebPreferences(false, 'partition-a'), disablePopups: undefined })
assert.notEqual(preferences.nodeIntegration, true)
assert.equal(preferences.contextIsolation, true)
assert.equal(preferences.sandbox, true)
assert.equal(preferences.webviewTag, false)
assert.equal(preferences.disableDialogs, true)
assert.equal(preferences.devTools, false)
assert.equal(preferences.partition, 'partition-a')

assert.match(policy.partitionForWorkspace('ws-a', 'uuid-a'), /^dsh-sidebar-browser-uuid-a$/)
assert.notEqual(policy.partitionForWorkspace('ws-a', 'u1'), policy.partitionForWorkspace('ws-b', 'u2'))

assert.equal(policy.normalizeBrowserUrl('EXAMPLE.com/path?q=1#frag'), 'https://example.com/path?q=1#frag')
assert.equal(policy.normalizeBrowserUrl('javascript:alert(1)'), undefined)
assert.equal(policy.browserUrlKey('https://example.com/path?q=1#a'), 'https://example.com/path?q=1')
assert.deepEqual(policy.parseBrowserOpenArgs('https://example.com'), { url: 'https://example.com' })
assert.deepEqual(policy.parseBrowserOpenArgs({ url: 'https://example.com', openToSide: true, viewColumn: 2, reuseUrlFilter: false }), { url: 'https://example.com', openToSide: true, viewColumn: 2, reuseUrlFilter: false })

const windows = read('packages/workbench/src/vs/platform/windows/electron-main/windows.ts')
assert.ok(windows.includes('webviewTag: true'))
const app = read('packages/workbench/src/vs/code/electron-main/app.ts')
assert.ok(app.includes('DSH_BROWSER_ACQUIRE_CHANNEL'))
assert.ok(app.includes('DSH_BROWSER_RELEASE_CHANNEL'))
assert.ok(app.includes('this.dshBrowserGuests = new DshBrowserGuests'))
assert.ok(app.includes('guests.bind(window.win)'), 'browser guests bind in openFirstWindow (window service exists there)')
assert.ok(app.includes('DSH_BROWSER_ACQUIRE_CHANNEL') && app.includes('DSH_BROWSER_RELEASE_CHANNEL'))
assert.ok(read('packages/workbench/src/vs/base/parts/ipc/electron-main/ipcMain.ts').includes("'dsh-ide-browser:acquire'") && read('packages/workbench/src/vs/base/parts/ipc/electron-main/ipcMain.ts').includes("'dsh-ide-browser:release'"), 'validatedIpcMain allows the browser guest channels')
const preload = read('packages/workbench/src/vs/base/parts/sandbox/electron-browser/preload.ts')
assert.ok(preload.includes('__DSH_IDE_BROWSER__'))
assert.ok(!preload.includes("'dshDesktop'"))

assert.ok(!read('packages/workbench/extensions/simple-browser/src/extension.ts').includes('SimpleBrowserView'))
assert.ok(read('packages/workbench/extensions/debug-server-ready/src/extension.ts').includes('workbench.action.browser.open'))
assert.ok(read('packages/host/scripts/probe-client-runtime.test.mjs').includes("hasCommand('workbench.action.browser.open')"))
assert.ok(read('packages/workbench/src/vs/workbench/contrib/dsh/browser/browser/dshBrowserIds.ts').includes("DSH_BROWSER_OPEN_COMMAND_ID = 'workbench.action.browser.open'"))
assert.ok(read('dsh/client/ui-primitives/src/client/ideBridge.ts').includes('DSH_IDE_OPEN_BROWSER'))
assert.ok(read('dsh/client/ui-primitives/src/client/ideBridge.ts').includes('openIdeBrowser'))
assert.ok(read('packages/workbench/src/vs/workbench/contrib/dsh/browser/commands/dshIdeHumanCommands.ts').includes("'dsh.ide.openBrowser'"))
assert.ok(read('packages/workbench/src/vs/workbench/contrib/dsh/browser/capabilities/dshCapabilities.contribution.ts').includes('DSH_IDE_OPEN_BROWSER_COMMAND_ID'))
assert.ok(read('dsh/client/ui-chat/src/client/apply.ts').includes('openIdeBrowser(url)'))
assert.ok(read('packages/workbench/src/vs/workbench/services/keybinding/common/dshKeybindingCatalog.ts').includes("command: 'workbench.action.browser.reload'"))
assert.ok(read('packages/workbench/src/vs/workbench/services/keybinding/common/dshKeybindingCatalog.ts').includes("when: 'browserFocused'"))

// TF-30: the lease record stored in the map must carry its own id — validateAttach requires lease.lease === id,
// and a missing field produced undefined === id (every guest attach was preventDefault'ed; webview never attached).
const guests = read('packages/workbench/src/vs/platform/dsh/electron-main/dshBrowserGuests.ts')
assert.ok(guests.includes('interface GuestLease extends IDshBrowserLease'), 'GuestLease must satisfy the policy lease shape at compile time')
assert.match(guests, /this\.leases\.set\(lease, \{\s*lease,/, 'acquire stores the lease id in the map record')
assert.ok(!guests.includes('lease as IDshBrowserLease'), 'no cast may hide a missing lease id')
// TF-30: dom-ready fires after EVERY navigation; a persistent listener re-loaded the initial URL forever.
const editor = read('packages/workbench/src/vs/workbench/contrib/dsh/browser/browser/dshBrowserEditor.ts')
assert.match(editor, /addEventListener\('dom-ready', \(\) => \{[\s\S]{0,140}?\}, \{ once: true \}\);/, 'initial URL load happens only on the first dom-ready')
assert.ok(!/\(event as CustomEvent<[^>]*>\)\.detail\?\./.test(editor), 'webview events expose fields directly (event.url/title/errorCode), not via detail')
assert.ok(/isLeasePlaceholder/.test(editor), 'did-navigate ignores the about:blank#<lease> boot placeholder so input.url keeps the requested URL')
assert.ok(editor.includes("webview.setAttribute('allowpopups', '')"), 'TF-31: allowpopups must be set or guest window.open is blocked before setWindowOpenHandler can route it')

console.log('probe-tool-surface-browser: OK')
console.log('  policy: navigation/webRequest/attach/webPreferences/partition accepted and rejected cases')
console.log('  open command: argument parsing and URL normalization')
console.log('  static wiring: webviewTag, main bridge, preload bridge, simple-browser shim, DSH redirects')
