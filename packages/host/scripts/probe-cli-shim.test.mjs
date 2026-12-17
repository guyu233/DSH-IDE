#!/usr/bin/env node
/**
 * `dsh-ide <folder>` must work from a plain terminal.
 *
 * The Host peer shim (`@deepseek-ai/dsh-subprocess`) re-exports from
 * `resources/app.asar/...`, and plain `node.exe` cannot read inside an asar.
 * The CLI shim therefore has to run Electron-as-node (which patches `fs` for
 * asar) instead of the borrowed plain node binary.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const shims = readFileSync(join(root, 'src/adapters/runtime/borrow/shims.ts'), 'utf8')
const materialize = readFileSync(join(root, 'src/adapters/runtime/borrow/materialize.ts'), 'utf8')

assert.match(shims, /tools\.electron/, 'shim builder accepts the borrowed Electron executable')
assert.match(shims, /ELECTRON_RUN_AS_NODE=1/, 'dsh-ide.cmd runs Electron as node (asar-aware fs)')
assert.match(shims, /tools\.electron.*%\\\*|"\$\{tools\.electron\}"/, 'shim points at the Electron executable')
assert.match(materialize, /electron: join\(electron\.dir, EXE_NAME\)/, 'materialize passes the runtime executable to the shim builder')
assert.match(shims, /body\.replace\(\/\\r\\n\/g, '\\n'\)/, 'CRLF normalization avoids \\r\\r\\n in cmd files')

console.log('OK cli shim: dsh-ide.cmd uses Electron-as-node for asar-aware peer imports')
