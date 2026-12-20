/**
 * W4.1 M4 — 能力借用/降级的纯策略（自 auto-context.ts / command-bus.ts 抽取）。
 *
 * No IO, no DSH import. Constants/formulas unchanged (W3 semantics).
 */

/** Minimum spacing for a dirty-triggered refresh (auto-context.ts:27). */
export const CONTEXT_DIRTY_MIN_MS = 400
/** A tool run is the last resort for staleness when no dirty notify arrived. */
export const CONTEXT_STALE_BEFORE_TOOL_MS = 1_500
/** Failed asks back off so a closed IDE does not cost a request every heartbeat. */
export const CONTEXT_RETRY_MAX_MS = 5 * 60_000

/** Backoff after failureCount consecutive failed ide.context refreshes. */
export function nextContextBackoffMs(failureCount: number): number {
	return Math.min(CONTEXT_RETRY_MAX_MS, CONTEXT_DIRTY_MIN_MS * 2 ** Math.min(failureCount + 2, 8))
}

export interface ContextRefreshState {
	dirty: boolean
	inFlight: boolean
	ideLive: boolean
	now: number
	lastRefreshAt: number
	nextAttemptAt: number
	force?: boolean
}

/** The auto-context refresh gate (previously inline in auto-context.ts:57-63). */
export function shouldRefreshContext(state: ContextRefreshState): boolean {
	if (state.inFlight || !state.ideLive) return false
	if (state.force === true) return true
	if (state.now < state.nextAttemptAt) return false
	if (!state.dirty) return false
	if (state.now - state.lastRefreshAt < CONTEXT_DIRTY_MIN_MS) return false
	return true
}

export type InboxErrorCode = 'surface-unavailable' | 'cancelled' | 'timeout' | 'degraded' | 'internal'

/** H21=A: DshIdeError code -> the frozen top-level inbox code (the code table is the truth). */
const INBOX_ERROR_CODE_MAP: Readonly<Record<string, InboxErrorCode>> = {
	'inbox.no-taker': 'surface-unavailable',
	'inbox.disposed': 'surface-unavailable',
	'inbox.cancelled': 'cancelled',
	'inbox.timeout': 'timeout',
	'inbox.queue-full': 'degraded',
}

/** Classify an inbox.ask rejection into the frozen top-level code: by typed code first. */
export function classifyInboxError(error: unknown): InboxErrorCode {
	const code = typeof (error as { code?: unknown } | null)?.code === 'string' ? (error as { code: string }).code : null
	if (code !== null && code in INBOX_ERROR_CODE_MAP) return INBOX_ERROR_CODE_MAP[code]
	if (code !== null && code.startsWith('inbox.')) return 'internal'
	// Foreign (non-typed) error values: conservative message fallback keeps the
	// classifyInboxError contract for arbitrary Error throws in current probes.
	const text = error instanceof Error ? error.message : String(error)
	if (text.includes('no editor peer is polling')) return 'surface-unavailable'
	if (text.includes('was cancelled')) return 'cancelled'
	if (text.includes('did not answer')) return 'timeout'
	if (text.includes('inbox is disposed')) return 'surface-unavailable'
	if (text.includes('queue is full')) return 'degraded'
	return 'internal'
}
