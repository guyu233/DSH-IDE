/**
 * Verify ModuleLoader client libs embed official `DSH_CLIENT_*` defines.
 * Ownership: `build-dsh-client.mjs` injects official env into client tsdown —
 * this script does not rewrite. Residual `{}.DSH_CLIENT_*` or a local brand
 * gate means rebuild with the official profile.
 *
 * Usage: node scripts/patch-client-env-defines.mjs
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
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
		DSH_CLIENT_BUILD_PROFILE: 'official',
	}
}

function walk(dir, out = []) {
	for (const entry of readdirSync(dir, { withFileTypes: true })) {
		const name = entry.name
		// Built output only: `node_modules` holds pnpm symlink trees whose
		// recursive links used to send this scan into an ELOOP.
		if (name === 'node_modules') continue
		const p = join(dir, name)
		if (entry.isDirectory()) {
			walk(p, out)
		} else if (name === 'client.js' || name.endsWith('.browser.js')) {
			out.push(p)
		}
	}
	return out
}

const pin = readPin()
const files = walk(clientRoot)
let failed = false

for (const file of files) {
	const text = readFileSync(file, 'utf8')
	if (text.includes('{}.DSH_CLIENT_')) {
		console.error(`residual {}.DSH_CLIENT_* → ${file.slice(repoRoot.length + 1)}`)
		failed = true
	}
}

const brandPath = join(clientRoot, 'ui-brand-official', 'lib', 'client.js')
if (!existsSync(brandPath)) {
	console.error('missing ui-brand-official/lib/client.js')
	process.exit(1)
}
const brand = readFileSync(brandPath, 'utf8')
if (/"local"\s*!==\s*[`'"]official[`'"]/.test(brand) || brand.includes('"local"!==`official`')) {
	console.error('brand gate still blocked on local profile; rebuild with DSH_BUILD_CLIENT_PROFILE=official')
	failed = true
}
if (!brand.includes('sidebar.brand.mark') || !brand.includes('OfficialBrandName')) {
	console.error('official brand injectors missing from lib')
	failed = true
}

if (failed) {
	process.exit(1)
}

console.log(`patch-client-env-defines: 0 file(s); profile=${pin.DSH_CLIENT_BUILD_PROFILE} version=${pin.DSH_CLIENT_VERSION} commit=${pin.DSH_CLIENT_COMMIT_HASH}`)
console.log('OK official brand gate open')
