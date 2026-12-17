/**
 * Session lifecycle effect must live on the inject scope.
 *
 * `ctx.inject(deps, cb)` re-runs `cb` whenever the injected services come
 * back. An effect registered on the OUTER ctx inside that callback is never
 * disposed by the re-run, so a webServer/connection flap stacks a second
 * session registration, a second port watcher and a second shutdown.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const source = readFileSync(join(root, 'src/adapters/dsh-channel/attach.ts'), 'utf8')

const injectAt = source.indexOf("ctx.inject(['webServer'")
assert.ok(injectAt > 0, 'peer attach must inject webServer/connection')
const insideInject = source.slice(injectAt)

assert.match(
	insideInject,
	/inner\.effect\(/,
	'session lifecycle effect must be registered on the inject scope',
)
assert.doesNotMatch(
	insideInject,
	/(^|[^.\w])ctx\.effect\(/,
	'no outer ctx.effect inside the inject callback — it survives re-injection',
)

console.log('OK peer session effect is scoped to the inject context')
