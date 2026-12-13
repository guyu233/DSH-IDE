#!/usr/bin/env node
/**
 * PATH-facing folder opener (γ): requires install-time ready stamp.
 * Does not materialize — Host plugin apply / repair owns borrow.
 *
 * Usage: dsh-ide-open <absolute-directory>
 */
import { isAbsolute } from 'node:path'
import { userDataDir } from '../launch/borrow/paths.mjs'
import { assertReadyStamp, INSTALL_INCOMPLETE } from '../launch/ready-stamp.mjs'
import { decideOpenIde } from '../launch/open-ide.mjs'
import { launch, resolveLiveIdePid } from '../launch/launch.mjs'
import { createLifecycle, isProcessAlive } from '../launch/lifecycle.mjs'
import { readEndpoint } from '../peer/endpoint.mjs'

const lifecycle = createLifecycle()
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
	lifecycle,
})
