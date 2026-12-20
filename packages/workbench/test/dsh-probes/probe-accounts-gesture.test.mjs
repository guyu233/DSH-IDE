#!/usr/bin/env node
/**
 * M5 / G15 — Accounts avatar gesture (product contract §0.4).
 *
 * Pins the four gestures at source level so a future edit cannot silently
 * restore the wrong behaviour:
 *   hover  → account name only (no action hint, no contact)
 *   click  → spout only
 *   dbl    → openDesktop (dsh://open)
 *   right  → DSH Settings + VS Code AccountsContext only (no DeepSeek sign-in rows)
 *   desktop→ dsh://open, never the Host IDE launch
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const { repoRoot: repo } = await import(new URL('../../../../scripts/_paths.mjs', import.meta.url).href)
const bar = readFileSync(join(repo, 'packages/workbench/src/vs/workbench/browser/parts/globalCompositeBar.ts'), 'utf8')
const account = readFileSync(join(repo, 'packages/workbench/src/vs/workbench/services/dshAccount/browser/dshAccountService.ts'), 'utf8')
const css = readFileSync(join(repo, 'packages/workbench/src/vs/workbench/browser/parts/media/globalCompositeBar.css'), 'utf8')

// ---- Desktop open path: dsh:// only ----
assert.match(account, /DSH_DESKTOP_OPEN_URL/, 'openDesktop must use the registered dsh:// protocol')
const codeOnly = account.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')
assert.doesNotMatch(codeOnly, /dshMainService\.launch\(/, 'openDesktop must never call the Host IDE launch')
assert.match(account, /openerService\.open\(DSH_DESKTOP_OPEN_URL/, 'openDesktop must open the Desktop app')

// ---- hover: name only ----
assert.doesNotMatch(bar, /Double-click to open DeepSeek Harness/, 'hover must not explain gestures')
assert.doesNotMatch(bar, /dshOpenDesktopHint/, 'hover hint string must be gone')
assert.match(bar, /protected override computeTitle\(\): string \{[\s\S]{0,400}?return acc\.name \|\| 'DeepSeek'/, 'hover must show the account name only')

// ---- click = spout; double-click = Desktop (§0.4) ----
assert.match(bar, /EventType\.CLICK[\s\S]{0,250}?this\.playSpout\(\)/, 'single click must play the spout')
assert.doesNotMatch(
	bar,
	/EventType\.CLICK[\s\S]{0,250}?openDesktop\(\)/,
	'single click must not open Desktop',
)
assert.match(bar, /EventType\.DBLCLICK[\s\S]{0,250}?openDesktop\(\)/, 'double click must open the Desktop app')
assert.doesNotMatch(bar, /protected override onLeftClick\(\): void \{\s*\/\/ no-op/, 'left click must not be a no-op')

// ---- right click: Settings + AccountsContext only ----
assert.doesNotMatch(bar, /...accountActions,/, 'right-click must not splice the DeepSeek account block')
assert.doesNotMatch(bar, /dsh\.signIn|dshSignIn/, 'right-click must not offer DeepSeek sign-in')

// ---- spout styling ----
assert.match(css, /dsh-accounts-spout/, 'spout animation must exist')
assert.match(css, /prefers-reduced-motion/, 'spout must respect reduced motion')
assert.match(css, /position:\s*relative/, 'spout anchor must be positioned')

console.log('OK accounts gesture: name-only hover, click spout, dblclick Desktop, trimmed right-click')
