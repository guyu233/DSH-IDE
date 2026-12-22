#!/usr/bin/env node
/**
 * W4.1 S3 — extension resource loader must not wake the gallery manifest /
 * shared process on a local extension-resource read.
 *
 * Root cause (W4.1 G1-7 S3): WorkbenchThemeService (Eager) loads theme/icon
 * resources through IExtensionResourceLoaderService -> ExtensionResourceLoaderService
 * -> AbstractExtensionResourceLoaderService ctor `_initPromise = this._init()`
 * -> getExtensionGalleryManifest() -> WorkbenchExtensionGalleryManifestService
 * .initializeChannels() -> sharedProcessService.getChannel(...).call -> connect
 * -> shared process wakes in the steady state.
 *
 * Fix (W4.1-1): `_initPromise` no longer starts in the ctor; `ensureInit()` is
 * called only from gallery-facing paths: supportsExtensionGalleryResources(),
 * getExtensionGalleryResourceURL(), or isExtensionGalleryResource(uri) when the
 * URI has a candidate gallery authority.
 *
 * This probe pins both halves: a local extension read stays init-free, and a
 * real gallery call still initializes the manifest service.
 */
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const repoRoot = join(here, '..', '..', '..', '..')
const sourcePath = join(repoRoot, 'packages/workbench/src/vs/platform/extensionResourceLoader/common/extensionResourceLoader.ts')
const source = readFileSync(sourcePath, 'utf8')

// ---- static pin: ctor does not start _init(); ensureInit exists -------------
const ctorStart = source.indexOf('constructor(')
const ctorEnd = source.indexOf('\n\t}', ctorStart)
assert.ok(ctorStart !== -1 && ctorEnd !== -1, 'AbstractExtensionResourceLoaderService constructor found')
const ctorText = source.slice(ctorStart, ctorEnd)
assert.equal(/this\._init\s*\(/.test(ctorText), false, 'ctor must NOT call this._init() (W4.1 S3)')
assert.equal(ctorText.includes('_initPromise'), false, 'ctor must NOT assign _initPromise (W4.1 S3)')
assert.match(source, /private\s+ensureInit\(\)\s*:\s*Promise<void>/, 'ensureInit() exists (W4.1 S3)')
assert.match(source, /private\s+_initPromise\s*:\s*Promise<void>\s*\|\s*undefined/, '_initPromise is lazily assigned')
assert.equal((source.match(/this\._init\(\)/g) || []).length, 1, 'this._init() has exactly one call site (ensureInit)')
assert.match(source.slice(source.indexOf('private ensureInit()'), source.indexOf('private async _init(')), /this\._init\(\)/, 'the single _init() call sits in ensureInit()')

// The three gallery-facing gates must go through ensureInit().
const supportsBody = source.slice(source.lastIndexOf('supportsExtensionGalleryResources(): Promise<boolean> {'))
assert.match(supportsBody.slice(0, 400), /await this\.ensureInit\(\)/, 'supportsExtensionGalleryResources awaits ensureInit()')
const urlBody = source.slice(source.lastIndexOf('getExtensionGalleryResourceURL('))
assert.match(urlBody.slice(0, 600), /await this\.ensureInit\(\)/, 'getExtensionGalleryResourceURL awaits ensureInit()')
const isBody = source.slice(source.lastIndexOf('async isExtensionGalleryResource('))
assert.match(isBody.slice(0, 800), /const candidate = this\._getExtensionGalleryAuthority\(uri\)/, 'isExtensionGalleryResource computes candidate authority first')
assert.match(isBody.slice(0, 800), /if \(!candidate\) \{\s*return false;/, 'no candidate -> false without init')
assert.equal(/sharedProcess/i.test(source), false, 'extensionResourceLoader.ts does not mention sharedProcess')

// ---- behavioral pin: bundle the real source and drive it --------------------
const require = createRequire(join(repoRoot, 'package.json'))
const esbuild = require('esbuild')
const build = await esbuild.build({
	entryPoints: [sourcePath], bundle: true, platform: 'node', format: 'esm', write: false,
})
const outDir = mkdtempSync(join(tmpdir(), 'dsh-s3-probe-'))
const outFile = join(outDir, 'extensionResourceLoader.mjs')
writeFileSync(outFile, build.outputFiles[0].text)
const mod = await import(pathToFileURL(outFile).href)
const { AbstractExtensionResourceLoaderService } = mod

const template = 'https://marketplace.example.com/{publisher}/{name}/{version}/{path}'
const manifest = {
	version: '1.0',
	resources: [{ id: template, type: 'ExtensionResourceUriTemplate' }],
	capabilities: { extensionQuery: {} },
}
const { URI } = await import(pathToFileURL(join(outDir, 'extensionResourceLoader.mjs')).href).catch(() => ({}))

function makeService() {
	let manifestCalls = 0
	const manifestService = {
		extensionGalleryManifestStatus: 'available',
		onDidChangeExtensionGalleryManifestStatus: () => ({ dispose() {} }),
		onDidChangeExtensionGalleryManifest: () => ({ dispose() {} }),
		getExtensionGalleryManifest: async () => { manifestCalls += 1; return manifest },
		getAccessToken: async () => undefined,
	}
	class TestResourceLoader extends AbstractExtensionResourceLoaderService {
		constructor() {
			super(
				{ readFile: async () => ({ value: { toString: () => '' } }) },
				{}, {}, {}, {}, manifestService, { error() {}, info() {}, warn() {} },
			)
		}
		async readExtensionResource() { return '' }
	}
	const service = new TestResourceLoader()
	return { service, calls: () => manifestCalls }
}

// local vscode-file URI (authority has no dot -> no candidate gallery authority)
const localUri = { scheme: 'vscode-file', authority: 'vscode-app', path: '/Applications/Code.app/Contents/Resources/app/extensions/theme-defaults' }

{
	const { service, calls } = makeService()
	assert.equal(calls(), 0, 'ctor does NOT call getExtensionGalleryManifest (S3 fix)')
	const isGallery = await service.isExtensionGalleryResource(localUri)
	assert.equal(isGallery, false, 'local URI is not a gallery resource')
	assert.equal(calls(), 0, 'local isExtensionGalleryResource does NOT trigger manifest init')
	// a second local read is equally inert
	assert.equal(await service.isExtensionGalleryResource(localUri), false)
	assert.equal(calls(), 0, 'repeat local read stays init-free')
}

{
	// Real gallery path still initializes: supportsExtensionGalleryResources() awaits ensureInit().
	const { service, calls } = makeService()
	const supported = await service.supportsExtensionGalleryResources()
	assert.equal(supported, true, 'gallery support true once manifest has an extension resource template')
	assert.equal(calls(), 1, 'real gallery call initializes manifest service exactly once')
	await service.supportsExtensionGalleryResources()
	assert.equal(calls(), 1, 'ensureInit memoizes (no repeat init)')
}

{
	// getExtensionGalleryResourceURL is a gallery-facing call: triggers init.
	const { service, calls } = makeService()
	const uri = await service.getExtensionGalleryResourceURL({ publisher: 'publisher', name: 'extension', version: '1.0.0' })
	assert.ok(uri, 'gallery resource URL returned after init')
	assert.equal(calls(), 1, 'getExtensionGalleryResourceURL triggers manifest init')
}

{
	// A URI whose authority has a candidate (a dot) still awaits ensureInit and compares.
	const { service, calls } = makeService()
	const galleryHost = { scheme: 'https', authority: 'marketplace.example.com', path: '/x' }
	const isGallery = await service.isExtensionGalleryResource(galleryHost)
	assert.equal(calls(), 1)
	assert.equal(typeof isGallery, 'boolean', 'candidate authority path proceeds through ensureInit')
}

rmSync(outDir, { recursive: true, force: true })
console.log('OK W4.1 S3 extensionResourceLoader: ctor init-free, local read no gallery manifest / shared process; gallery path still initializes')
