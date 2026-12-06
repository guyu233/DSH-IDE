/**
 * Automatic IDE context (§1.1): short editor facts into systemPrompt.context,
 * and post-edit Problems back onto mutating tool results.
 *
 * ide.context is an inbox capability, not a model-facing tool.
 */

const MUTATING_TOOLS = new Set(['write', 'edit', 'apply_patch'])
/** Slow heartbeat; dirty flag (post-edit / folders) triggers an early refresh. */
const CONTEXT_REFRESH_MS = 15_000
const CONTEXT_DIRTY_MIN_MS = 1_200
const DIAG_SETTLE_MS = 900
/** Spill diagnostics text into Host spillStore when longer than this. */
const DIAG_SPILL_CHARS = 6_000

/**
 * @param {import('@deepseek-ai/cordis').Context} ctx
 * @param {{ ask: (capability: string, args?: unknown, exec?: object) => Promise<unknown> }} inbox
 * @param {(line: string) => void} trace
 * @param {{ onFolders?: (folders: string[]) => void }} [options]
 * @returns {() => void}
 */
export function installIdeAutoContext(ctx, inbox, trace, options = {}) {
	let cached = ''
	let disposed = false
	let dirty = true
	let inFlight = false
	let lastRefreshAt = 0
	const disposers = []
	const onFolders = typeof options.onFolders === 'function' ? options.onFolders : null

	async function refresh({ force = false } = {}) {
		if (disposed || inFlight) return
		const now = Date.now()
		if (!force && !dirty && now - lastRefreshAt < CONTEXT_REFRESH_MS) return
		if (!force && dirty && now - lastRefreshAt < CONTEXT_DIRTY_MIN_MS) return
		inFlight = true
		dirty = false
		try {
			const snap = await inbox.ask('ide.context', {}, { timeoutMs: 8_000 })
			cached = formatContextSnapshot(snap)
			lastRefreshAt = Date.now()
			if (onFolders && snap && typeof snap === 'object' && Array.isArray(snap.folders)) {
				const paths = snap.folders
					.map((row) => (typeof row?.path === 'string' ? row.path : null))
					.filter(Boolean)
				if (paths.length > 0) onFolders(paths)
			}
		} catch {
			// Keep last good snapshot; empty means "nothing to inject".
			dirty = true
		} finally {
			inFlight = false
		}
	}

	const markDirty = () => {
		dirty = true
		void refresh({ force: false })
	}

	const timer = setInterval(() => {
		void refresh({ force: true })
	}, CONTEXT_REFRESH_MS)
	void refresh({ force: true })
	disposers.push(() => clearInterval(timer))

	ctx.inject(['systemPrompt'], () => {
		disposers.push(ctx.systemPrompt.context({
			name: 'dsh-ide:editor',
			order: 450,
			required: false,
			interpolate: false,
			text: () => cached,
		}))
		trace('ide auto-context registered on systemPrompt')
	})

	ctx.inject(['tools'], () => {
		disposers.push(ctx.on('tools/post-execute', async (exec, result, next) => {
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
				const block = await maybeSpillDiagnostics(ctx, exec, path, formatted, trace)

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
		}))
		trace('ide post-edit format+diagnostics hook registered')
	})

	return () => {
		disposed = true
		for (const dispose of disposers.splice(0)) {
			try {
				dispose()
			} catch {
				/* ignore */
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
