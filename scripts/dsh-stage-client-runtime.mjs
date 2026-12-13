#!/usr/bin/env node
/**
 * Stage a slim in-tree DSH client runtime under <appDir>/dsh/client.
 *
 * Native shell (packaged + checkout) always loads lib-manifest.json from
 * dirname(out)/dsh/client — WI-042 包内携带 must ship this tree or Conversation
 * boot fails with ERR_FILE_NOT_FOUND → renderer "Failed to fetch".
 *
 * Copies only: lib-manifest.json + <pkg>/lib/** for packages[] (R-16: ui-layout included).
 * Skips src/, tests, node_modules, .tsbuildinfo.
 *
 * Usage:
 *   node scripts/dsh-stage-client-runtime.mjs --into dsh-ide-plugin/app
 *   node scripts/dsh-stage-client-runtime.mjs --into <installed appDir>
 */
import {
	cpSync,
	existsSync,
	mkdirSync,
	readdirSync,
	readFileSync,
	rmSync,
	statSync,
	writeFileSync,
} from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..')
const clientSrc = join(repoRoot, 'dsh', 'client')

const args = process.argv.slice(2)
let intoArg = null
for (let i = 0; i < args.length; i++) {
	if (args[i] === '--into' && args[i + 1]) {
		intoArg = args[++i]
	}
}
if (!intoArg) {
	console.error('usage: node scripts/dsh-stage-client-runtime.mjs --into <appDir>')
	process.exit(1)
}

const appDir = resolve(intoArg)
if (!existsSync(join(appDir, 'package.json')) || !existsSync(join(appDir, 'out', 'main.js'))) {
	console.error(`not an IDE appDir: ${appDir}`)
	process.exit(1)
}

const manifestPath = join(clientSrc, 'lib-manifest.json')
if (!existsSync(manifestPath)) {
	console.error(`missing ${manifestPath} — run node scripts/build-dsh-client.mjs`)
	process.exit(1)
}

const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
const packages = Array.isArray(manifest.packages)
	? manifest.packages.filter((p) => typeof p === 'string')
	: []
if (packages.length === 0) {
	console.error('lib-manifest.json packages[] is empty')
	process.exit(1)
}
/**
 * R-19: `packages` is already the in-tree subset. Anything the manifest lists as
 * `source: 'host'` is deliberately not shipped — the Host serves those bytes.
 * Refuse to run against an old manifest that has no source map, because then
 * "absent" and "forgotten" would be indistinguishable in the staged app.
 */
if (!manifest.sources || typeof manifest.sources !== 'object') {
	console.error('lib-manifest.json has no sources{} — rebuild with node scripts/build-dsh-client.mjs (R-19)')
	process.exit(1)
}
const hostPackages = Array.isArray(manifest.hostPackages) ? manifest.hostPackages : []
const declaredInTree = Object.entries(manifest.sources)
	.filter(([, source]) => source === 'in-tree')
	.map(([name]) => name)
if (declaredInTree.length !== packages.length) {
	console.error(`lib-manifest.json inconsistent: packages[] has ${packages.length} but sources{} declares ${declaredInTree.length} in-tree`)
	process.exit(1)
}

const destRoot = join(appDir, 'dsh', 'client')
if (existsSync(destRoot)) {
	rmSync(destRoot, { recursive: true, force: true })
}
mkdirSync(destRoot, { recursive: true })

writeFileSync(
	join(destRoot, 'lib-manifest.json'),
	`${JSON.stringify({
		...manifest,
		stagedAt: new Date().toISOString(),
		stagedMethod: 'scripts/dsh-stage-client-runtime.mjs',
		stagedInto: destRoot,
	}, null, '\t')}\n`,
)

let copied = 0
let bytes = 0
const missing = []
for (const name of packages) {
	const libSrc = join(clientSrc, name, 'lib')
	if (!existsSync(libSrc)) {
		missing.push(name)
		continue
	}
	const libDest = join(destRoot, name, 'lib')
	mkdirSync(dirname(libDest), { recursive: true })
	cpSync(libSrc, libDest, { recursive: true })
	// Shell resolve prefers lib/client.js; connection (and similar) only ship
	// client.browser.js — alias so vscode-file loads do not ERR_FILE_NOT_FOUND.
	ensureClientJsAlias(libDest)
	copied += 1
	bytes += dirBytes(libDest)
}

if (missing.length > 0) {
	console.error(`missing lib/ for packages: ${missing.join(', ')}`)
	process.exit(1)
}

// Fail closed: shell boot entry must exist.
const uiLayout = join(destRoot, 'ui-layout', 'lib', 'client.js')
if (!existsSync(uiLayout)) {
	console.error(`missing ui-layout entry: ${uiLayout}`)
	process.exit(1)
}
if (!existsSync(join(destRoot, 'lib-manifest.json'))) {
	console.error('lib-manifest.json was not written')
	process.exit(1)
}

console.log(`staged client runtime → ${destRoot}`)
console.log(`  packages ${copied}/${packages.length}  lib bytes ${(bytes / 1e6).toFixed(1)} MB`)

function ensureClientJsAlias(libDir) {
	const clientJs = join(libDir, 'client.js')
	if (existsSync(clientJs)) return
	const browser = join(libDir, 'client.browser.js')
	if (existsSync(browser)) {
		cpSync(browser, clientJs)
	}
}

function dirBytes(dir) {
	let total = 0
	for (const name of readdirSync(dir)) {
		const p = join(dir, name)
		const st = statSync(p)
		if (st.isDirectory()) total += dirBytes(p)
		else total += st.size
	}
	return total
}
