#!/usr/bin/env node
/**
 * P1 attach gaps (docs/DSH-IDE-编辑器耦合.md §8.1):
 *   G13 — an IDE window without Open Folder must never adopt the Host's
 *         workspace/session list (no `items[0]`, no last-used restore), and the
 *         shipped workspace bundle must actually carry that guard.
 *   G16 — folders[0] present + Host bridge late → pushWorkspace retries until
 *         setWorkspace lands; ConversationContent listens for `dsh-ide:workspace`
 *         (shipped ui-conversation bundle must carry the listener).
 *   G12 — a busy / claimed / blocked composer must report a specific blocker
 *         instead of a generic "cannot insert" toast.
 *
 * The shipped `dsh/client/<pkg>/lib/client.js` bundles are committed build
 * artifacts; checking only the TypeScript source let a stale bundle ship once.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const repo = join(root, '..')
const read = path => readFileSync(join(repo, path), 'utf8')

const client = read('dsh-ide-plugin/catalog/client.js')
const compose = read('src/vs/workbench/contrib/dsh/browser/commands/dshCompose.ts')
const surface = read('src/vs/workbench/services/dshSurface/electron-browser/dshSurfaceService.ts')
const nav = read('dsh/client/ui-workspace/src/client/navigation.ts')
const navBundle = read('dsh/client/ui-workspace/lib/client.js')

// ---- G13: no Host fallback without folders[0] ----------------------------
assert.match(client, /Never fall back to Host `items\[0\]`/, 'client documents the no-items[0] rule')
assert.match(client, /const want = typeof workspaceRoot === 'string'/, 'workspace pick is keyed by folders[0]')
assert.doesNotMatch(
	client,
	/items\s*\.\s*find\([^)]*\)\s*\|\|\s*items\[0\]/,
	'workspace pick must not fall back to items[0]',
)
assert.match(client, /if \(!want\) return false/, 'ensureEditableSession refuses an empty workspace root')

assert.match(surface, /private pushWorkspace\(\)/, 'surface projects folders[0]')
assert.match(surface, /api\.setWorkspace\(''\)/, 'closing the folder clears the bridge workspace')
assert.match(
	surface,
	/if \(this\.workspaceService\.getWorkspace\(\)\.folders\[0\] === undefined\) \{\s*return;/,
	'warm-up must not run without folders[0]',
)
// G16: bridge-late retry mirrors warmAttachReady (bounded interval + dispose).
assert.match(surface, /private workspacePush:/, 'G16 workspace push poll is owned by Surface')
assert.match(
	surface,
	/short-poll like \{\@link warmAttachReady\}|short-poll like \{@link warmAttachReady\}/,
	'G16 documents symmetry with warmAttachReady',
)
assert.match(
	surface,
	/Date\.now\(\) - started > 15_000/,
	'G16 pushWorkspace poll is bounded (15s)',
)
assert.match(
	surface,
	/mainWindow\.setInterval\(\(\) => \{\s*if \(tryPush\(\)/,
	'G16 pushWorkspace retries tryPush when the bridge is late',
)

const conversationSrc = read('dsh/client/ui-conversation/src/client/skeleton/ConversationContent.tsx')
const conversationBundle = read('dsh/client/ui-conversation/lib/client.js')
assert.match(
	conversationSrc,
	/window\.addEventListener\('dsh-ide:workspace'/,
	'ConversationContent subscribes to workspace identity events (G16)',
)
assert.match(
	conversationBundle,
	/dsh-ide:workspace/,
	'shipped ui-conversation bundle carries dsh-ide:workspace listener (rebuild lib after src edits)',
)

assert.match(nav, /ideBlocksHostRestore/, 'workspace navigation consults the empty-window guard')
assert.match(nav, /if \(ideBlocksHostRestore\(\)\) \{\s*if \(this\.mainReference !== undefined\) this\.clearMain\(\)/, 'empty window clears a leftover main session')
assert.match(
	navBundle,
	/ideBlocksHostRestore/,
	'shipped ui-workspace bundle carries the empty-window guard (rebuild dsh/client libs after src edits)',
)

// ---- G12: specific blockers, not one generic toast ------------------------
assert.match(client, /if \(needsQuote && phase && phase !== 'plain'\)/, 'attach gates on composer phase')
assert.match(client, /lastAttachError = phase === 'claimed' \? 'claimed' : 'busy'/, 'non-plain phase maps to busy/claimed')
assert.match(compose, /case 'busy':/, 'busy has its own message')
assert.match(compose, /case 'claimed':/, 'claimed has its own message')
assert.match(compose, /case 'blocked':/, 'blocked has its own message')
const messages = [...compose.matchAll(/case '(busy|claimed|blocked)':\s*\n\s*return '([^']+)'/g)].map(m => m[2])
assert.equal(messages.length, 3, 'three specific blocker messages')
assert.equal(new Set(messages).size, 3, 'blocker messages are distinct, not one generic copy')

// G12 queue: a busy/claimed composer queues the attach for the next editable window.
assert.match(client, /\bqueueAttach\(request\)/, 'bridge exposes a next-round attach queue')
assert.match(client, /queuedAttachTimeoutMs = 120_000/, 'queue has a bounded lifetime')
assert.match(client, /attachBlocker\(pluginCtx\) !== null\) return\b/, 'queue waits for a clear composer')
assert.match(compose, /已排队/, 'IDE tells the user the attach was queued')

// ---- G17: plugin claims IDE Explorer MIME → Chip (not text/plain path paste) ----
assert.match(client, /IDE_DND_MIME/, 'G17 adapter names IDE drag MIME constants')
assert.match(client, /CodeEditors/, 'G17 recognizes CodeEditors')
assert.match(client, /application\/vnd\.code\.uri-list/, 'G17 recognizes internal uri-list')
assert.match(client, /ResourceURLs/, 'G17 recognizes ResourceURLs')
assert.match(client, /installIdeMimeDropAdapter/, 'G17 installs a Host-plugin drop adapter')
assert.match(
	client,
	/document\.addEventListener\('drop', onDrop, true\)/,
	'G17 drop listener is capture-phase so Lexical cannot paste text/plain paths',
)
assert.match(
	client,
	/isComposerDropTarget/,
	'G17 scopes drops to Conversation composer surfaces (does not steal Explorer DnD)',
)
assert.match(
	client,
	/extractIdeDropReferences/,
	'G17 parses IDE MIME into structured chip refs',
)
assert.doesNotMatch(
	client,
	/ChatDragAndDrop/,
	'G17 must not wire stock ChatDragAndDrop',
)

console.log('OK attach gaps: G13 empty-window + G16 bridge-late push + G12 blockers/queue + G17 IDE MIME drop')
