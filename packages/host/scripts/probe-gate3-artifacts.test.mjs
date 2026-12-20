/**
 * Gate 3: the staged IDE workbench chunk must keep the DSH product
 * Conversation anchors and must not contain deleted-feature command ids,
 * configuration keys, routes, or string literals.
 *
 * Class/minifier-generated names (ChatAgentTools, BrowserViewMainService,
 * ICanvasService, TerminalChatWidget, DshChatViewPane) are deliberately NOT
 * used: esbuild can rename them, so their absence proves nothing about the
 * shipped behaviour. See docs/known-issues.md BLOCK-10R / Gate 3.
 *
 * The real artifact is packages/host/app/out/vs/workbench/workbench.desktop.main.js,
 * not the 9 KiB out/vs/workbench/workbench.desktop.main.js loader.
 *
 * When no staged app exists the probe prints SKIP and exits 0: fresh clones and
 * source-only CI cannot make this assertion. Once a chunk exists, every
 * assertion below is enforced.
 */
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const { pluginRoot } = await import(new URL('../../../scripts/_paths.mjs', import.meta.url).href)
assert.ok(pluginRoot, 'gate-3 probe requires a repository checkout')
const artifact = join(pluginRoot, 'app', 'out', 'vs', 'workbench', 'workbench.desktop.main.js')

if (!existsSync(artifact)) {
	console.log(`SKIP gate-3 artifacts: staged chunk not found at ${artifact}`)
	process.exit(0)
}

const workbench = readFileSync(artifact, 'utf8')

// Stable strings: command ids, view/container ids, settings keys and labels.
// These survive minification; at least one occurrence for every group proves
// the product Conversation door is still wired into the shipped workbench.
const MUST_CONTAIN = [
	'workbench.panel.chat',
	'dsh.toggleChat',
	// Wave 2 (WB-Q4/Q13): the in-pane session split (and its
	// `dsh.chat.sessionsSidebarWidth` storage key) was withdrawn — the official
	// ui-layout AppFrame renders the sidebar column inside the host box. The
	// stable product anchors are now the two Conversation commands.
	'dsh.toggleSidebar',
]

// Deleted features are asserted by contract strings, never by class names.
// `IChatService` is only a narrow chat/common contract and is intentionally
// absent from both lists: its presence does NOT prove stock Chat UI survived.
const MUST_NOT_CONTAIN = [
	'terminal.integrated.chatAgentTools.',
	'workbench.action.chat.openTools',
	'browserView.main',
	'resolveBrowserViewAttachContext',
	'BrowserViewAttachmentWidget',
	'BrowserEditorInput',
	'browserViews',
	'terminalChatWidget',
]

const missing = MUST_CONTAIN.filter(needle => !workbench.includes(needle))
const found = MUST_NOT_CONTAIN.filter(needle => workbench.includes(needle))
const lines = [
	`gate-3 artifact: ${artifact} (${workbench.length} chars)`,
	...MUST_CONTAIN.map(needle => `  mustContain ${JSON.stringify(needle)} = ${workbench.includes(needle) ? '1' : '0'}`),
	...MUST_NOT_CONTAIN.map(needle => `  mustNotContain ${JSON.stringify(needle)} = ${workbench.includes(needle) ? '1' : '0'}`),
]
console.log(lines.join('\n'))

assert.deepEqual(missing, [], `gate-3 missing product Conversation anchors: ${missing.join(', ')}`)
assert.deepEqual(found, [], `gate-3 deleted-feature anchors still present: ${found.join(', ')}`)
console.log(`OK gate-3 artifacts: ${MUST_CONTAIN.length} mustContain + ${MUST_NOT_CONTAIN.length} mustNotContain anchors passed`)
