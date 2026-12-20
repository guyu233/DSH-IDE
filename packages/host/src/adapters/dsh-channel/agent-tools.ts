/**
 * HOST-TOOL `scm_status` (capability ledger §3.1 / R8).
 *
 * The tool is registered unconditionally: no presence mount, no IDE-only filter.
 * SCM status is git-level (repository presence and change-group counts, not editor
 * UI), so Desktop and IDE share the same registration. It calls system `git` on
 * the Host; if git or a work tree is unavailable it returns a structured failure
 * immediately and never waits on an IDE peer.
 *
 * IDE-CAP names stay in DshCapabilityHandlers / inbox and are never registered
 * as Host tools. Boundary: this module must not import peer/ or launch/ (L4 ↛ L3/L2).
 *
 * @see docs/DSH-IDE-给DSH补充能力.md §2–§3
 */
import { execFile } from 'node:child_process'
import { existsSync, statSync } from 'node:fs'
import { resolve } from 'node:path'
import { promisify } from 'node:util'

const execFileAsync = promisify(execFile)

/** Tool names, in catalog order. Exported for the registration probe. */
export const IDE_TOOL_NAMES = Object.freeze(['scm_status'])

export function groupCounts(porcelain) {
	const groups = new Map()
	for (const line of String(porcelain ?? '').split('\n')) {
		if (line.length < 2) continue
		const status = line.slice(0, 2)
		const statuses = status.split('')
		const has = (ch) => statuses.includes(ch)
		const unmerged = has('U') || ['DD', 'AA', 'AU', 'UA', 'DU', 'UD'].includes(status)
		const label = unmerged ? 'Conflict'
			: status === '??' ? 'Untracked'
				: has('R') ? 'Renamed'
					: has('C') ? 'Copied'
						: has('D') ? 'Deletion'
							: has('A') ? 'Addition'
								: (has('M') || has('T')) ? 'Modification'
									: 'Other'
		groups.set(label, (groups.get(label) ?? 0) + 1)
	}
	return [...groups].map(([label, count]) => ({ label, count }))
}

/**
 * @param {{ register: (tool: unknown) => () => void }} tools Cordis tools service, captured
 *   synchronously inside `ctx.inject(['tools'], …)`.
 * @param {unknown} _inbox Unused: HOST-TOOL has no IDE inbox dependency.
 * @param {{ defineTool: Function }} api `@deepseek-ai/dsh-tools`
 * @returns {() => void} disposer withdrawing every registration
 */
export function registerIdeTools(tools, _inbox, api) {
	if (!tools || typeof tools.register !== 'function') {
		throw /* plain-error: local invariant message text preserved (H21) */ new Error('dsh-ide: registerIdeTools requires inject-scoped tools.register')
	}
	const defineTool = api?.defineTool
	if (typeof defineTool !== 'function') {
		throw /* plain-error: local invariant message text preserved (H21) */ new Error('dsh-ide: registerIdeTools requires @deepseek-ai/dsh-tools defineTool')
	}

	const disposers = []
	const register = (definition) => {
		const dispose = tools.register(definition)
		if (typeof dispose === 'function') disposers.push(dispose)
	}

	const unavailable = (error) => ({ available: false, reason: String(error?.message ?? error) })
	const runGit = (cwd, args, signal) => execFileAsync('git', args, {
		cwd,
		env: process.env,
		encoding: 'utf8',
		timeout: 3_000,
		maxBuffer: 4 * 1024 * 1024,
		signal,
		windowsHide: true,
	})

	// ---- HOST-TOOL: SCM short status ---------------------------------------
	register(defineTool({
		name: 'scm_status',
		description: 'Short source-control status from Host git: repository and change-group counts. Read-only.',
		deferLoading: true,
		parameters: {
			path: { type: 'string', description: 'Workspace-relative path used to locate the git work tree. Defaults to cwd.' },
		},
		output: {
			schema: { type: 'object', additionalProperties: true },
			render: () => [{ type: 'text', text: 'Host source-control status read.' }],
		},
		async execute(args, exec) {
			const rawPath = args?.path
			// WI-047: a wrong-typed path must fail closed inside the tool boundary
			// instead of escaping resolve() as ERR_INVALID_ARG_TYPE.
			if (rawPath !== undefined && rawPath !== null && typeof rawPath !== 'string') {
				return { available: false, reason: 'path must be a string' }
			}
			// Absent, empty or whitespace-only path means "cwd", not a literal directory name.
			const useDefaultPath = typeof rawPath !== 'string' || rawPath.trim().length === 0
			const cwd = resolve(useDefaultPath ? '.' : rawPath)
			let isDirectory = false
			try {
				isDirectory = existsSync(cwd) && statSync(cwd).isDirectory()
			} catch {
				isDirectory = false
			}
			if (!isDirectory) {
				return { available: false, reason: `cwd is not an existing directory: ${cwd}` }
			}
			try {
				const { stdout: inside } = await runGit(cwd, ['rev-parse', '--is-inside-work-tree'], exec?.signal)
				if (inside.trim() !== 'true') return unavailable(/* plain-error: local invariant message text preserved (H21) */ new Error('not inside a git work tree'))
				const { stdout } = await runGit(cwd, ['status', '--porcelain=v1', '--untracked-files=normal'], exec?.signal)
				return {
					repositoryCount: 1,
					repositories: [{ label: 'git', root: cwd, groups: groupCounts(stdout) }],
				}
			} catch (error) {
				if (error?.code === 'ENOENT' && (error?.path === 'git' || /spawn/i.test(String(error?.syscall ?? '')))) {
					return { available: false, reason: 'git executable not found on PATH' }
				}
				return unavailable(error)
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
