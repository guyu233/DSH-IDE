/**
 * Model-facing `ide.*` tools (§1.1 模型工具).
 *
 * Only: diagnostics / openFile / showDiff / buffers.
 * Selection → compose; workspace orientation → systemPrompt.context; git → @Diff / bash.
 *
 * `environment: 'independent'` — these talk to the local IDE via EditorPeer
 * inbox, not the session's file/shell execution machine. With the Environment
 * SSH plugin, FS tools may target a remote host while `ide.*` must still hit
 * the IDE window.
 *
 * Callers must pass the Cordis tools service captured **synchronously** inside
 * `ctx.inject(['tools'], …)` — never read the inject accessor after an async gap.
 *
 * @see docs/DSH-IDE-控制面契约.md §1.1
 * @see https://deepseek-harness.github.io/deepseek-harness/en/develop/basic/tool
 */
import { defineTool } from '@deepseek-ai/dsh-tools'

function jsonOutput() {
	return {
		schema: { type: 'json' },
		render: (_args, value) => [{ type: 'text', text: JSON.stringify(value, null, 2) }],
	}
}

/**
 * @param {{ register: (tool: unknown) => () => void }} tools Cordis tools service (inject-scoped)
 * @param {{ ask: (capability: string, args?: unknown, exec?: { signal?: AbortSignal }) => Promise<unknown> }} inbox
 * @returns {() => void}
 */
export function registerIdeTools(tools, inbox) {
	if (!tools || typeof tools.register !== 'function') {
		throw new Error('dsh-ide: registerIdeTools requires inject-scoped tools.register')
	}
	const disposers = []
	const ask = (capability, args, exec) => inbox.ask(capability, args ?? {}, { signal: exec?.signal })

	disposers.push(tools.register(defineTool({
		name: 'ide.diagnostics',
		description: 'Read errors and warnings from DSH-IDE Problems (language services). Defaults to the active file; pass path, or scope="workspace" for the whole workspace.',
		parameters: {
			path: { type: 'string', description: 'Workspace-relative or absolute file path. Defaults to the active editor.' },
			scope: { type: 'string', description: 'file (default) or workspace' },
		},
		output: jsonOutput(),
		environment: 'independent',
		isConcurrencySafe: true,
		async execute(args, exec) {
			return ask('ide.diagnostics', args, exec)
		},
	})))

	disposers.push(tools.register(defineTool({
		name: 'ide.openFile',
		description: 'Open a file in DSH-IDE and optionally reveal a line and column so the user can see what you mean.',
		parameters: {
			path: { type: 'string', required: true, description: 'Workspace-relative or absolute file path' },
			line: { type: 'integer', description: '1-based line to reveal' },
			column: { type: 'integer', description: '1-based column to reveal' },
		},
		output: jsonOutput(),
		environment: 'independent',
		isConcurrencySafe: false,
		async execute(args, exec) {
			return ask('ide.openFile', args, exec)
		},
	})))

	disposers.push(tools.register(defineTool({
		name: 'ide.showDiff',
		description: 'Show a side-by-side diff in DSH-IDE for the user to accept or reject. Pass modified contents; omit original to use the on-disk file as the left side.',
		parameters: {
			path: { type: 'string', required: true, description: 'File path the diff is about' },
			modified: { type: 'string', required: true, description: 'Proposed new file contents' },
			original: { type: 'string', description: 'Left-side contents; omit to use the file on disk' },
			title: { type: 'string', description: 'Diff editor title' },
		},
		output: jsonOutput(),
		environment: 'independent',
		isConcurrencySafe: false,
		async execute(args, exec) {
			return ask('ide.showDiff', args, exec)
		},
	})))

	disposers.push(tools.register(defineTool({
		name: 'ide.buffers',
		description: 'Read unsaved (dirty) editor buffers from DSH-IDE. Disk read tools cannot see these contents. Omit path to list all dirty buffers with truncated previews; pass path for full buffer text.',
		parameters: {
			path: { type: 'string', description: 'Workspace-relative or absolute path of one dirty buffer' },
		},
		output: jsonOutput(),
		environment: 'independent',
		isConcurrencySafe: true,
		async execute(args, exec) {
			return ask('ide.buffers', args, exec)
		},
	})))

	return () => {
		for (const dispose of disposers.splice(0)) {
			try {
				dispose()
			} catch {
				/* ignore */
			}
		}
	}
}
