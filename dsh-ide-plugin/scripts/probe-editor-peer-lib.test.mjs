#!/usr/bin/env node
/**
 * Shipped @deepseek-ai/dsh-client-connection lib must carry Scheme D contract.
 * Prevents src/lib drift that fail-closes the live Host.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '../..')
const lib = readFileSync(join(root, 'dsh/client/connection/lib/index.js'), 'utf8')
const srcHost = readFileSync(join(root, 'dsh/client/connection/src/rpc-host.ts'), 'utf8')
const srcPeer = readFileSync(join(root, 'dsh/client/connection/src/editor-peer.ts'), 'utf8')

assert.match(srcPeer, /EDITOR_AUTH_SCHEME\s*=\s*['"]DshEditor['"]/)
assert.match(srcHost, /createEditorPeer\(/)
assert.match(srcHost, /admitsExactFetchPrincipal/)
assert.match(lib, /createEditorPeer\(/)
assert.match(lib, /admitsExactFetchPrincipal/)
assert.match(lib, /EDITOR_AUTH_SCHEME\s*=\s*["']DshEditor["']/)
assert.doesNotMatch(
	lib,
	/if \(peer\.principal\.kind !== ["']owner["']\) return Promise\.resolve\(new Response\(["']forbidden["']/,
	'lib must not keep owner-only exact-route gate',
)

console.log('OK connection lib ships createEditorPeer + editor exact-route admit')
