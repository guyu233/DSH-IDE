import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

const root = process.cwd()
const read = (path) => readFileSync(join(root, path), 'utf8')

function walk(dir, files = []) {
  for (const entry of readdirSync(join(root, dir), { withFileTypes: true })) {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) walk(path, files)
    else if (/\.(ts|tsx|mjs|js|css|json)$/.test(entry.name)) files.push(path)
  }
  return files
}

const launcher = read('dsh/client/ui-sidebar-right/src/client/shell/StartLauncherButton.tsx')
assert.ok(!launcher.includes('GuideLauncher'), 'compass must not render the GuideLauncher card')
assert.ok(!launcher.includes('dsh-ide:open-start-launcher'), 'compass must not carry the old event')
assert.ok(launcher.includes("openTab('guide', { revealIfOpened: true })"), 'compass must open/reveal guide')
assert.ok(!read('dsh/client/ui-sidebar-right/src/client/shell/StartLauncherButton.module.css').includes('.card'), 'launcher card CSS must be removed')

const rightIndex = read('dsh/client/ui-sidebar-right/src/client/index.ts')
for (const kind of ['files', 'terminal', 'browser']) {
  assert.ok(rightIndex.includes(`kind: '${kind}'`), `IDE start page must keep a ${kind} entry`)
}
const body = read('dsh/client/ui-sidebar-right/src/client/tabs/guide/GuideBody.tsx')
const guideLauncher = read('dsh/client/ui-sidebar-right/src/client/tabs/guide/GuideLauncher.tsx')
for (const [file, name] of [[body, 'GuideBody'], [guideLauncher, 'GuideLauncher']]) {
  assert.ok(file.includes('workbench.view.explorer'), `${name} must route files to the IDE Explorer`)
  assert.ok(file.includes('openIdeTerminal()'), `${name} must route terminal to openIdeTerminal()`)
  assert.ok(file.includes('workbench.action.browser.open'), `${name} must route browser to the IDE browser`)
}
assert.ok(read('dsh/client/ui-sidebar-right/src/client/tabs/guide/guide-pins.ts').includes("FIXED_GUIDE_KIND = 'guide'"), 'fixed guide kind must be guide')

for (const pkg of ['ui-sidebar-files', 'ui-sidebar-terminal', 'ui-sidebar-browser', 'ui-sidebar-documentpreview']) {
  const source = read(`dsh/client/${pkg}/src/client/index.ts`)
  assert.ok(source.includes('isDshIdeShell()'), `${pkg} must gate in the IDE shell`)
}
for (const pkg of ['ui-sidebar-files', 'ui-sidebar-terminal', 'ui-sidebar-browser']) {
  const source = read(`dsh/client/${pkg}/src/client/index.ts`)
  const earlyReturn = source.indexOf('if (isDshIdeShell()) return')
  const shortcut = source.indexOf('ctx.shortcuts.register')
  assert.ok(earlyReturn !== -1 && shortcut > earlyReturn, `${pkg} must skip shortcut registration in the IDE shell`)
}

const sourceRoots = [
  'dsh/client/ui-sidebar-right/src',
  'dsh/client/ui-sidebar-right/tests',
  'dsh/ide-overlays/client/ui-sidebar-right/src',
]
const stale = sourceRoots.flatMap(dir => walk(dir)).filter(path => {
  try { return read(path).includes('dsh-ide:open-start-launcher') } catch { return false }
})
assert.deepEqual(stale, [], `stale launcher event references: ${stale.join(', ')}`)

console.log('probe-tool-surface-compass: OK')
console.log('  compass: direct guide tab, no card/event')
console.log('  start entries: files -> Explorer, terminal -> openIdeTerminal, browser -> IDE browser')
console.log('  IDE gates: files/terminal/browser/text packages')
console.log('  shortcuts: workspace.files / terminal.new / browser.new not registered')
console.log('  FIXED_GUIDE_KIND: guide')
console.log('  restored kinds: preserved by existing Workbench fallback (no Workbench edits in this task)')
