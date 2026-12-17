/**
 * Mock @deepseek-ai/dsh-tools for offline probes (W5.2 · Q12 toolsApi seam removal).
 *
 * W5-11 removed the `attachAgent(ctx, inbox, { toolsApi })` test seam: agent-attach.ts
 * always loads the real peer via `import('@deepseek-ai/dsh-tools')`. Offline probes
 * cannot load the installed dsh-tools asar shim, so this helper installs a
 * node:module resolve hook that serves an in-memory `@deepseek-ai/dsh-tools` module.
 *
 * Modes (set before triggering the import):
 *   ok       → `defineTool(definition)` returns the definition (default)
 *   pending  → module evaluation waits until resolvePending() is called
 *   fail     → module evaluation throws (simulated dsh-tools load failure)
 *
 * Every setMode() call mints a fresh data: URL so Node's ESM cache never reuses
 * an earlier evaluation.
 */
import { registerHooks } from 'node:module'

const PENDING_GATE = Symbol.for('dsh-ide.dsh-tools-mock.pending')

let mode = 'ok'
let generation = 0
let pendingResolve = null

function mockSource() {
	if (mode === 'fail') {
		return "throw new Error('probe: simulated dsh-tools load failure')"
	}
	if (mode === 'pending') {
		return 'await globalThis[Symbol.for("dsh-ide.dsh-tools-mock.pending")]\nexport function defineTool(definition) { return definition }'
	}
	return 'export function defineTool(definition) { return definition }'
}

let hooks = null

/**
 * Install the dsh-tools mock resolve hook. Call once per probe process.
 * @returns {{ setMode: (mode: 'ok'|'pending'|'fail') => void, resolvePending: () => void, uninstall: () => void }}
 */
export function installDshToolsMock() {
	if (hooks) throw new Error('dsh-tools mock already installed')
	hooks = registerHooks({
		resolve(specifier, context, nextResolve) {
			if (specifier === '@deepseek-ai/dsh-tools') {
				return {
					url: 'data:text/javascript,' + encodeURIComponent(mockSource()) + '#gen=' + generation,
					shortCircuit: true,
				}
			}
			return nextResolve(specifier, context)
		},
	})
	return {
		setMode(next) {
			mode = next
			generation += 1
			if (next === 'pending') {
				globalThis[PENDING_GATE] = new Promise((resolve) => { pendingResolve = resolve })
			}
		},
		resolvePending() {
			pendingResolve?.()
		},
		uninstall() {
			hooks?.deregister()
			hooks = null
			mode = 'ok'
			generation = 0
			pendingResolve = null
		},
	}
}
