/**
 * Packaged IDE app must boot Conversation without ERR_FILE_NOT_FOUND for:
 * - dsh/client/lib-manifest.json (+ connection client.js alias)
 * - out/media/* referenced by workbench.desktop.main.css via ../../media
 * - FileAccess whale under contrib/dsh/browser/media
 * - mainImpl must not forward __DSH_INSPECTOR__ into the vscode-file shell
 * - accounts gesture §0.4 in packaged workbench (click spout / dblclick Desktop)
 * - Host inspector /ingest stubbed under IDE shell (no 403 reconnect spam)
 * - product.json checksums match staged out/ (no false "corrupt" integrity toast)
 */
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..')
const app = join(repoRoot, 'packages', 'host', 'app')

assert.ok(existsSync(join(app, 'out', 'main.js')), 'app/out/main.js missing — stage the IDE app first')

const required = [
	'dsh/client/lib-manifest.json',
	'dsh/client/ui-layout/lib/client.js',
	'dsh/client/connection/lib/client.js',
	'dsh/client/ui-conversation/lib/client.js',
	'out/media/letterpress-light.svg',
	'out/media/letterpress-dark.svg',
	'out/media/dsh-whale-mask.svg',
	'out/media/dsh-whale.svg',
	'out/media/code-icon.svg',
	'out/vs/workbench/contrib/dsh/browser/media/dsh-whale.svg',
]
for (const rel of required) {
	assert.ok(existsSync(join(app, rel)), `packaged app missing ${rel}`)
}

const css = readFileSync(join(app, 'out/vs/workbench/workbench.desktop.main.css'), 'utf8')
assert.match(css, /\.\.\/\.\.\/media\/letterpress-light\.svg/, 'CSS must reference ../../media/letterpress-light.svg')
assert.match(css, /\.\.\/\.\.\/media\/dsh-whale-mask\.svg/, 'CSS must reference ../../media/dsh-whale-mask.svg')

const mainImpl = readFileSync(join(app, 'out/mainImpl.js'), 'utf8')
assert.equal(
	/new Set\(\[\s*["']__DSH_REMOTE_ACCESS__["']\s*,\s*["']__DSH_INSPECTOR__["']/.test(mainImpl),
	false,
	'mainImpl must not inject __DSH_INSPECTOR__',
)

const conversation = readFileSync(join(app, 'dsh/client/ui-conversation/lib/client.js'), 'utf8')
assert.match(
	conversation,
	/isDshIdeShell\)\(\)&&\(0,react_jsx_runtime\.jsx\)\(WorkspaceChip/,
	'ui-conversation must gate WorkspaceChip behind !isDshIdeShell()',
)

const workbench = readFileSync(join(app, 'out/vs/workbench/workbench.desktop.main.js'), 'utf8')
// Structural (minifier-independent): CLICK → playSpout, DBLCLICK → openDesktop,
// and no openDesktop on the single-click path (§0.4 gesture contract).
assert.match(
	workbench,
	/\.CLICK,t=>\{t\.button===0&&\(\w+\.stop\(t,!0\),this\.playSpout\(\)\)\}/,
	'packaged workbench: click must spout only',
)
assert.match(
	workbench,
	/DBLCLICK,t=>\{t\.button===0&&\(\w+\.stop\(t,!0\),this\.dshAccountService\.openDesktop\(\)\)\}/,
	'packaged workbench: dblclick must open Desktop',
)
assert.ok(
	!/\.CLICK,t=>\{t\.button===0&&\(\w+\.stop\(t,!0\),this\.dshAccountService\.openDesktop\(\)\)\}/.test(workbench),
	'packaged workbench: single click must NOT open Desktop',
)
assert.equal(
	/\.CLICK,t=>\{t\.button===0&&\(\w+\.stop\(t,!0\),this\.dshAccountService\.openDesktop\(\),this\.playSpout\(\)\)\}/.test(workbench),
	false,
	'packaged workbench must not open Desktop on single click',
)
assert.match(
	workbench,
	/dsh-ide blocked inspector ingest|dshIdeWs/,
	'packaged workbench must stub Host inspector /ingest under IDE shell',
)

const product = JSON.parse(readFileSync(join(app, 'product.json'), 'utf8'))
for (const [rel, expected] of Object.entries(product.checksums ?? {})) {
	const file = join(app, 'out', rel)
	assert.ok(existsSync(file), `product.json checksum target missing: out/${rel}`)
	const actual = createHash('sha256').update(readFileSync(file)).digest('base64').replace(/=+$/, '')
	assert.equal(actual, expected, `product.json checksum stale for out/${rel} (re-run stage after patches)`)
}

console.log('OK packaged boot assets: client + out/media + FileAccess whale + no inspector + §0.4 gestures + ingest guard + checksums')
