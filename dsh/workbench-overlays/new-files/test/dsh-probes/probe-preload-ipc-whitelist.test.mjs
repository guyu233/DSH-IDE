#!/usr/bin/env node
/**
 * Preload IPC whitelist must cover every renderer-side dsh-ide:* channel in dshProtocol.ts.
 * Regression guard: AO-17 P0 added dsh-ide:capability-dispatch / capability-result /
 * capability-worker-ready / buffers-snapshot without extending patches 168/169, which
 * broke workbench.contrib.dsh.capabilities (renderer ipcRenderer.on rejected by validateIPC).
 *
 * Batch34 moved the 168 rule (preload-aux.ts) into the deterministic
 * `dsh-ipc-channel-whitelist` transform, so 168 is now read from the generated tree (plus
 * the transform source must carry every channel). 169 stays a patch.
 */
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const { repoRoot: repo } = await import(new URL('../../../../scripts/_paths.mjs', import.meta.url).href)
const proto = readFileSync(join(repo, 'dsh/workbench-overlays/new-files/src/vs/platform/dsh/common/dshProtocol.ts'), 'utf8')
const channels = [...new Set([...proto.matchAll(/export const \w+_CHANNEL\s*=\s*'(dsh-ide:[a-z-]+)'/g)].map(m => m[1]))]
assert.ok(channels.length >= 7, 'expected the dsh-ide channel constants in dshProtocol.ts, got ' + channels.join(','))

// 168: preload-aux.ts (generated tree via the transform) — validateIPC must list every channel.
const transform = readFileSync(join(repo, 'dsh/workbench-overlays/transforms/dsh-ipc-channel-whitelist.mjs'), 'utf8')
for (const ch of channels) assert.ok(transform.includes(`'${ch}'`), `dsh-ipc-channel-whitelist transform must list ${ch}`)
const preload = readFileSync(join(repo, 'packages/workbench/src/vs/base/parts/sandbox/electron-browser/preload-aux.ts'), 'utf8')
const vp = preload.indexOf('function validateIPC(')
assert.ok(vp >= 0, 'generated preload-aux.ts defines validateIPC')
const vpBlock = preload.slice(vp, vp + 900)
for (const ch of channels) assert.ok(vpBlock.includes(`'${ch}'`), `preload-aux validateIPC must allow ${ch}`)

// 169: still a patch — its validateIPC block must also allow every channel.
const patch = readFileSync(join(repo, 'dsh/workbench-overlays/patches/169.patch'), 'utf8')
const i = patch.indexOf('function validateIPC(')
assert.ok(i >= 0, '169.patch defines validateIPC')
const block = patch.slice(i, i + 900)
for (const ch of channels) {
	assert.ok(block.includes(`'${ch}'`), `169.patch validateIPC must allow ${ch}`)
}

const built = join(repo, 'packages/host/app/out/vs/base/parts/sandbox/electron-browser/preload.js')
if (existsSync(built)) {
	const js = readFileSync(built, 'utf8')
	for (const ch of channels) {
		assert.ok(js.includes(`\"${ch}\"`) || js.includes(`'${ch}'`) || js.includes(ch), `built preload.js must carry ${ch}`)
	}
}

console.log(`OK preload IPC whitelist: ${channels.length} dsh-ide channels covered in transform 168 / patch 169${existsSync(built) ? ' + built preload.js' : ''}`)
