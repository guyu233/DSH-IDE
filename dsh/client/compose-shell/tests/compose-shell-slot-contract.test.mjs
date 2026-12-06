#!/usr/bin/env node
/**
 * Offline contract: ComposeShell portals must stamp data-slot on canvas wrappers
 * so hosts getBlock('main'|'sidebar'|'rightbar') clears boot skeletons.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const src = readFileSync(join(root, 'src', 'client', 'ComposeShell.tsx'), 'utf8')
const lib = readFileSync(join(root, 'lib', 'client.js'), 'utf8')

assert.match(src, /data-slot=["']main["']/)
assert.match(src, /data-slot=["']sidebar["']/)
assert.match(src, /data-slot=["']rightbar["']/)
assert.match(lib, /["']data-slot["']:\s*["']main["']/)
assert.match(lib, /["']data-slot["']:\s*["']sidebar["']/)
assert.match(lib, /["']data-slot["']:\s*["']rightbar["']/)
assert.match(src, /createPortal/)
assert.match(src, /dsh-ide:toggle-sidebar-panel/)
assert.doesNotMatch(src, /transform:\s*['"]scale/)

console.log('OK compose-shell slot contract: data-slot main/sidebar/rightbar on portals + lib built')
