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

const { pluginRoot: root } = await import(new URL('../../../../scripts/_paths.mjs', import.meta.url).href)
const { repoRoot: repo } = await import(new URL('../../../../scripts/_paths.mjs', import.meta.url).href)
const read = path => readFileSync(join(repo, path), 'utf8')

const client = read('packages/host/catalog/client.js')
const compose = read('packages/workbench/src/vs/workbench/contrib/dsh/browser/commands/dshCompose.ts')
const surface = read('packages/workbench/src/vs/workbench/services/dshSurface/electron-browser/dshSurfaceService.ts')
const nav = read('dsh/client/ui-workspace/src/client/navigation.ts')
const navBundle = read('dsh/client/ui-workspace/lib/client.js')

// ---- G13: no Host fallback without folders[0] ----------------------------
assert.match(client, /Never fall back to Host `items\[0\]`/, 'client documents the no-items[0] rule')
assert.match(client, /const want = typeof workspaceRoot === ['"]string['"]/, 'workspace pick is keyed by folders[0]')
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
assert.match(client, /if \(needsQuote && phase && phase !== ["']plain["']\)/, 'attach gates on composer phase')
assert.match(client, /lastAttachError = phase === ["']claimed["'] \? ["']claimed["'] : ["']busy["']/, 'non-plain phase maps to busy/claimed')
assert.match(compose, /case 'busy':/, 'busy has its own message')
assert.match(compose, /case 'claimed':/, 'claimed has its own message')
assert.match(compose, /case 'blocked':/, 'blocked has its own message')
const messages = [...compose.matchAll(/case '(busy|claimed|blocked)':\s*\n\s*return '([^']+)'/g)].map(m => m[2])
assert.equal(messages.length, 3, 'three specific blocker messages')
assert.equal(new Set(messages).size, 3, 'blocker messages are distinct, not one generic copy')

// G12 queue: a busy/claimed composer queues the attach for the next editable window.
assert.match(client, /\bqueueAttach\(request\)/, 'bridge exposes a next-round attach queue')
assert.match(client, /queuedAttachTimeoutMs = (?:120_000|12e4)/, 'queue has a bounded lifetime')
assert.match(client, /attachBlocker\(pluginCtx\) !== null\) return\b/, 'queue waits for a clear composer')
assert.match(compose, /已排队/, 'IDE tells the user the attach was queued')
// G1: claimed uses the same queue path as busy (auto-insert after / chip clears).
assert.match(
	compose,
	/blocker === 'busy' \|\| blocker === 'claimed'/,
	'G1 claimed shares queueAttach with busy',
)
assert.match(
	compose,
	/输入框在 \/ 命令态，已排队/,
	'G1 claimed queue tells the user to clear the / chip',
)
// G9: offline / reconnect warn must precede the generic “no session” copy.
assert.match(
	compose,
	/connection\.state\.phase !== 'live'/,
	'G9 gates attach warns on connection phase before session blockers',
)
assert.match(compose, /连接未就绪/, 'G9 offline/reconnect copy is distinct')

// ---- G17: plugin claims IDE Explorer MIME → Chip (not text/plain path paste) ----
assert.match(client, /IDE_DND_MIME/, 'G17 adapter names IDE drag MIME constants')
assert.match(client, /CodeEditors/, 'G17 recognizes CodeEditors')
assert.match(client, /application\/vnd\.code\.uri-list/, 'G17 recognizes internal uri-list')
assert.match(client, /ResourceURLs/, 'G17 recognizes ResourceURLs')
assert.match(client, /installIdeMimeDropAdapter/, 'G17 installs a Host-plugin drop adapter')
assert.match(
	client,
	/document\.addEventListener\(["']drop["'], onDrop, true\)/,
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

// ---- G2: named quote (Diagnostics) shares atomic attachSelection path ----------
const commands = read('packages/workbench/src/vs/workbench/contrib/dsh/browser/commands/dshCommands.ts')
const attachImpl = read('packages/workbench/src/vs/workbench/contrib/dsh/browser/commands/dshAddToSession.ts')
assert.match(compose, /tryAtomicAttachSelection/, 'G2 shares atomic attach helper')
assert.match(compose, /attachNamedQuoteIntoDsh/, 'G2 keeps named-quote entry')
assert.match(
	compose,
	/if \(file !== undefined && typeof file\.path === 'string' && file\.path\.trim\(\)\.length > 0\) \{\s*return tryAtomicAttachSelection/,
	'G2 routes file-backed named quotes through atomic attach',
)

// ---- G3: diagnostics L… + QuotePreview path gate ------------------------------
assert.match(attachImpl, /detail: `L\$\{range\}`/, 'G3 diagnostics Quote summary carries L… detail')
assert.match(attachImpl, /lineStart, lineEnd/, 'G3 diagnostics chip carries line range')
const quotePreview = read('dsh/client/ui-primitives/src/client/QuotePreview.tsx')
assert.match(quotePreview, /isActivatableIdeFilePath/, 'G3 QuotePreview gates activate on filesystem path')
assert.match(quotePreview, /isActivatableIdeFilePath\(summary\.title\)/, 'G3 activate requires path-like title')
const quoteLib = read('dsh/client/ui-primitives/lib/client.js')
assert.match(quoteLib, /isActivatableIdeFilePath|ActivatableIdeFilePath/, 'G3 shipped ui-primitives lib carries path gate (rebuild after src)')

// ---- G4: watermark / tip no dead chat.open ------------------------------------
const watermark = read('packages/workbench/src/vs/workbench/browser/parts/editor/editorGroupWatermark.ts')
const tipCatalog = read('packages/workbench/src/vs/workbench/contrib/chat/browser/chatTipCatalog.ts')
assert.match(watermark, /id: 'dsh\.toggleChat'/, 'G4 watermark uses dsh.toggleChat')
assert.doesNotMatch(watermark, /workbench\.action\.chat\.open'/, 'G4 watermark has no chat.open id')
assert.match(tipCatalog, /command:dsh\.toggleChat/, 'G4 tip.planMode links dsh.toggleChat')
assert.doesNotMatch(
	tipCatalog,
	/command:workbench\.action\.chat\.open[?)]/,
	'G4 tip catalog has no chat.open command link',
)

// ---- IDE-DEF-07/08/09: floating portal visual edges (src + shipped lib) --------
const toastSrc = read('dsh/client/ui-primitives/src/client/Toast.tsx')
assert.match(toastSrc, /isDshIdeShell\(\) \? 0 : FADE_MS/, 'DEF-07 Toast skips fade lifetime under IDE shell')
assert.match(
	read('dsh/client/ui-primitives/src/client/Toast.module.css'),
	/\[data-dsh-floating-portal\]\) \.toast/,
	'DEF-07 Toast CSS disables portal opacity animation',
)
assert.match(
	read('dsh/client/ui-primitives/src/client/Modal.module.css'),
	/\[data-dsh-floating-portal\]\) \.dialog/,
	'DEF-07 Modal CSS disables portal opacity enter',
)
assert.match(
	read('dsh/client/ui-primitives/src/client/MenuSurface.module.css'),
	/\[data-dsh-floating-portal\]\) \.backing/,
	'DEF-08 MenuSurface opaque backing under floating portal (Win IDE)',
)
assert.match(quoteLib, /data-dsh-floating-portal/, 'DEF-07/08 shipped ui-primitives lib carries portal selectors')
const themeSrc = read('dsh/client/ui-theme/src/client/index.ts')
const themeLib = read('dsh/client/ui-theme/lib/client.js')
assert.match(themeSrc, /function themeStyleHost/, 'DEF-09 themeStyleHost reads theme roots not bare body')
assert.match(themeLib, /__DSH_IDE_THEME__/, 'DEF-09 shipped ui-theme lib reads __DSH_IDE_THEME__')

// ---- IDE-DEF-22/32: one Explorer drag must yield one reference -----------------
// `extractIdeDropReferences` previously merged CodeEditors with ResourceURLs and
// keyed de-duplication on path|range|kind, so one file arrived twice (with and
// without a selection range) and painted two identical chips.
const catalogClient = read('packages/host/catalog/client.js')
assert.match(
	catalogClient,
	/const editorRefs = editorsRaw \? await parseCodeEditorsPayload\(editorsRaw\) : \[\]/,
	'DEF-22 CodeEditors payload is parsed before deciding the source',
)
assert.match(
	catalogClient,
	/if \(editorRefs\.length > 0\) \{[\s\S]{0,220}?\} else \{/,
	'DEF-22 CodeEditors and ResourceURLs are mutually exclusive',
)
assert.match(
	catalogClient,
	/if \(seen\.has\(ref\.path\)\) return/,
	'DEF-22 references de-duplicate by path, not by path+range',
)

// IDE-DEF-23: folder kind must survive the drag, because a `file:` URI has no
// trailing slash and the bare `CodeFiles` path list cannot express "directory".
const explorerViewer = read('packages/workbench/src/vs/workbench/contrib/files/browser/views/explorerViewer.ts')
assert.match(
	explorerViewer,
	/application\/vnd\.dsh-ide\.resource-kinds/,
	'DEF-23 Explorer publishes the real kind beside the path list',
)
assert.match(
	explorerViewer,
	/kind: s\.isDirectory \? 'folder' : 'file'/,
	'DEF-23 published kind comes from the dragged stat, not a slash guess',
)
assert.match(
	catalogClient,
	/RESOURCE_KINDS: ["']application\/vnd\.dsh-ide\.resource-kinds["']/,
	'DEF-23 bridge reads the published kind MIME',
)
assert.match(
	catalogClient,
	/const published = resourceKinds\.get\(/,
	'DEF-23 a published kind outranks the per-decoder guess',
)

console.log('OK attach gaps: G13/G16/G12/G1/G9/G17 + G2/G3/G4 + DEF-07/08/09 + DEF-22/23')
