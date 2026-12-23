/**
 * Automatic IDE context (§1.1): short editor facts into systemPrompt.context,
 * and post-edit Problems back onto mutating tool results.
 *
 * ide.context is an inbox capability, not a model-facing tool.
 *
 * ## Desktop ⊥ IDE coexistence (IDE-DEF-34)
 *
 * `tools/pre-execute` and `tools/post-execute` run on the **shared** Host Agent
 * for both Desktop and IDE Conversation. Awaiting `inbox.ask` here stalls every
 * tool turn (including Desktop) while the IDE poller is live — Phase B of the
 * Desktop hang. Refresh / format / diagnostics therefore run fire-and-forget;
 * post-edit notices may not attach to the same tool result when the IDE is slow.
 *
 * Host isolation: capture inject services synchronously; never let refresh /
 * hook errors escape as uncaught rejections.
 */
import { hostSafePromise, reportPluginFault } from '../../shared/host-safe.ts'
import { CONTEXT_DIRTY_MIN_MS, CONTEXT_STALE_BEFORE_TOOL_MS, nextContextBackoffMs, shouldRefreshContext } from '../../kernel/capability/policy.ts'

const MUTATING_TOOLS = new Set(['write', 'edit', 'apply_patch'])
// Backoff / throttle constants now live in kernel/capability/policy.ts (M4 pure policy).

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
	/** AO-17 P0: window that last reported dirty (plan 33 §5.2: auto-context follows the DSH session workspace). */
	let lastDirtyWindowId: number | undefined
	let lastDirtyWorkspace: string | undefined
	const disposers = []

	async function refresh({ force = false } = {}) {
		if (disposed) return
		const now = Date.now()
		if (!shouldRefreshContext({ dirty, inFlight, ideLive, now, lastRefreshAt, nextAttemptAt, force })) return
		inFlight = true
		dirty = false
		try {
			const args = lastEditedPath.length > 0 ? { lastEditedPath } : {}
			// AO-17 P0: route ide.context to the window that reported the edit (target.windowId),
			// falling back to the focused window when no window identity is known yet.
			const exec = lastDirtyWindowId !== undefined
				? { timeoutMs: 20_000, target: { windowId: `win:${lastDirtyWindowId}`, ...(lastDirtyWorkspace ? { workspace: lastDirtyWorkspace } : {}) } }
				: { timeoutMs: 20_000 }
			const snap = await inbox.ask('ide.context', args, exec)
			cached = formatContextSnapshot(snap, lastEditedPath)
			lastRefreshAt = Date.now()
			nextAttemptAt = 0
			failureCount = 0
		} catch (error) {
			// Offline IDE: clear inject so we do not pretend last snapshot is live.
			cached = ''
			dirty = true
			failureCount += 1
			const backoff = nextContextBackoffMs(failureCount)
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
			// AO-17 P0: remember which window reported (per-window auto-context routing).
			if (typeof event.windowId === 'number') lastDirtyWindowId = event.windowId
			if (typeof event.workspace === 'string') lastDirtyWorkspace = event.workspace
			markDirty()
		}))
	}

	ctx.inject(['systemPrompt'], (injected) => {
		const systemPrompt = injected.systemPrompt
		if (!systemPrompt || typeof systemPrompt.context !== 'function') {
			reportPluginFault('L4/systemPrompt-inject', /* plain-error: local invariant message text preserved (H21) */ new Error('systemPrompt.context missing after inject'))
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
		// Kick a stale refresh without awaiting — Desktop tool turns must not
		// block on IDE inbox (IDE-DEF-34 coexistence).
		ownHook('tools/pre-execute', async (_exec, next) => {
			if (!disposed && ideLive && (dirty || Date.now() - lastRefreshAt > CONTEXT_STALE_BEFORE_TOOL_MS)) {
				void hostSafePromise('L4/pre-execute-context', refresh({ force: true }))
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

				lastEditedPath = path
				// No IDE long-poller: remember path for the next live snapshot,
				// skip format/diagnostics silently (do not pay no-taker grace).
				if (!ideLive) return decision

				// Fire-and-forget: do not await inbox on the shared Agent turn.
				// Same-turn tool-result notices are best-effort only (coexistence).
				void hostSafePromise('L4/post-edit', (async () => {
					try {
						await inbox.ask('ide.format', { path }, { timeoutMs: 20_000, signal: exec.signal })
					} catch (error) {
						const detail = String(error?.message ?? error).slice(0, 160)
						trace(`post-edit format skipped: ${detail}`)
					}
					try {
						await inbox.ask(
							'ide.diagnostics',
							{ path, waitStable: true },
							{ timeoutMs: 15_000, signal: exec.signal },
						)
					} catch (error) {
						const detail = String(error?.message ?? error).slice(0, 160)
						trace(`post-edit diagnostics skipped: ${detail}`)
					}
					if (!disposed) await refresh({ force: true })
				})())

				return decision
			} catch (error) {
				reportPluginFault('L4/post-execute', error)
				return result
			}
		})
		trace('ide post-edit format+diagnostics hook registered (non-blocking)')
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

/**
 * Token/context footprint: field + list + total caps (WI-038).
 * Stage-5 optimization: the snapshot is injected on every user message, so keep
 * the typical case short (active file + cursor/selection + a few editors) and
 * the widest legal case bounded. The active file is not repeated in the
 * Open-editors list: its path and cursor already appear on the Active-file line.
 */
const CONTEXT_FIELD_LIMIT = 160
const CONTEXT_LIST_ITEM_LIMIT = 80
const CONTEXT_MAX_OPEN_EDITORS = 4
const CONTEXT_MAX_FOLDERS = 2
/**
 * Below the widest legal untruncated snapshot (873 chars with these caps) so the
 * truncated branch stays reachable from a legal snapshot (WI-046), and well
 * inside the widest-case budget (≤ 320 heuristic tokens).
 */
const CONTEXT_TOTAL_LIMIT = 720
const CONTEXT_TRUNCATED = '…(truncated)'

const clipContextText = (value, max) => {
	const text = typeof value === 'string' ? value : ''
	return text.length <= max ? text : `${text.slice(0, max - 1)}…`
}
const contextListItem = (value) => {
	if (typeof value === 'string') return value
	if (value && typeof value === 'object') {
		const candidate = value.path ?? value.name
		if (typeof candidate === 'string') return candidate
	}
	return ''
}
/** Exported only as a probe seam; auto-context calls it internally. */
export function formatContextSnapshot(snap, editedPath = '') {
	if (snap === null || typeof snap !== 'object') return ''
	const lines = ['[DSH-IDE editor]']
	if (typeof snap.activeFile === 'string' && snap.activeFile.length > 0) {
		const cursor = snap.cursor && typeof snap.cursor === 'object'
			? `:${snap.cursor.line}:${snap.cursor.column}`
			: ''
		lines.push(clipContextText(`Active file: ${snap.activeFile}${cursor}`, CONTEXT_FIELD_LIMIT))
	}
	const lastEdited = typeof snap.lastEditedPath === 'string' && snap.lastEditedPath.length > 0
		? snap.lastEditedPath
		: editedPath
	if (typeof lastEdited === 'string' && lastEdited.length > 0) {
		lines.push(clipContextText(`Last edited: ${lastEdited}`, CONTEXT_FIELD_LIMIT))
	}
	const sel = snap.selection
	if (sel && typeof sel === 'object'
		&& Number.isFinite(sel.startLine) && Number.isFinite(sel.endLine)
		&& !(sel.startLine === sel.endLine && sel.startColumn === sel.endColumn)) {
		const same = sel.startLine === sel.endLine
		lines.push(clipContextText(same
			? `Selection: L${sel.startLine}:${sel.startColumn}-${sel.endColumn}`
			: `Selection: L${sel.startLine}:${sel.startColumn}-L${sel.endLine}:${sel.endColumn}`, CONTEXT_FIELD_LIMIT))
	}
	if (Array.isArray(snap.openEditors)) {
		// Filter invalid slots before capping count so garbage does not crowd out real paths (WI-045).
		// Drop the active file: its path + cursor are already on the Active-file line (stage-5 token cut).
		const activeEditor = typeof snap.activeFile === 'string' ? snap.activeFile : ''
		const editors = snap.openEditors
			.map(value => contextListItem(value))
			.filter(value => value.length > 0 && (activeEditor.length === 0 || value !== activeEditor))
			.map(value => clipContextText(value, CONTEXT_LIST_ITEM_LIMIT))
			.slice(0, CONTEXT_MAX_OPEN_EDITORS)
		if (editors.length > 0) lines.push(`Open editors: ${editors.join(', ')}`)
	}
	if (Array.isArray(snap.folders)) {
		const folders = snap.folders
			.map(value => clipContextText(contextListItem(value), CONTEXT_LIST_ITEM_LIMIT))
			.filter(Boolean)
			.slice(0, CONTEXT_MAX_FOLDERS)
		if (folders.length > 0) lines.push(`Folders: ${folders.join(' | ')}`)
	}
	const joined = lines.join('\n')
	return joined.length <= CONTEXT_TOTAL_LIMIT
		? joined
		: `${joined.slice(0, CONTEXT_TOTAL_LIMIT - CONTEXT_TRUNCATED.length)}${CONTEXT_TRUNCATED}`
}
