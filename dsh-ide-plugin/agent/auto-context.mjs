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
/** Slow heartbeat; dirty flag (post-edit) triggers an early refresh. */
const CONTEXT_REFRESH_MS = 15_000
const CONTEXT_DIRTY_MIN_MS = 1_200
/** Failed asks back off so a closed IDE does not cost a request every heartbeat. */
const CONTEXT_RETRY_MAX_MS = 5 * 60_000
const DIAG_SETTLE_MS = 900
/** Spill diagnostics text into Host spillStore when longer than this. */
const DIAG_SPILL_CHARS = 6_000

/**
 * @param {import('@deepseek-ai/cordis').Context} ctx
 * @param {{ ask: (capability: string, args?: unknown, exec?: object) => Promise<unknown> }} inbox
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
	const disposers = []

	async function refresh({ force = false } = {}) {
		if (disposed || inFlight || !ideLive) return
		const now = Date.now()
		if (!force && now < nextAttemptAt) return
		if (!force && !dirty && now - lastRefreshAt < CONTEXT_REFRESH_MS) return
		if (!force && dirty && now - lastRefreshAt < CONTEXT_DIRTY_MIN_MS) return
		inFlight = true
		dirty = false
		try {
			const snap = await inbox.ask('ide.context', {}, { timeoutMs: 20_000 })
			cached = formatContextSnapshot(snap)
			lastRefreshAt = Date.now()
			nextAttemptAt = 0
			failureCount = 0
		} catch (error) {
			// Offline IDE: clear inject so we do not pretend last snapshot is live.
			cached = ''
			dirty = true
			failureCount += 1
			const backoff = Math.min(CONTEXT_RETRY_MAX_MS, CONTEXT_REFRESH_MS * 2 ** Math.min(failureCount - 1, 5))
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

	const timer = setInterval(() => {
		if (!ideLive) return
		void hostSafePromise('L4/auto-context-heartbeat', refresh())
	}, CONTEXT_REFRESH_MS)
	disposers.push(() => clearInterval(timer))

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

	ctx.inject(['systemPrompt'], (injected) => {
		const systemPrompt = injected.systemPrompt
		if (!systemPrompt || typeof systemPrompt.context !== 'function') {
			reportPluginFault('L4/systemPrompt-inject', new Error('systemPrompt.context missing after inject'))
			return
		}
		disposers.push(systemPrompt.context({
			name: 'dsh-ide:editor',
			order: 450,
			required: false,
			interpolate: false,
			text: () => cached,
		}))
		trace('ide auto-context registered on systemPrompt')
	})

	ctx.inject(['tools'], (injected) => {
		disposers.push(injected.on('tools/post-execute', async (exec, result, next) => {
			try {
				const decision = await next()
				if (disposed) return decision
				if (!MUTATING_TOOLS.has(exec.name)) return decision
				if (decision?.kind !== 'accept') return decision
				if (result?.isError === true) return decision

				const path = pathFromToolArgs(exec)
				if (path === undefined) return decision

				try {
					// Contract: write-after format is a hook, not an ide.* model tool.
					try {
						await inbox.ask('ide.format', { path }, { timeoutMs: 20_000, signal: exec.signal })
					} catch (error) {
						trace(`post-edit format skipped: ${error?.message ?? error}`)
					}

					await sleep(DIAG_SETTLE_MS)
					if (disposed) return decision
					markDirty()
					const report = await inbox.ask('ide.diagnostics', { path }, { timeoutMs: 12_000, signal: exec.signal })
					const formatted = formatDiagnosticsBlock(path, report)
					if (formatted === undefined) return decision
					const block = await maybeSpillDiagnostics(injected, exec, path, formatted, trace)

					const base = Array.isArray(decision.content)
						? decision.content
						: (Array.isArray(result?.content) ? result.content : [])
					return {
						kind: 'accept',
						content: [...base, { type: 'text', text: block }],
					}
				} catch (error) {
					trace(`post-edit diagnostics skipped: ${error?.message ?? error}`)
					return decision
				}
			} catch (error) {
				reportPluginFault('L4/post-execute', error)
				return result
			}
		}))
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

function formatContextSnapshot(snap) {
	if (snap === null || typeof snap !== 'object') return ''
	const lines = ['[DSH-IDE editor]']
	if (typeof snap.activeFile === 'string' && snap.activeFile.length > 0) {
		const cursor = snap.cursor && typeof snap.cursor === 'object'
			? `:${snap.cursor.line}:${snap.cursor.column}`
			: ''
		lines.push(`Active file: ${snap.activeFile}${cursor}`)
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

function sleep(ms) {
	return new Promise(resolve => setTimeout(resolve, ms))
}
