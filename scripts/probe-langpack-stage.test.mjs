#!/usr/bin/env node
/**
 * Probe for scripts/dsh-langpack-stage.mjs (AO-16).
 * Uses only a temporary fixture tree under os.tmpdir(); cleans up on exit.
 */
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { stageLanguagePacks } from './dsh-langpack-stage.mjs'

const root = mkdtempSync(join(tmpdir(), 'dsh-langpack-probe-'))
const sourceDir = join(root, 'i18n')
const appDir = join(root, 'app')
const packDir = join(sourceDir, 'vscode-language-pack-zh-hans')
const srcTranslations = join(packDir, 'translations')
const nlsKeysPath = join(root, 'nls.keys.json')

function writeJson(path, value) {
	mkdirSync(join(path, '..'), { recursive: true })
	writeFileSync(path, `${JSON.stringify(value, null, '\t')}\n`)
}

try {
	writeJson(join(packDir, 'package.json'), {
		name: 'vscode-language-pack-zh-hans',
		publisher: 'MS-CEINTL',
		version: '1.148.0',
		engines: { vscode: '^1.148.0' },
		scripts: { postinstall: 'should be dropped' },
		dependencies: { something: '1.0.0' },
		contributes: {
			localizations: [{
				languageId: 'zh-cn',
				languageName: 'Chinese Simplified',
				localizedLanguageName: '中文(简体)',
				translations: [
					{ id: 'vscode', path: './translations/main.i18n.json' },
					{ id: 'ms-vscode.js-debug', path: './translations/extensions/ms-vscode.js-debug.i18n.json' },
				],
			}],
		},
	})
	writeJson(join(srcTranslations, 'main.i18n.json'), {
		'': ['copyright'],
		version: '1.0.0',
		contents: {
			'mod/a': { k1: '一', k2: '二', obsolete: '三' },
			'vs/platform/agentHost/common/x': { k1: '代理一' },
		},
	})
	writeJson(join(appDir, 'product.json'), { version: '1.151.1' })
	writeJson(nlsKeysPath, [
		['mod/a', ['k1', 'k2']],
		['vs/platform/chatContracts/common/x', ['k1', 'kAliasMissing']],
	])

	// Missing sourceDir fails closed.
	let missingThrew = false
	try {
		await stageLanguagePacks({ appDir, sourceDir: join(root, 'does-not-exist'), nlsKeysPath, vsCodeVersion: '1.151.1' })
	} catch {
		missingThrew = true
	}
	assert.equal(missingThrew, true, 'missing sourceDir must throw')

	// Default vsCodeVersion comes from dsh/upstream.lock.json (real workbench tag).
	assert.equal(JSON.parse(readFileSync(new URL('../dsh/upstream.lock.json', import.meta.url), 'utf8')).workbench.tag.startsWith('1.'), true)

	// Missing nls.keys.json fails closed.
	let missingNlsThrew = false
	try {
		await stageLanguagePacks({ appDir, sourceDir, nlsKeysPath: join(root, 'no-nls.json'), vsCodeVersion: '1.151.1' })
	} catch {
		missingNlsThrew = true
	}
	assert.equal(missingNlsThrew, true, 'missing nls.keys.json must throw')

	const result = await stageLanguagePacks({ appDir, sourceDir, nlsKeysPath, vsCodeVersion: '1.151.1' })
	assert.equal(result.ok, true)
	assert.equal(result.productVersion, '1.151.1')
	assert.equal(result.vsCodeVersion, '1.151.1')
	assert.ok(result.totalBytes > 0)
	assert.equal(result.packs.length, 1)

	const zh = result.packs.find((p) => p.dir === 'vscode-language-pack-zh-hans')
	assert.ok(zh)
	assert.equal(zh.languageId, 'zh-cn')
	assert.equal(zh.version, '1.148.0')
	assert.equal(zh.originalKeys, 4)
	assert.equal(zh.keptKeys, 3)
	assert.equal(zh.aliasedKeys, 1)
	assert.equal(zh.missingKeys, 1)
	assert.equal(zh.coverage, 0.75)

	const dest = join(appDir, 'extensions', 'vscode-language-pack-zh-hans')
	const pkg = JSON.parse(readFileSync(join(dest, 'package.json'), 'utf8'))
	assert.equal(pkg.version, '1.148.0')
	assert.equal(pkg.name, 'vscode-language-pack-zh-hans')
	assert.equal(pkg.publisher, 'MS-CEINTL')
	assert.deepEqual(pkg.engines, { vscode: '^1.148.0' })
	assert.equal(pkg.scripts, undefined)
	assert.equal(pkg.dependencies, undefined)
	assert.equal(pkg.contributes.localizations.length, 1)
	assert.equal(pkg.contributes.localizations[0].languageId, 'zh-cn')
	assert.deepEqual(pkg.contributes.localizations[0].translations, [
		{ id: 'vscode', path: './translations/main.i18n.json' },
	])
	assert.ok(readFileSync(join(dest, 'package.json'), 'utf8').endsWith('\n'))
	assert.ok(!readFileSync(join(dest, 'package.json'), 'utf8').endsWith('\n\n'))

	const main = JSON.parse(readFileSync(join(dest, 'translations', 'main.i18n.json'), 'utf8'))
	assert.equal(main.version, '1.0.0')
	assert.deepEqual(main.contents['mod/a'], { k1: '一', k2: '二' })
	assert.deepEqual(main.contents['vs/platform/chatContracts/common/x'], { k1: '代理一' })
	assert.equal(main.contents['vs/platform/agentHost/common/x'], undefined)
	assert.equal(Object.keys(main.contents).length, 2)

	const compat = JSON.parse(readFileSync(join(dest, 'langpack-compat.json'), 'utf8'))
	assert.deepEqual(compat, {
		sourceVersion: '1.148.0',
		targetVsCodeVersion: '1.151.1',
		targetProductVersion: '1.151.1',
		coverage: 0.75,
		missingKeys: 1,
		originalKeys: 4,
	})
	assert.equal(existsSync(join(dest, 'README.md')), false)

	console.log('OK langpack-stage: 3 kept keys (1 aliased), coverage 0.7500, compat manifest verified')
	process.exit(0)
} catch (error) {
	console.error(error)
	process.exit(1)
} finally {
	rmSync(root, { recursive: true, force: true })
}
