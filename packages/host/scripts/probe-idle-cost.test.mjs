#!/usr/bin/env node
/**
 * Idle-cost guard for DSH background services.
 *
 * Every `setInterval` in a window-level DSH service wakes the renderer (and
 * usually the main process through an RPC) forever, even when nothing changes.
 * The account pill used to poll two Host RPCs every 5 s; it is event-driven
 * now. Keep it that way: only the connecting-only status-bar dot animation may
 * use a timer, and it must stop when the phase leaves `connecting`.
 */
import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

const { pluginRoot: root } = await import(new URL('../../../scripts/_paths.mjs', import.meta.url).href)
const { repoRoot: repo } = await import(new URL('../../../scripts/_paths.mjs', import.meta.url).href)

const roots = [
	'packages/workbench/src/vs/workbench/services/dshAccount',
	'packages/workbench/src/vs/workbench/services/dshConnection',
	'packages/workbench/src/vs/workbench/services/dshSurface',
	'packages/workbench/src/vs/platform/dsh',
	// Plugin Host half: the same rule applies to a plugin that runs inside the
	// Desktop Host process. `src/launch/controller.ts` is the one allowed bounded
	// poll (2 s IDE liveness; `unref()` + stop on teardown).
	'packages/host/src/agent',
	'packages/host/src/peer',
	'packages/host/src/launch',
	'packages/host/src/kernel',
	'packages/host/src/shared',
	// catalog/src/ are the build fragments for catalog/client.js; only the
	// assembled artifact runs, so scanning the fragments would double-count.
	'packages/host/catalog/client.js',
]
const allowed = new Set([
	// Connecting-only dot animation; `stopDots()` clears it on `live`.
	'packages/workbench/src/vs/workbench/contrib/dsh/browser/chrome/dshStatusBar.contribution.ts',
	// Bounded short-poll: waits for the Host bridge to install after `Ready`,
	// gives up after 15 s, and clears itself on success.
	'packages/workbench/src/vs/workbench/services/dshSurface/electron-browser/dshSurfaceService.ts',
	// Main-process parent-liveness poll (1 Hz); Node cannot await another
	// process handle, and the IDE must quit with its DSH parent.
	'packages/workbench/src/vs/platform/dsh/electron-main/dshParentLifecycle.ts',
	// Bounded IDE liveness poll (2 s); `unref()` + cleared by `stopIdeExitWatch`
	// on teardown/exit. Node has no child-process exit handle for the IDE tree.
	'packages/host/src/kernel/lifecycle/controller.ts',
	// Client-side next-round queue poll (250 ms). Only armed by an explicit
	// `queueAttach` action, hard deadline 120 s, self-clears on success/expiry
	// and is cleared by the bridge disposer.
	'packages/host/catalog/client.js',
])

const files = []
const walk = dir => {
	for (const entry of readdirSync(dir, { withFileTypes: true })) {
		const p = join(dir, entry.name)
		if (entry.isDirectory()) { walk(p); continue }
		if (/\.(ts|mjs|js)$/.test(entry.name) && !entry.name.includes('.test.')) { files.push(p) }
	}
}
for (const rel of roots) {
	const abs = join(repo, rel)
	if (existsSync(abs) && statSync(abs).isDirectory()) { walk(abs) }
}

const offenders = []
for (const abs of files) {
	const rel = relative(repo, abs).split('\\').join('/')
	if (allowed.has(rel)) { continue }
	const text = readFileSync(abs, 'utf8')
	if (/\bsetInterval\s*\(/.test(text)) { offenders.push(rel) }
}
assert.deepEqual(offenders, [], `unbounded setInterval in DSH services: ${offenders.join(', ')}`)

// The bounded surface poll must stay bounded.
const surface = readFileSync(join(repo, 'packages/workbench/src/vs/workbench/services/dshSurface/electron-browser/dshSurfaceService.ts'), 'utf8')
assert.match(surface, /clearInterval\(handle\)/, 'surface warm-up poll clears itself')
assert.match(surface, /15_000/, 'surface warm-up poll has a hard deadline')

// The account pill must refresh from events, not a timer.
const composite = readFileSync(join(repo, 'packages/workbench/src/vs/workbench/browser/parts/globalCompositeBar.ts'), 'utf8')
assert.doesNotMatch(composite, /setInterval\(\(\)\s*=>\s*\{\s*void this\.dshAccountService\.refresh\(\)/, 'account refresh must not poll on a timer')

// And the service must actually subscribe to the triggers it claims.
const account = readFileSync(join(repo, 'packages/workbench/src/vs/workbench/services/dshAccount/browser/dshAccountService.ts'), 'utf8')
assert.match(account, /connectionService\.onDidChangeState/, 'account refresh listens for the Host link going live')
assert.match(account, /addDisposableListener\((?:window|mainWindow), 'focus'/, 'account refresh listens for window focus')

console.log('OK idle cost: no unbounded DSH timers; account refresh is event-driven')
