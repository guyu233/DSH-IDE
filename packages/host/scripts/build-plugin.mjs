#!/usr/bin/env node
/**
 * Build the installable dsh-ide bundle.
 *
 * 1. Validate the DSH plugin manifest, exports, locale metadata, detail
 *    document, icon, patch, and publish coverage.
 * 2. Run the offline plugin probes unless --no-probes is passed.
 * 3. `npm pack` the plugin into `dist/` and verify the packed file list.
 *
 * Usage:
 *   node packages/host/scripts/build-plugin.mjs
 *   node packages/host/scripts/build-plugin.mjs --no-probes
 */
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'
import { scanPackagedApp } from '../../../scripts/dsh-scan-packaged-artifacts.mjs'
import { validateStagedManifest } from '../../../scripts/dsh-staged-manifest.mjs'

const pluginRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const { repoRoot } = await import(new URL('../../../scripts/_paths.mjs', import.meta.url).href)
const args = new Set(process.argv.slice(2))
const skipProbes = args.has('--no-probes')

function fail(message) {
	console.error(`build-plugin: ${message}`)
	process.exit(1)
}

function readJson(path) {
	return JSON.parse(readFileSync(path, 'utf8'))
}

/** Match a package `files` pattern against a package-relative POSIX path. */
function matchesFilesPattern(path, pattern) {
	if (pattern.endsWith('/**')) {
		const prefix = pattern.slice(0, -3)
		return path === prefix || path.startsWith(`${prefix}/`)
	}
	let source = '^'
	for (let index = 0; index < pattern.length; index += 1) {
		const char = pattern[index]
		if (char === '*' && pattern[index + 1] === '*') {
			source += '.*'
			index += 1
		} else if (char === '*') {
			source += '[^/]*'
		} else if ('\\^$+?.()|{}[]'.includes(char)) {
			source += `\\${char}`
		} else {
			source += char
		}
	}
	source += '$'
	return new RegExp(source).test(path)
}

function walk(dir, base = dir) {
	const out = []
	for (const entry of readdirSync(dir, { withFileTypes: true })) {
		if (entry.name === 'node_modules' || entry.name === 'dist' || entry.name === '.git') continue
		const abs = join(dir, entry.name)
		if (entry.isDirectory()) out.push(...walk(abs, base))
		else out.push(relative(base, abs).split('\\').join('/'))
	}
	return out
}

const pkg = readJson(join(pluginRoot, 'package.json'))
if (pkg.name !== 'dsh-ide') fail('package name must be dsh-ide')
if (typeof pkg.version !== 'string' || pkg.version.length === 0) fail('version is required')
if (pkg.type !== 'module') fail('type must be module')
if (pkg.private !== true) fail('private must stay true for the product bundle')
if (pkg.dsh?.bundle?.patch !== './cordis.patch.yml') fail('dsh.bundle.patch must point at ./cordis.patch.yml')
if (typeof pkg.engines?.dsh !== 'string' || pkg.engines.dsh.length === 0) fail('engines.dsh is required')
if (pkg.dsh?.client?.platform !== 'web') fail('dsh.client.platform must be web')
if (pkg.dsh?.client?.immediately !== true) fail('dsh.client.immediately must be true so menus register at boot')

for (const key of ['.', './client', './cordis.patch.yml', './locale/*.json', './icon', './package.json']) {
	if (pkg.exports?.[key] === undefined) fail(`exports["${key}"] is required`)
}
for (const key of ['.', './client', './icon', './package.json']) {
	const target = pkg.exports[key]
	const path = join(pluginRoot, target)
	if (!existsSync(path) || !statSync(path).isFile()) fail(`exports["${key}"] target is missing: ${target}`)
}
if (!existsSync(join(pluginRoot, 'catalog', 'locale', 'en.json'))) fail('catalog/locale/en.json is missing')

const files = Array.isArray(pkg.files) ? pkg.files : []
if (files.length === 0) fail('files[] is required')

// H26=A: client.js is a generated artifact — always build it before validating/packing.
{
	const built = spawnSync(process.execPath, [join(pluginRoot, 'scripts', 'build-catalog-client.mjs')], { stdio: 'inherit' })
	if (built.status !== 0) fail('build-catalog-client failed')
}

// ---- R-14 split gate: refuse to pack a tree without the overlay registry.
//
// The R-14 commits are split into A (upstream catch-up) and B (overlay
// migration). A carries `dsh/client` == pristine upstream and no overlay at all;
// it exists so a regression can be bisected to "upstream bump" vs "our forks",
// and it is deliberately NOT shippable. Its exact signature is a missing
// `dsh/ide-overlays/client-overlays.json`, so a refusal here turns "do not
// publish A" from a promise into a property of the packer: if A is ever checked
// out and packed by mistake, packing fails instead of shipping an IDE whose
// forks silently vanished.
const overlayRegistry = join(repoRoot, 'dsh', 'ide-overlays', 'client-overlays.json')
if (!existsSync(overlayRegistry)) {
	fail(
		'dsh/ide-overlays/client-overlays.json is missing  - this is the R-14 commit-A state ' +
			'(upstream catch-up without the client overlay). It builds but must not ship: ' +
			'apply the overlay (node scripts/materialize-dsh-client.mjs) before packing.',
	)
}
{
	const registry = readJson(overlayRegistry)
	if (registry.surface !== 'src') fail(`client-overlays.json surface is ${String(registry.surface ?? '(none)')}, expected src`)
	const forked = Object.keys(registry.packages ?? {})
	if (forked.length === 0) fail('client-overlays.json registers no packages  - refusing to pack a fork-less client tree')
	const forkFiles = forked.reduce((n, name) => n + Object.keys(registry.packages[name].files ?? {}).length, 0)
	if (forkFiles === 0) fail('client-overlays.json registers no files  - refusing to pack')
	console.log(`client overlay registry: ${forked.length} packages / ${forkFiles} files`)
}

// `app/` is the packaged IDE application (WI-042 包内携带). It is staged by
// scripts/dsh-stage-slim-app.mjs and shipped verbatim: its own file types,
// nested node_modules and asar bundles are not plugin source, so it is checked
// separately below rather than through the plugin's own file inventory.
const runtimeFiles = walk(pluginRoot).filter((path) => (
	/\.(js|mjs|json|yml|yaml|md|svg|png|jpe?g|webp)$/i.test(path)
	&& path !== 'package.json'
	&& path !== 'tsconfig.json'
	&& !path.startsWith('scripts/')
	&& !path.startsWith('app/')
))
runtimeFiles.push('scripts/dsh-ide-open.mjs')
if (!existsSync(join(pluginRoot, 'dist', 'index.js'))) fail('dist/index.js is missing — run node packages/host/scripts/build-host.mjs first')
const unpacked = runtimeFiles.filter((path) => !files.some((pattern) => matchesFilesPattern(path, pattern)))
if (unpacked.length > 0) fail(`files[] does not ship: ${unpacked.join(', ')}`)

// ---- WI-042 包内携带: the staged IDE app must be present and self-describing.
// The plugin tgz carries the app so a clean machine needs no checkout; the
// Electron runtime is still borrowed from Desktop (never shipped).
const appRoot = join(pluginRoot, 'app')
if (!files.some((pattern) => matchesFilesPattern('app/out/main.js', pattern))) {
	fail('files[] must ship app/** so the IDE app travels inside the tgz (WI-042)')
}
if (!existsSync(appRoot)) {
	fail('app/ is missing — stage it with: node scripts/dsh-stage-slim-app.mjs --from <packaged app>')
}
for (const required of [
	'package.json',
	'out/main.js',
	'out/cli.js',
	'product.json',
	'LICENSE.txt',
	'ThirdPartyNotices.txt',
	'cglicenses.json',
	'cgmanifest.json',
	'dsh-ide.packaged.json',
	'dsh/client/lib-manifest.json',
	'dsh/client/ui-layout/lib/client.js',
	'dsh/client/connection/lib/client.js',
	'out/media/letterpress-light.svg',
	'out/media/dsh-whale-mask.svg',
	'out/vs/workbench/contrib/dsh/browser/media/dsh-whale.svg',
]) {
	if (!existsSync(join(appRoot, required))) fail(`staged app omits ${required}`)
}
{
	const mainImpl = readFileSync(join(appRoot, 'out/mainImpl.js'), 'utf8')
	if (/new Set\(\[\s*["']__DSH_REMOTE_ACCESS__["']\s*,\s*["']__DSH_INSPECTOR__["']/.test(mainImpl)) {
		fail('app/out/mainImpl.js still injects __DSH_INSPECTOR__ — run scripts/dsh-strip-inspector-injection.mjs --into app')
	}
}
// Dev-only change detection data (baseline hashes, overlay registry, stamp,
// change report) must never travel inside app/ or the plugin tgz. The staged
// tree carries only modified package libs + a minimal routing manifest.
{
	const clientDir = join(appRoot, 'dsh', 'client')
	const stagedManifest = readJson(join(clientDir, 'lib-manifest.json'))
	for (const problem of validateStagedManifest(stagedManifest)) {
		fail(`staged lib-manifest.json invalid: ${problem}`)
	}
	const stagedDirs = readdirSync(clientDir, { withFileTypes: true }).filter((entry) => entry.isDirectory()).map((entry) => entry.name).sort()
	const declared = [...stagedManifest.packages].sort()
	if (stagedDirs.length !== declared.length || stagedDirs.some((name, i) => name !== declared[i])) {
		fail(`staged dsh/client packages mismatch: dirs=[${stagedDirs.join(', ')}] manifest=[${declared.join(', ')}]`)
	}
	const packaged = scanPackagedApp(appRoot)
	for (const problem of packaged.problems) {
		fail(problem)
	}
}
{
	const bytesInApp = Number(
		spawnSync(process.execPath, ['-e', `
			const { readdirSync, statSync } = require('node:fs')
			const { join } = require('node:path')
			let total = 0
			const walk = (d) => { for (const n of readdirSync(d)) { const p = join(d, n); const s = statSync(p); if (s.isDirectory()) walk(p); else total += s.size } }
			walk(process.argv[1]); process.stdout.write(String(total))
		`, appRoot], { encoding: 'utf8' }).stdout ?? '0',
	)
	const mb = (bytesInApp / 1024 / 1024).toFixed(1)
	console.log(`app/  OK ${mb} MB (Electron borrowed at runtime, not shipped)`)
}

const patch = readFileSync(join(pluginRoot, 'cordis.patch.yml'), 'utf8')
if (!/-\s*insert:/.test(patch) || !/name:\s*['"]?dsh-ide['"]?/.test(patch)) {
	fail('cordis.patch.yml must insert a dsh-ide row')
}

const locales = ['en', 'zh']
const dictionaries = {}
for (const language of locales) {
	const path = join(pluginRoot, 'catalog', 'locale', `${language}.json`)
	if (!existsSync(path)) fail(`locale ${language} is missing`)
	const dictionary = readJson(path)
	dictionaries[language] = dictionary
	if (typeof dictionary.meta?.title !== 'string' || dictionary.meta.title.trim() === '') fail(`locale ${language} meta.title is required`)
	if (typeof dictionary.meta?.description !== 'string' || dictionary.meta.description.trim() === '') fail(`locale ${language} meta.description is required`)
	if (!/[.。]$/.test(dictionary.meta.description.trim())) fail(`locale ${language} meta.description must end with punctuation`)
	const detail = dictionary.meta?.detail
	if (typeof detail !== 'string' || !detail.endsWith('.md')) fail(`locale ${language} meta.detail must name a Markdown file`)
	const documentPath = join(pluginRoot, detail)
	if (!existsSync(documentPath)) fail(`locale ${language} detail document is missing: ${detail}`)
	const lines = readFileSync(documentPath, 'utf8').split(/\r?\n/).map((line) => line.trim()).filter(Boolean)
	if (lines.length !== 1) fail(`${detail} must contain exactly one image line`)
	const image = lines[0].match(/^!\[([^\]]+)\]\(([^)]+)\)$/)
	if (image === null) fail(`${detail} must be a single Markdown image line`)
	const imagePath = resolve(dirname(documentPath), image[2])
	if (!existsSync(imagePath)) fail(`${detail} image is missing: ${image[2]}`)
	if (documentPath === imagePath) fail(`${detail} must not embed itself`)
}
const runtimeKeys = (dictionary) => Object.keys(dictionary).filter((key) => key !== 'meta').sort()
assert.deepEqual(runtimeKeys(dictionaries.zh), runtimeKeys(dictionaries.en), 'en/zh runtime keys must match')

const iconPath = join(pluginRoot, pkg.icon ?? pkg.exports['./icon'])
if (!existsSync(iconPath) || !statSync(iconPath).isFile()) fail('icon file is missing')
if (statSync(iconPath).size > 256 * 1024) fail('icon exceeds 256 KiB')
if (!['.svg', '.png', '.jpg', '.jpeg', '.webp'].includes(iconPath.slice(iconPath.lastIndexOf('.')).toLowerCase())) {
	fail('icon must be SVG, PNG, JPEG, or WebP')
}
if (iconPath.endsWith('.svg') && !readFileSync(iconPath, 'utf8').slice(0, 2048).includes('<svg')) {
	fail('icon.svg does not look like an SVG')
}

console.log(`manifest OK: ${pkg.name}@${pkg.version} · ${runtimeFiles.length} shipped files · locales ${locales.join('/')}`)

if (!skipProbes) {
	console.log('\n-- offline probes --')
	const result = spawnSync(process.execPath, [join(repoRoot, 'scripts', 'dsh-probe-plugin.mjs')], {
		cwd: repoRoot,
		stdio: 'inherit',
		env: process.env,
	})
	if (result.status !== 0) fail(`offline probes failed with exit ${result.status ?? 'null'}`)
}

const distDir = join(pluginRoot, 'dist')
mkdirSync(distDir, { recursive: true })
for (const entry of readdirSync(distDir)) {
	if (entry.startsWith(`${pkg.name}-`) && entry.endsWith('.tgz')) rmSync(join(distDir, entry), { force: true })
	if (entry === 'SHA256SUMS.txt') rmSync(join(distDir, entry), { force: true })
}

console.log('\n-- npm pack --')
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm'
const pack = spawnSync(`${npm} pack --json --pack-destination "${distDir}"`, {
	cwd: pluginRoot,
	shell: true,
	encoding: 'utf8',
	env: { ...process.env, npm_config_loglevel: 'error' },
})
if (pack.status !== 0) fail(`npm pack failed:\n${pack.stderr || pack.stdout}`)

let packed
try {
	packed = JSON.parse(pack.stdout.trim())
} catch {
	const start = pack.stdout.indexOf('[')
	packed = start >= 0 ? JSON.parse(pack.stdout.slice(start)) : undefined
}
if (!Array.isArray(packed) || packed.length !== 1) fail('npm pack did not report exactly one tarball')
const artifact = packed[0]
const artifactPath = join(distDir, artifact.filename)
if (!existsSync(artifactPath)) fail(`packed tarball is missing: ${artifactPath}`)

const packedPaths = new Set((artifact.files ?? []).map((file) => file.path))
for (const required of ['package.json', 'dist/index.js', 'dist/config.js', 'cordis.patch.yml', 'catalog/client.js', 'catalog/locale/en.json', 'catalog/locale/zh.json', 'docs/DETAIL.md', 'docs/DETAIL.zh.md', 'docs/preview.svg', 'icon.svg', 'app/LICENSE.txt', 'app/ThirdPartyNotices.txt', 'app/cglicenses.json', 'app/cgmanifest.json']) {
	if (!packedPaths.has(required)) fail(`packed tarball omits ${required}`)
}
for (const forbidden of [
	'node_modules',
	'scripts/probe-',
	'dist/dsh-ide-',
	'dist/SHA256SUMS.txt',
	'app/dsh/client/client-baseline.json',
	'app/dsh/client/client-overlays.json',
	'app/dsh/client/lib-stamp.json',
	'app/dsh/client/SOURCE.md',
	'dsh/ide-overlays/',
	'.build/',
	// AO stage 4 batch 6 (2026-12-24): the platform package copy under native/packages/** duplicates the root .node byte-for-byte; npm pack excludes it via files[] and it must never come back.
	'native/packages/',
]) {
	if ([...packedPaths].some((path) => path === forbidden || path.startsWith(`${forbidden}/`) || (forbidden.endsWith('/') && path.startsWith(forbidden)) || (forbidden.startsWith('app/') && path === forbidden))) {
		fail(`packed tarball includes ${forbidden}`)
	}
}

const bytes = readFileSync(artifactPath)
const digest = createHash('sha256').update(bytes).digest('hex')
writeFileSync(join(distDir, 'SHA256SUMS.txt'), `${digest}  ${artifact.filename}\n`, 'utf8')

console.log(`artifact: ${relative(repoRoot, artifactPath)} (${artifact.size} bytes)`)
console.log(`sha256:   ${digest}`)
console.log(`files:    ${packedPaths.size}`)
console.log('build OK')
