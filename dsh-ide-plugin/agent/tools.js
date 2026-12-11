/**
 * Model-facing `ide_*` tools (capability catalog §2, M4).
 *
 * Seven approved tools, all `deferLoading: true`. Each is a thin inbox
 * capability wrapper — no IDE logic lives here:
 *
 *   ide_diagnostics     IDE-only   Problems
 *   ide_buffers         IDE-only   dirty buffers
 *   ide_open_diff       IDE-only   Diff review
 *   ide_test_failures   IDE-only   Testing failures
 *   ide_search_view     IDE-only   Search slice
 *   ide_scm_status      Shared     SCM short status
 *   ide_terminal_tail   Shared     read-only human terminal tail (never executes)
 *
 * "Shared" tools stay registered when no IDE is live and answer with a
 * structured `unavailable` result instead of failing the call; "IDE-only"
 * tools are only mounted while an editor peer is polling (presence gate).
 *
 * Boundary: this module must not import peer/ or launch/ (L4 ↛ L3/L2).
 *
 * @see docs/DSH-IDE-给DSH补充能力.md §2
 */

/** Tool names, in catalog order. Exported for the registration probe. */
export const IDE_TOOL_NAMES = Object.freeze([
	'ide_diagnostics',
	'ide_buffers',
	'ide_open_diff',
	'ide_test_failures',
	'ide_search_view',
	'ide_scm_status',
	'ide_terminal_tail',
])

/** Capability each tool asks for on the inbox. */
const CAPABILITY = Object.freeze({
	ide_diagnostics: 'ide.diagnostics',
	ide_buffers: 'ide.buffers',
	ide_open_diff: 'ide.showDiff',
	ide_test_failures: 'ide.testFailures',
	ide_search_view: 'ide.searchView',
	ide_scm_status: 'ide.scmStatus',
	ide_terminal_tail: 'ide.terminalTail',
})

/** Tools that may be registered without a live IDE. */
const SHARED_TOOLS = new Set(['ide_scm_status', 'ide_terminal_tail'])

/**
 * @param {{ register: (tool: unknown) => () => void }} tools Cordis tools service, captured
 *   synchronously inside `ctx.inject(['tools'], …)`.
 * @param {{
 *   ask: (capability: string, args?: unknown, exec?: { signal?: AbortSignal }) => Promise<unknown>,
 *   isLive?: () => boolean,
 * }} inbox
 * @param {{ defineTool: Function }} api `@deepseek-ai/dsh-tools`
 * @returns {() => void} disposer withdrawing every registration
 */
export function registerIdeTools(tools, inbox, api) {
	if (!tools || typeof tools.register !== 'function') {
		throw new Error('dsh-ide: registerIdeTools requires inject-scoped tools.register')
	}
	const defineTool = api?.defineTool
	if (typeof defineTool !== 'function') {
		throw new Error('dsh-ide: registerIdeTools requires @deepseek-ai/dsh-tools defineTool')
	}

	const disposers = []
	const register = (definition) => {
		const dispose = tools.register(definition)
		if (typeof dispose === 'function') disposers.push(dispose)
	}

	const ask = (name, args, exec) => inbox.ask(CAPABILITY[name], args, exec)

	// ---- IDE-only: Problems -------------------------------------------------
	register(defineTool({
		name: 'ide_diagnostics',
		description: 'Read IDE Problems for one file or the whole workspace. Read-only.',
		deferLoading: true,
		parameters: {
			path: { type: 'string', description: 'Workspace-relative file path. Omit for the active file.' },
			scope: { type: 'string', enum: ['file', 'workspace'], description: 'Defaults to file.' },
			waitStable: { type: 'boolean', description: 'Wait for editor marker events to settle before reading.' },
		},
		output: {
			schema: { type: 'object', additionalProperties: true },
			render: () => [{ type: 'text', text: 'IDE diagnostics read.' }],
		},
		async execute(args, exec) {
			return ask('ide_diagnostics', args ?? {}, exec)
		},
	}))

	// ---- IDE-only: dirty buffers -----------------------------------
	register(defineTool({
		name: 'ide_buffers',
		description: 'List dirty (unsaved) IDE buffers, or read one dirty buffer by path. Read-only.',
		deferLoading: true,
		parameters: {
			path: { type: 'string', description: 'Workspace-relative path of one dirty buffer.' },
		},
		output: {
			schema: { type: 'object', additionalProperties: true },
			render: () => [{ type: 'text', text: 'IDE buffers read.' }],
		},
		async execute(args, exec) {
			return ask('ide_buffers', args ?? {}, exec)
		},
	}))

	// ---- IDE-only: diff review ---------------------------------
	register(defineTool({
		name: 'ide_open_diff',
		description: 'Open a Diff review in the IDE for a proposed file change. Does not write the file.',
		deferLoading: true,
		parameters: {
			path: { type: 'string', required: true, description: 'Workspace-relative file path.' },
			original: { type: 'string', description: 'Original text. Omit for an empty buffer.' },
			modified: { type: 'string', required: true, description: 'Proposed text.' },
			title: { type: 'string', description: 'Optional tab title.' },
		},
		output: {
			schema: { type: 'object', additionalProperties: true },
			render: () => [{ type: 'text', text: 'Diff opened in the IDE.' }],
		},
		async execute(args, exec) {
			return ask('ide_open_diff', args ?? {}, exec)
		},
	}))

	// ---- IDE-only: test failures -----------------------------------
	register(defineTool({
		name: 'ide_test_failures',
		description: 'Read failures from the last completed IDE test run. Never starts a run.',
		deferLoading: true,
		parameters: {
			limit: { type: 'integer', description: 'Maximum failures to return. Defaults to 50.' },
		},
		output: {
			schema: { type: 'object', additionalProperties: true },
			render: () => [{ type: 'text', text: 'IDE test failures read.' }],
		},
		async execute(args, exec) {
			return ask('ide_test_failures', args ?? {}, exec)
		},
	}))

	// ---- IDE-only: search view slice ---------------------------------------
	register(defineTool({
		name: 'ide_search_view',
		description: 'Read the current IDE Search view slice. Never starts a search.',
		deferLoading: true,
		parameters: {
			limit: { type: 'integer', description: 'Maximum matches to return. Defaults to 30.' },
		},
		output: {
			schema: { type: 'object', additionalProperties: true },
			render: () => [{ type: 'text', text: 'IDE search view read.' }],
		},
		async execute(args, exec) {
			return ask('ide_search_view', args ?? {}, exec)
		},
	}))

	// ---- Shared: SCM short status ----------------------------------
	register(defineTool({
		name: 'ide_scm_status',
		description: 'Short IDE source-control status: repository and change-group counts. Read-only.',
		deferLoading: true,
		parameters: {
			maxRepositories: { type: 'integer', description: 'Maximum repositories to describe. Defaults to 8.' },
		},
		output: {
			schema: { type: 'object', additionalProperties: true },
			render: () => [{ type: 'text', text: 'IDE source-control status read.' }],
		},
		async execute(args, exec) {
			try {
				return await ask('ide_scm_status', args ?? {}, exec)
			} catch (error) {
				return { available: false, reason: String(error?.message ?? error) }
			}
		},
	}))

	// ---- Shared: read-only terminal tail -----------------------------------
	register(defineTool({
		name: 'ide_terminal_tail',
		description: 'Read the tail of the human terminal buffer. Never sends input or executes commands.',
		deferLoading: true,
		parameters: {
			lines: { type: 'integer', description: 'Number of trailing lines. Defaults to 80.' },
		},
		output: {
			schema: { type: 'object', additionalProperties: true },
			render: () => [{ type: 'text', text: 'IDE terminal tail read.' }],
		},
		async execute(args, exec) {
			try {
				return await ask('ide_terminal_tail', args ?? {}, exec)
			} catch (error) {
				return { available: false, reason: String(error?.message ?? error) }
			}
		},
	}))

	return () => {
		for (const dispose of disposers.splice(0).reverse()) {
			try {
				dispose()
			} catch {
				/* the tools service may already be gone */
			}
		}
	}
}

/** Whether a tool name is mounted without a live IDE. */
export function isSharedIdeTool(name) {
	return SHARED_TOOLS.has(name)
}
