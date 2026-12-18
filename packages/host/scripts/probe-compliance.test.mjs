/**
 * Compliance gate (C-R1..C-R8, static half of the 2026-12-18 compliance closeout).
 *
 * Pins the engineering-side license/brand baseline without judging legal questions:
 * - the four root license/cg files exist, are non-empty and travel in the staged app
 *   (LICENSE.txt / ThirdPartyNotices.txt / cglicenses.json / cgmanifest.json SHA-256)
 * - LICENSE.txt keeps the upstream MIT text + Microsoft copyright line and adds the
 *   DSH-IDE contributors line
 * - product.json (source + staged) points its license/issue URLs at this repository,
 *   carries no active telemetry/update/crash keys and no upstream CDN webview template
 * - root package.json repository/bugs point at this repository
 * - the Q52 null telemetry/update services are still the only owners (no fallback)
 * - the DSH-IDE platform icons are the new hashes; the old upstream VS Code hashes fail
 *
 * Needs the staged packages/host/app (gulp + dsh-stage-slim-app.mjs first).
 */
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const scriptsDir = dirname(fileURLToPath(import.meta.url))
const pluginRoot = join(scriptsDir, '..')
const { repoRoot } = await import(new URL('../../../scripts/_paths.mjs', import.meta.url).href)
const app = join(pluginRoot, 'app')

const PROJECT = 'https://github.com/guyu233/DSH-IDE'
const LICENSE_URL = `${PROJECT}/blob/main/LICENSE.txt`
const ISSUES_URL = `${PROJECT}/issues`
const LICENSE_FILES = ['LICENSE.txt', 'ThirdPartyNotices.txt', 'cglicenses.json', 'cgmanifest.json']

const read = (abs) => readFileSync(abs, 'utf8')
const readJson = (abs) => JSON.parse(read(abs))
const sha256 = (abs) => createHash('sha256').update(readFileSync(abs)).digest('hex')
const stripJsonc = (text) => text.replace(/^\s*\/\/.*$/gm, '')
const normUrl = (value) => String(value ?? '').replace(/\.git$/, '').replace(/\/$/, '')

function assertNonEmpty(abs, label) {
	assert.ok(existsSync(abs), `${label} missing: ${abs}`)
	assert.ok(statSync(abs).isFile() && statSync(abs).size > 0, `${label} is not a non-empty file: ${abs}`)
}

// 1) four root license/cg files exist and are non-empty
for (const name of LICENSE_FILES) assertNonEmpty(join(repoRoot, name), `root ${name}`)

// 2) MIT lineage preserved (Microsoft line + full MIT permission text) and DSH-IDE attribution added
const license = read(join(repoRoot, 'LICENSE.txt'))
assert.match(license, /Copyright \(c\) 2015 - present Microsoft Corporation/, 'LICENSE must keep the Microsoft copyright line')
assert.match(license, /Permission is hereby granted, free of charge/, 'LICENSE must keep the MIT permission text')
assert.match(license, /THE SOFTWARE IS PROVIDED "AS IS"/, 'LICENSE must keep the MIT warranty disclaimer')
assert.match(license, /Copyright \(c\) 2026 DSH-IDE contributors/, 'LICENSE must add the DSH-IDE contributors copyright line')

// 3) root <-> staged app SHA-256 equality for all four files (stage is mandatory; no skip)
for (const name of LICENSE_FILES) {
	const rootPath = join(repoRoot, name)
	const appPath = join(app, name)
	assertNonEmpty(appPath, `staged app ${name} (run gulp + dsh-stage-slim-app first)`)
	assert.equal(sha256(appPath), sha256(rootPath), `staged app ${name} differs from root`)
}

// cg manifests stay parseable (cglicenses.json is JSONC with leading // comments)
const cgManifest = readJson(join(repoRoot, 'cgmanifest.json'))
assert.ok(Array.isArray(cgManifest.registrations), 'cgmanifest.json must contain registrations[]')
assert.ok(cgManifest.registrations.length > 0, 'cgmanifest.json registrations must not be empty')
const cgLicenses = JSON.parse(stripJsonc(read(join(repoRoot, 'cglicenses.json'))))
assert.ok(Array.isArray(cgLicenses), 'cglicenses.json must contain an array')
assert.ok(cgLicenses.length > 0, 'cglicenses.json must not be empty')

// 4) product URLs (source + staged app) point at this repository
const sourceProductPath = join(repoRoot, 'packages/workbench/product.json')
const appProductPath = join(app, 'product.json')
assertNonEmpty(appProductPath, 'staged app product.json')
const product = readJson(sourceProductPath)
const appProduct = readJson(appProductPath)
assert.equal(product.licenseName, 'MIT')
assert.equal(product.licenseFileName, 'LICENSE.txt')
assert.equal(product.licenseUrl, LICENSE_URL)
assert.equal(product.serverLicenseUrl, LICENSE_URL)
assert.equal(product.reportIssueUrl, ISSUES_URL)
for (const key of ['licenseUrl', 'serverLicenseUrl', 'reportIssueUrl', 'webviewContentExternalBaseUrlTemplate', 'licenseName', 'licenseFileName']) {
	assert.equal(appProduct[key], product[key], `staged app product.json ${key} is stale`)
}

// 5) no active telemetry/update/crash keys, no upstream CDN / insider template
const productText = read(sourceProductPath)
assert.doesNotMatch(productText, /vscode-cdn\.net/i, 'product.json must not point to vscode-cdn.net')
assert.doesNotMatch(productText, /\binsider\b/i, 'product.json must not carry insider templates')
assert.equal('agentsTelemetryAppName' in product, false, 'product.json must not carry the upstream agentsTelemetryAppName key')
for (const [key, value] of Object.entries(product)) {
	if (!/telemetry|update|crash/i.test(key)) continue
	const inactive = value == null || value === false || value === '' || (Array.isArray(value) && value.length === 0)
	assert.ok(inactive, `active product key ${key}=${JSON.stringify(value)}`)
}
const webview = product.webviewContentExternalBaseUrlTemplate
assert.ok(webview === undefined || /^vscode-webview:\/\/\{\{uuid\}\}\/?$/.test(webview), 'webview template must be absent or vscode-webview://{{uuid}}')

// 6) root package.json points at this repository
const pkg = readJson(join(repoRoot, 'package.json'))
assert.equal(normUrl(pkg.repository?.url), PROJECT)
assert.equal(normUrl(pkg.bugs?.url), ISSUES_URL)

// 7) DSH null telemetry/update services (Q52 contract) must remain the only owners
const vs = join(repoRoot, 'packages/workbench/src/vs')
const owner = read(join(vs, 'workbench/contrib/dsh/browser/stubs/dshNullProductServices.contribution.ts'))
for (const [id, impl] of [
	['IUpdateService', 'DshNullUpdateService'],
	['ITelemetryService', 'NullTelemetryServiceShape'],
	['ICustomEndpointTelemetryService', 'NullEndpointTelemetryService'],
]) {
	assert.match(
		owner,
		new RegExp('registerSingleton\\(\\s*' + id + '\\s*,\\s*' + impl + '\\s*,\\s*InstantiationType\\.Lazy\\s*\\)'),
		`null service owner missing: ${id} -> ${impl}`,
	)
}
const contrib = read(join(vs, 'workbench/contrib/dsh/browser/dsh.contribution.ts'))
assert.ok(contrib.includes('./stubs/dshNullProductServices.contribution.js'), 'dsh.contribution must import the null product services')
assert.ok(existsSync(join(vs, 'platform/dsh/common/dshNullUpdateService.ts')), 'DshNullUpdateService must live under platform/dsh/common')
for (const rel of [
	'workbench/services/update/electron-browser/updateService.ts',
	'workbench/services/telemetry/electron-browser/telemetryService.ts',
	'platform/telemetry/electron-browser/customEndpointTelemetryService.ts',
]) {
	assert.equal(existsSync(join(vs, rel)), false, `old implementation must stay gone: ${rel}`)
}

// 8) icons: new DSH-IDE (whale) hashes only; the old upstream VS Code hashes are explicitly not a pass
// The win32 code.* icons were already the DSH whale before this closeout (they matched the
// DeepSeek Harness app icon pixel-for-pixel); their hashes are unchanged and are NOT upstream
// VS Code hashes. Only darwin/linux/server still carried the old VS Code mark and were replaced.
const OLD_UPSTREAM_ICON_SHA256 = {
	'packages/workbench/resources/darwin/code.icns': '9a8e62dcb766f84eef6debdb2d59d1222a1f102c18f8ffc9de157f1cdc509926',
	'packages/workbench/resources/linux/code.png': '889cd840762a5d03ccbfddaf48807b09aed05ab36f4d4ddb0058b44886b59287',
	'packages/workbench/resources/linux/rpm/code.xpm': 'cff9f8e81cdd0fdd34abdb347217fe2c23eec5323d7e29bf7a1364bf28be3c8a',
	'packages/workbench/resources/server/code-192.png': '40b1e372912ae980e545b1b5a77a9afd95c805be7e3df28447aeafb3dd2245c9',
	'packages/workbench/resources/server/code-512.png': '0f068c12efe1ae7bba876c770d1b8e9b966b03488b55b8a99c0834259e993bd8',
	'packages/workbench/resources/server/favicon.ico': '1469304f522f6ce66c5b48f6a25d49842ef7b27e6c2535958f2c96d98fe5af2b',
}
// All ten platform icons now carry the DSH whale (new hashes recorded here).
const NEW_ICON_SHA256 = {
	'packages/workbench/resources/win32/code.ico': '711a66cb0d2983a1d41c1177c0b9cb498b2ac3f11e48623f2b8f2cc25f94f04b',
	'packages/workbench/resources/win32/code.png': 'ee7be9bfd7c64a1e01580da949503dfaa52d90424580af04ff423c01b2b41272',
	'packages/workbench/resources/win32/code_150x150.png': '52170ad799cb377d47b7bab451033809620dd50c5344143db82fbed40495cbff',
	'packages/workbench/resources/win32/code_70x70.png': '0c9b1675163a084295e8cd9c2797c8e20eb2a22bfa2582b434ddf66b4f6a9fce',
	'packages/workbench/resources/darwin/code.icns': 'd74d5800188f2ba45bb7ee1605f2010d8b40b3ea41f0057c4672df0336d03b14',
	'packages/workbench/resources/linux/code.png': '77b8e1fc5656ae0fb9863352aceb241f4df25d79e0b229456ba47bfd90c19a0a',
	'packages/workbench/resources/linux/rpm/code.xpm': '21b8f7120468ab713fe940b8db56d0b4e377402c5927a3eda42479b952e4e683',
	'packages/workbench/resources/server/code-192.png': '1c74af8a399dcc96917949d4936cdd44606ff547f6d692bbbfeea1d4d0b0e6a6',
	'packages/workbench/resources/server/code-512.png': '884142e8f73fe8556969937fd3574882497f63e211f94ce6cdb352fd55b2b429',
	'packages/workbench/resources/server/favicon.ico': '29b6191602a05b3d6666a4a8282b329744d20ea5042db63ca12017681f979235',
}
for (const [rel, expected] of Object.entries(NEW_ICON_SHA256)) {
	const abs = join(repoRoot, rel)
	assertNonEmpty(abs, `icon ${rel}`)
	const actual = sha256(abs)
	if (OLD_UPSTREAM_ICON_SHA256[rel]) {
		assert.notEqual(actual, OLD_UPSTREAM_ICON_SHA256[rel], `${rel} still uses the upstream VS Code icon hash`)
	}
	assert.equal(actual, expected, `${rel} sha256 mismatch`)
}
assert.equal(sha256(join(repoRoot, 'packages/workbench/resources/linux/rpm/code.xpm')).length, 64)
assert.match(read(join(repoRoot, 'packages/workbench/resources/linux/rpm/code.xpm')).slice(0, 80), /^\/\* XPM \*\//, 'xpm header')

// 9) staged app copies of the icons that gulp ships must match the source icons
for (const rel of [
	'packages/workbench/resources/win32/code.ico',
	'packages/workbench/resources/win32/code_150x150.png',
	'packages/workbench/resources/win32/code_70x70.png',
]) {
	const stagedRel = rel.replace('packages/workbench/', '')
	const stagedAbs = join(app, stagedRel)
	if (existsSync(stagedAbs)) {
		assert.equal(sha256(stagedAbs), sha256(join(repoRoot, rel)), `staged app ${stagedRel} is stale`)
	}
}

console.log('OK compliance: license/cg hashes + attribution, product URLs, no active telemetry/update/crash, null services, origin, DSH icons')
