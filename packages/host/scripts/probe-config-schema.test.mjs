/**
 * Config layer contract.
 *
 * config.mjs cannot be imported by plain Node in a checkout: its
 * `@deepseek-ai/schemastery` peer is wired by ensureHostPeers as an asar
 * re-export shim, which only resolves inside the Electron Host. The offline
 * gate therefore pins the declared schema shape and the bundle row that feeds
 * it, so a renamed/dropped option cannot ship unnoticed.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const config = readFileSync(join(root, 'src', 'config.ts'), 'utf8')
const index = readFileSync(join(root, 'src', 'index.ts'), 'utf8')
const patchYml = readFileSync(join(root, 'cordis.patch.yml'), 'utf8')

// ---- schema surface ------------------------------------------------------
assert.match(config, /export const Config = z\.object\(/, 'Config must stay a schemastery object')
assert.match(config, /appDir:\s*z\.string\(\)/, 'appDir must stay an optional string')
assert.doesNotMatch(config, /autoLaunch/, 'row config must not declare autoLaunch')
assert.doesNotMatch(config, /z\.any\(\)|z\.unknown\(\)/, 'no untyped escape hatch in the config schema')

// ---- the row the Plugins page renders must come from the same schema -----
assert.match(index, /export \{ Config \} from '\.\/config\.ts'/, 'index must re-export Config')

// ---- config layer: insert-only, one namespaced row, no sibling mutation ---
assert.match(patchYml, /^- insert:/m, 'patch must be an insert')
assert.match(patchYml, /id: dsh-ide/, 'inserted row id must match the bundle name')
assert.doesNotMatch(patchYml, /delete:|replace:|update:/m, 'patch must not mutate sibling rows')

console.log('OK config schema + insert-only patch contract')

// AO-17 P2 batch29: configurable LSP table declared as a JSON-text string (validated by parseDshLshLanguages in dshLshClient).
assert.match(config, /lshLanguages: z\.string\(\)/, 'lshLanguages is a declared string option')
assert.match(index, /lshLanguages\?: string/, 'apply config type carries lshLanguages')
console.log('OK ao17-p2 batch29 config schema: lshLanguages (z.string JSON table) declared and typed in apply')
