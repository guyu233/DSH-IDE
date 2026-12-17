/**
 * Auto-context must not leave a pending settle timer after dispose.
 *
 * Wave 2 ROOT: diagnostics settle lives on the IDE (`waitStable` + marker
 * events). Host only asks once; any remaining sleep helpers stay cancellable.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const source = readFileSync(join(root, 'src/adapters/dsh-channel/auto-context.ts'), 'utf8')

assert.doesNotMatch(
	source,
	/function sleep\(ms\) \{\s*return new Promise\(resolve => setTimeout\(resolve, ms\)\)\s*\}/,
	'bare setTimeout sleeper must be replaced by a cancellable one',
)
assert.doesNotMatch(source, /setTimeout\(/, 'auto-context must not own a timer after waitStable moved to the IDE')
assert.match(source, /waitStable:\s*true/, 'Host must ask IDE marker-stable diagnostics')
assert.match(source, /refresh\(\{\s*force:\s*true\s*\}\)/, 'post-edit must force context refresh after diagnostics')
assert.match(source, /lastEditedPath/, 'context snapshot must carry last edited path')
assert.doesNotMatch(source, /waitDiagnosticsStable/, 'Host must not poll-settle; IDE owns waitStable')
assert.doesNotMatch(source, /DIAG_SETTLE_MS\s*=\s*900/, 'blind 900ms settle must be gone')

console.log('OK auto-context settle is IDE waitStable + cancellable')
