/**
 * Automatic IDE context (§1.1): short editor facts into systemPrompt.context,
 * and post-edit Problems back onto mutating tool results.
 *
 * ide.context is an inbox capability, not a model-facing tool.
 *
 * Host isolation: capture inject services synchronously; never let refresh /
 * hook errors escape as uncaught rejections.
 */
import { hostSafePromise, reportPluginFault } from '../shared/host-safe.mjs'

const MUTATING_TOOLS = new Set(['write', 'edit', 'apply_patch'])
/**
 * Minimum spacing for a dirty-triggered refresh. There is no heartbeat: the IDE
 * pushes `ide.context.dirty` on editor/cursor/selection changes (coalesced at
 * 400 ms) and every tool pre-execute refreshes a stale snapshot, so a timer
 * would only burn idle CPU.
 */
const CONTEXT_DIRTY_MIN_MS = 400
/** A tool run is the last resort for staleness when no dirty notify arrived. */
const CONTEXT_STALE_BEFORE_TOOL_MS = 1_500
/** Failed asks back off so a closed IDE does not cost a request every heartbeat. */
const CONTEXT_RETRY_MAX_MS = 5 * 60_000
/** Spill diagnostics text into Host spillStore when longer than this. */
const DIAG_SPILL_CHARS = 6_000

/**
 * @param {import('@deepseek-ai/cordis').Context} ctx
 * @param {{
 *   ask: (capability: string, args?: unknown, exec?: object) => Promise<unknown>,
 *   subscribePresence?: (listener: (live: boolean) => void) => () => void,
 *   subscribeNotify?: (listener: (event: { kind: string }) => void) => () => void,
 * }} inbox
 * @param {(line: string) => void} trace
 * @returns {() => void}
 */
export function installIdeAutoContext(ctx, inbox, trace) {
	let cached = ''
	let disposed = false
	let dirty = true
	let inFlight = false
	let lastRefreshAt = 0
	let nextAttemptAt = 0
	let failureCount = 0
	/** Mirror inbox IDE long-poll presence; never force-ask before a poller exists. */
	let ideLive = false
	/** Last path mutated by a write/edit tool — echoed into systemPrompt.context. */
	let lastEditedPath = ''
	const disposers = []

	async function refresh({ force = false } = {}) {
		if (disposed || inFlight || !ideLive) return
		const now = Date.now()
		if (!force && now < nextAttemptAt) return
		if (!force && !dirty) return
		if (!force && dirty && now - lastRefreshAt < CONTEXT_DIRTY_MIN_MS) return
		inFlight = true
		dirty = false
		try {
			const args = lastEditedPath.length > 0 ? { lastEditedPath } : {}
			const snap = await inbox.ask('ide.context', args, { timeoutMs: 20_000 })
			cached = formatContextSnapshot(snap, lastEditedPath)
			lastRefreshAt = Date.now()
			nextAttemptAt = 0
			failureCount = 0
		} catch (error) {
			// Offline IDE: clear inject so we do not pretend last snapshot is live.
			cached = ''
			dirty = true
			failureCount += 1
			const backoff = Math.min(CONTEXT_RETRY_MAX_MS, CONTEXT_DIRTY_MIN_MS * 2 ** Math.min(failureCount + 2, 8))
			nextAttemptAt = Date.now() + backoff
			// Keep the first failure and occasional reminders; the IDE being
			// closed is normal and must not fill the trace log.
			if (failureCount === 1 || failureCount % 20 === 0) {
				trace(`ide.context refresh failed (${failureCount}): ${error?.message ?? error}`)
			}
		} finally {
			inFlight = false
		}
	}

	const markDirty = () => {
		dirty = true
		if (!ideLive) return
		void hostSafePromise('L4/auto-context-refresh', refresh({ force: false }))
	}

	// ide.* tools already wait on subscribePresence; auto-context must too —
	// a force boot ask before AfterRestored starts the inbox poller fails the
	// 2s no-taker grace and leaves systemPrompt empty until a later heartbeat.
	if (typeof inbox.subscribePresence === 'function') {
		disposers.push(inbox.subscribePresence((live) => {
			ideLive = live === true
			if (!ideLive) {
				cached = ''
				dirty = true
				return
			}
			void hostSafePromise('L4/auto-context-boot', refresh({ force: true }))
		}))
	} else {
		ideLive = true
		void hostSafePromise('L4/auto-context-boot', refresh({ force: true }))
	}

	// IDE editor-context push → dirty refresh (4s heartbeat remains idle fallback).
	if (typeof inbox.subscribeNotify === 'function') {
		disposers.push(inbox.subscribeNotify((event) => {
			if (event?.kind !== 'ide.context.dirty') return
			markDirty()
		}))
	}

	ctx.inject(['systemPrompt'], (injected) => {
		const systemPrompt = injected.systemPrompt
		if (!systemPrompt || typeof systemPrompt.context !== 'function') {
			reportPluginFault('L4/systemPrompt-inject', new Error('systemPrompt.context missing after inject'))
			return
		}
		// Owned by the inject scope: a systemPrompt re-injection re-runs this
		// callback, and an outer-ctx disposer would stack a second context.
		injected.effect(() => systemPrompt.context({
			name: 'dsh-ide:editor',
			order: 450,
			required: false,
			interpolate: false,
			text: () => cached,
		}), 'dsh-ide: auto context prompt')
		trace('ide auto-context registered on systemPrompt')
	})

	ctx.inject(['tools'], (injected) => {
		/** Each hook is owned by the inject scope so a tools re-injection replaces it. */
		const ownHook = (event, listener) => injected.effect(
			() => injected.on(event, listener),
			`dsh-ide: auto context ${event}`,
		)
		// Refresh editor facts before the first tool in a turn so systemPrompt
		// is not stale relative to the file the model is about to touch.
		ownHook('tools/pre-execute', async (_exec, next) => {
			try {
				if (!disposed && ideLive && (dirty || Date.now() - lastRefreshAt > CONTEXT_STALE_BEFORE_TOOL_MS)) {
					await refresh({ force: true })
				}
			} catch (error) {
				reportPluginFault('L4/pre-execute-context', error)
			}
			return next()
		})
		ownHook('tools/post-execute', async (exec, result, next) => {
			try {
				const decision = await next()
				if (disposed) return decision
				if (!MUTATING_TOOLS.has(exec.name)) return decision
				if (decision?.kind !== 'accept') return decision
				if (result?.isError === true) return decision

				const path = pathFromToolArgs(exec)
				if (path === undefined) return decision

				try {
					lastEditedPath = path
					// No IDE long-poller: format/diagnostics cannot be served, and
					// asking would pay the inbox no-taker grace on every write.
					// Remember the path for the next live snapshot, skip silently.
					if (!ideLive) return decision
					/** @type {string[]} */
					const notices = []
					// Contract: write-after format is a hook, not an ide.* model tool.
					try {
						await inbox.ask('ide.format', { path }, { timeoutMs: 20_000, signal: exec.signal })
					} catch (error) {
						const detail = String(error?.message ?? error).slice(0, 160)
						trace(`post-edit format skipped: ${detail}`)
						notices.push(`[IDE] post-edit format skipped for ${path}: ${detail}`)
					}

					// ROOT: IDE settles markers on IMarkerService events (waitStable).
					const report = await inbox.ask(
						'ide.diagnostics',
						{ path, waitStable: true },
						{ timeoutMs: 15_000, signal: exec.signal },
					)
					if (disposed) return decision
					await refresh({ force: true })
					const formatted = formatDiagnosticsBlock(path, report)
					const parts = [...notices]
					if (formatted !== undefined) {
						parts.push(await maybeSpillDiagnostics(injected, exec, path, formatted, trace))
					}
					if (parts.length === 0) return decision
					return appendToolNotice(decision, result, parts.join('\n'))
				} catch (error) {
					const detail = String(error?.message ?? error).slice(0, 160)
					trace(`post-edit diagnostics skipped: ${detail}`)
					return appendToolNotice(
						decision,
						result,
						`[IDE] post-edit diagnostics skipped for ${path}: ${detail}`,
					)
				}
			} catch (error) {
				reportPluginFault('L4/post-execute', error)
				return result
			}
		})
		trace('ide post-edit format+diagnostics hook registered')
	})

	return () => {
		disposed = true
		for (const dispose of disposers.splice(0)) {
			try {
				dispose()
			} catch (error) {
				reportPluginFault('L4/auto-context-dispose', error)
			}
		}
	}
}

/**
 * Append a short visible notice onto an accepted tool decision (G7).
 * @param {{ kind?: string, content?: unknown }} decision
 * @param {{ content?: unknown } | undefined} result
 * @param {string} notice
 */
function appendToolNotice(decision, result, notice) {
	const base = Array.isArray(decision?.content)
		? decision.content
		: (Array.isArray(result?.content) ? result.content : [])
	return {
		kind: 'accept',
		content: [...base, { type: 'text', text: notice }],
	}
}

function pathFromToolArgs(exec) {
	let args = exec?.arguments
	if (typeof args === 'string') {
		try {
			args = JSON.parse(args)
		} catch {
			return undefined
		}
	}
	if (args === null || typeof args !== 'object') return undefined
	for (const key of ['path', 'file_path', 'filePath']) {
		const value = args[key]
		if (typeof value === 'string' && value.trim()) return value.trim()
	}
	return undefined
}

function formatContextSnapshot(snap, editedPath = '') {
	if (snap === null || typeof snap !== 'object') return ''
	const lines = ['[DSH-IDE editor]']
	if (typeof snap.activeFile === 'string' && snap.activeFile.length > 0) {
		const cursor = snap.cursor && typeof snap.cursor === 'object'
			? `:${snap.cursor.line}:${snap.cursor.column}`
			: ''
		lines.push(`Active file: ${snap.activeFile}${cursor}`)
	}
	const lastEdited = typeof snap.lastEditedPath === 'string' && snap.lastEditedPath.length > 0
		? snap.lastEditedPath
		: editedPath
	if (typeof lastEdited === 'string' && lastEdited.length > 0) {
		lines.push(`Last edited: ${lastEdited}`)
	}
	const sel = snap.selection
	if (sel && typeof sel === 'object'
		&& Number.isFinite(sel.startLine) && Number.isFinite(sel.endLine)
		&& !(sel.startLine === sel.endLine && sel.startColumn === sel.endColumn)) {
		const same = sel.startLine === sel.endLine
		lines.push(same
			? `Selection: L${sel.startLine}:${sel.startColumn}-${sel.endColumn}`
			: `Selection: L${sel.startLine}:${sel.startColumn}-L${sel.endLine}:${sel.endColumn}`)
	}
	if (Array.isArray(snap.openEditors) && snap.openEditors.length > 0) {
		lines.push(`Open editors: ${snap.openEditors.slice(0, 12).join(', ')}`)
	}
	if (Array.isArray(snap.folders) && snap.folders.length > 0) {
		lines.push(`Folders: ${snap.folders.map(f => f.path ?? f.name).filter(Boolean).join(' | ')}`)
	}
	return lines.length > 1 ? lines.join('\n') : ''
}

function formatDiagnosticsBlock(path, report) {
	if (report === null || typeof report !== 'object') return undefined
	const items = Array.isArray(report.items) ? report.items : []
	if (items.length === 0) return undefined
	const lines = items.slice(0, 30).map((item) => {
		const sev = item.severity === 'error' ? 'error' : 'warning'
		return `- L${item.startLine} [${sev}] ${item.message}`
	})
	const more = report.truncated || items.length < (report.count ?? items.length)
		? `\n(…${Math.max(0, (report.count ?? items.length) - lines.length)} more)`
		: ''
	return `\n[IDE diagnostics for ${path} — ${report.count ?? items.length}]\n${lines.join('\n')}${more}`
}

/**
 * Prefer Host spillStore for large diagnostic blobs (Cursor dynamic-context style).
 * Falls back to truncated inline text when spill is unavailable.
 */
async function maybeSpillDiagnostics(ctx, exec, path, block, trace) {
	if (typeof block !== 'string' || block.length <= DIAG_SPILL_CHARS) {
		return block
	}
	const spillStore = typeof ctx.get === 'function' ? ctx.get('spillStore') : undefined
	if (!spillStore || typeof spillStore.saveText !== 'function') {
		const keep = block.slice(0, DIAG_SPILL_CHARS)
		return `${keep}\n…(truncated; install dsh-spill-local for full diagnostics spill)`
	}
	try {
		const owner = exec?.sessionId ?? exec?.owner ?? exec?.agentId ?? 'dsh-ide'
		const ref = await spillStore.saveText({
			owner,
			source: { kind: 'tool', toolName: exec?.name ?? 'ide.diagnostics', callId: exec?.id ?? exec?.callId, label: `IDE diagnostics ${path}` },
			suggestedName: `ide-diagnostics-${safeFilePart(path)}.txt`,
			content: block,
		})
		const locator = ref?.locator ?? ref?.path ?? ref
		const hint = ref?.retrievalHint ?? ref?.hint ?? 'Use Host spill retrieval / read the spilled artifact.'
		return `[IDE diagnostics for ${path} — spilled ${block.length} chars]\nlocator: ${locator}\n${hint}`
	} catch (error) {
		trace(`diagnostics spill failed: ${error?.message ?? error}`)
		return `${block.slice(0, DIAG_SPILL_CHARS)}\n…(truncated after spill failure)`
	}
}

function safeFilePart(path) {
	return String(path).replace(/[^\w.-]+/g, '_').slice(0, 80) || 'file'
}
