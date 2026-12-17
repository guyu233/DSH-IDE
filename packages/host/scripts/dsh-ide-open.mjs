#!/usr/bin/env node
/**
 * PATH-facing folder opener (γ): requires install-time ready stamp.
 * Does not materialize — Host plugin apply / repair owns borrow.
 *
 * Usage: dsh-ide-open <absolute-directory>
 */
import { isAbsolute } from 'node:path'
import { userDataDir } from '../dist/adapters/runtime/borrow/paths.js'
import { assertReadyStamp, INSTALL_INCOMPLETE } from '../dist/adapters/runtime/ready-stamp.js'
import { decideOpenIde } from '../dist/kernel/lifecycle/open-ide.js'
import { launch, resolveLiveIdePid } from '../dist/adapters/runtime/launch.js'
import { createProcessControl } from '../dist/adapters/runtime/process-control.js'
import { createProcessOwnership } from '../dist/kernel/process/ownership.js'
import { readEndpoint } from '../dist/adapters/dsh-channel/endpoint.js'

const lifecycle = createProcessOwnership({ control: createProcessControl() })
const isProcessAlive = createProcessControl().isAlive
const folder = process.argv[2]
if (typeof folder !== 'string' || !isAbsolute(folder)) {
	console.error('usage: dsh-ide-open <absolute-directory>')
	process.exit(2)
}

const ready = assertReadyStamp()
if (!ready.ok) {
	console.error(ready.error ?? INSTALL_INCOMPLETE)
	process.exit(1)
}

/** Prefer the live Host pid so the IDE does not self-exit when this CLI exits. */
function resolveHostParentPid() {
	const endpoint = readEndpoint()
	if (endpoint && typeof endpoint.pid === 'number' && isProcessAlive(endpoint.pid)) {
		return endpoint.pid
	}
	return process.pid
}

const livePid = resolveLiveIdePid(userDataDir())
const decision = decideOpenIde({ live: !!livePid, path: folder })
const extraArgs = decision.kind === 'open-folder' || decision.kind === 'cold'
	? (decision.path ? [decision.path] : [])
	: []

await launch({
	stamp: ready.stamp,
	extraArgs,
	existingIdePid: livePid,
	parentPid: resolveHostParentPid(),
	kind: decision.kind,
	trackIde: (pid) => lifecycle.trackIde(pid),
})
