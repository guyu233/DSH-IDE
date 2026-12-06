/**
 * Repair ModuleLoader client.js artifacts where Rolldown left `{}.DSH_CLIENT_*`
 * after rewriting `process.env` to `{}` before exact `process.env.NAME` defines.
 *
 * DSH-IDE product chrome matches Desktop: BUILD_PROFILE is forced to `official`
 * so `ui-brand-official` injects deepseek + HARNESS sidebar slots. Version /
 * commit still come from dsh/client/SOURCE.md.
 *
 * Usage: node scripts/patch-client-env-defines.mjs
 */
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..')
const clientRoot = join(repoRoot, 'dsh', 'client')
const sourceMd = join(clientRoot, 'SOURCE.md')

function readPin() {
	const text = existsSync(sourceMd) ? readFileSync(sourceMd, 'utf8') : ''
	const commit = (text.match(/Commit:\s*([0-9a-f]{7,40})/i) || [])[1]
	const tag = (text.match(/Tag:\s*dsh-v([^\s]+)/i) || [])[1]
	const accountPkg = join(clientRoot, 'ui-settings-account', 'package.json')
	const version = tag
		|| (existsSync(accountPkg) ? JSON.parse(readFileSync(accountPkg, 'utf8')).version : undefined)
		|| '0.0.0-dsh-ide'
	return {
		DSH_CLIENT_VERSION: version,
		DSH_CLIENT_COMMIT_HASH: commit || 'unknown',
		// Same gate Desktop uses: official brand mark + wordmark must inject.
		DSH_CLIENT_BUILD_PROFILE: 'official',
		DSH_CLIENT_GIT_DIRTY: '',
	}
}

const pin = readPin()
const brokenPattern = /\{\}\.(DSH_CLIENT_[A-Z0-9_]+)/g

/** Force brand gate / profile literals onto official (Desktop parity). */
function forceOfficialProfile(text) {
	return text
		// Rolldown often emits if("local"!==`official`)return;
		.replaceAll('"local"!==`official`', '"official"!==`official`')
		.replaceAll("'local'!==`official`", "'official'!==`official`")
		.replaceAll('"local" !== `official`', '"official" !== `official`')
		.replaceAll('"local"!=="official"', '"official"!=="official"')
		.replaceAll('"local" !== "official"', '"official" !== "official"')
		.replaceAll("'local'!=='official'", "'official'!=='official'")
		.replaceAll("'local' !== 'official'", "'official' !== 'official'")
}

function patchFile(file) {
	const before = readFileSync(file, 'utf8')
	let after = before.replace(brokenPattern, (_all, name) => {
		const value = Object.prototype.hasOwnProperty.call(pin, name) ? pin[name] : ''
		return JSON.stringify(value)
	})
	after = forceOfficialProfile(after)
	if (after === before) {
		return false
	}
	writeFileSync(file, after)
	return true
}

function walk(dir, out = []) {
	for (const name of readdirSync(dir)) {
		const p = join(dir, name)
		const st = statSync(p)
		if (st.isDirectory()) {
			walk(p, out)
		} else if (name === 'client.js' || name.endsWith('.browser.js')) {
			out.push(p)
		}
	}
	return out
}

const files = walk(clientRoot)
let patched = 0
for (const file of files) {
	if (patchFile(file)) {
		patched++
		console.log(`patched ${file.slice(repoRoot.length + 1)}`)
	}
}

// Always ensure brand gate is open even if no {}.DSH_CLIENT_* remained.
const brandPath = join(clientRoot, 'ui-brand-official', 'lib', 'client.js')
const brandBefore = readFileSync(brandPath, 'utf8')
const brandAfter = forceOfficialProfile(brandBefore)
if (brandAfter !== brandBefore) {
	writeFileSync(brandPath, brandAfter)
	patched++
	console.log('patched dsh/client/ui-brand-official/lib/client.js (official gate)')
}

console.log(`patch-client-env-defines: ${patched} file(s); profile=${pin.DSH_CLIENT_BUILD_PROFILE} version=${pin.DSH_CLIENT_VERSION} commit=${pin.DSH_CLIENT_COMMIT_HASH}`)
if (files.some((f) => readFileSync(f, 'utf8').includes('{}.DSH_CLIENT_'))) {
	console.error('patch-client-env-defines: residual {}.DSH_CLIENT_* remains')
	process.exit(1)
}
const brand = readFileSync(brandPath, 'utf8')
if (/"local"\s*!==\s*[`'"]official[`'"]/.test(brand) || brand.includes('"local"!==`official`')) {
	console.error('patch-client-env-defines: brand gate still blocked on local profile')
	process.exit(1)
}
if (!brand.includes('sidebar.brand.mark') || !brand.includes('OfficialBrandName')) {
	console.error('patch-client-env-defines: official brand injectors missing from lib')
	process.exit(1)
}
console.log('OK official brand gate open')
