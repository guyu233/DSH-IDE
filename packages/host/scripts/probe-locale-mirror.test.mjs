#!/usr/bin/env node
/**
 * AO-16 — DSH locale ↔ VS Code language pack mirror probe.
 *
 * (a) 8 DSH→VS Code locale mappings.
 * (b) OS-language fallback order (exact id, then primary subtag).
 * (c) seedLanguagePacks: version-matched pack, version-mismatched pack with
 *     and without matching langpack-compat.json, missing translation entries,
 *     hash/path/label shape, and no-rewrite on repeat calls.
 */
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const { DSH_TO_VSCODE_LOCALE, resolveIdeLocale, seedLanguagePacks } = await import('../src/adapters/runtime/locale-mirror.ts')

// (a) 8 mappings incl. pt->pt-br, zh->zh-cn
assert.deepEqual(DSH_TO_VSCODE_LOCALE, {
	zh: 'zh-cn', en: 'en', ja: 'ja', es: 'es', fr: 'fr', de: 'de', ru: 'ru', pt: 'pt-br',
})
for (const [dsh, vscode] of Object.entries(DSH_TO_VSCODE_LOCALE)) {
	assert.equal(resolveIdeLocale(dsh), vscode, `preference ${dsh} → ${vscode}`)
	assert.equal(resolveIdeLocale(dsh.toUpperCase()), vscode, `case-insensitive ${dsh}`)
}
assert.equal(resolveIdeLocale('xx'), 'en', 'unknown preference falls back to en')
assert.equal(resolveIdeLocale(undefined), 'en')
assert.equal(resolveIdeLocale(42), 'en')

// (b) OS language detection order (same as DSH detectBrowserLocale)
assert.equal(resolveIdeLocale(undefined, ['zh-CN']), 'zh-cn')
assert.equal(resolveIdeLocale(undefined, ['ja-JP', 'en-US']), 'ja')
assert.equal(resolveIdeLocale(undefined, ['pt-BR']), 'pt-br')
assert.equal(resolveIdeLocale(undefined, ['xx-YY']), 'en')
assert.equal(resolveIdeLocale('fr', ['ja-JP']), 'fr', 'explicit preference wins over OS')

// (c) seedLanguagePacks with a temporary nav/app directory
const root = mkdtempSync(join(tmpdir(), 'dsh-ide-locale-mirror-'))
const appDir = join(root, 'app')
const extensionsDir = join(appDir, 'extensions')
const userDataDir = join(root, 'vscode-data')
const productVersion = '1.151.1'

function writeJson(path, value) {
	mkdirSync(join(path, '..'), { recursive: true })
	writeFileSync(path, JSON.stringify(value, null, 2) + '\n', 'utf8')
}

function makePack(dirName, { version, languageId, label, translations }) {
	const packDir = join(extensionsDir, dirName)
	const localization = {
		languageId,
		languageName: 'Language Name',
		localizedLanguageName: label,
		translations: Object.entries(translations).map(([id, rel]) => ({ id, path: rel })),
	}
	writeJson(join(packDir, 'package.json'), {
		publisher: 'MS-CEINTL',
		name: dirName,
		version,
		engines: { vscode: '*' },
		contributes: { localizations: [localization] },
	})
	for (const rel of Object.values(translations)) {
		if (typeof rel !== 'string') continue
		const abs = resolve(packDir, rel)
		mkdirSync(join(abs, '..'), { recursive: true })
		writeFileSync(abs, '{}', 'utf8')
	}
	return packDir
}

try {
	// Staged product.json.version is the DSH product version; the VS Code baseline lives in dsh-ide.packaged.json.
	writeJson(join(appDir, 'product.json'), { version: '1.0.0-dev.2' })
	writeJson(join(appDir, 'dsh-ide.packaged.json'), { vsCodeVersion: productVersion })
	// Version-matched pack, with one missing translation entry (must be omitted).
	const zhPackDir = makePack('vscode-language-pack-zh-hans', {
		version: '1.151.1',
		languageId: 'zh-cn',
		label: '简体中文',
		translations: {
			vscode: 'translations/main.i18n.json',
			missing: null,
		},
	})
	// Version-mismatched pack with no compatibility declaration → rejected.
	const jaPackDir = makePack('vscode-language-pack-ja', {
		version: '1.148.0',
		languageId: 'ja',
		label: '日本語',
		translations: { vscode: 'translations/main.i18n.json' },
	})
	// Version-mismatched pack with a matching compat declaration → seeded.
	const esPackDir = makePack('vscode-language-pack-es', {
		version: '1.148.0',
		languageId: 'es',
		label: 'Español',
		translations: { vscode: 'translations/main.i18n.json' },
	})
	writeJson(join(esPackDir, 'langpack-compat.json'), {
		targetVsCodeVersion: productVersion,
		targetProductVersion: '1.0.0-dev.2',
		sourceVersion: '1.148.0',
		coverage: 0.99,
		missingKeys: 3,
	})

	const first = seedLanguagePacks({ appDir, userDataDir })
	assert.equal(first.ok, true, 'seed ok')
	assert.deepEqual(first.seeded.sort(), ['es', 'zh-cn'])
	assert.deepEqual(first.compat, ['es'])
	assert.equal(first.rejected.length, 1)
	assert.equal(first.rejected[0].dir, jaPackDir)
	assert.equal(first.rejected[0].version, '1.148.0')
	assert.equal(first.rejected[0].vsCodeVersion, productVersion)
	assert.match(first.rejected[0].reason, /langpack-compat/)

	const packs = JSON.parse(readFileSync(join(userDataDir, 'languagepacks.json'), 'utf8'))
	assert.deepEqual(Object.keys(packs).sort(), ['es', 'zh-cn'])
	const zh = packs['zh-cn']
	assert.equal(zh.label, '简体中文', 'label uses localizedLanguageName')
	assert.match(zh.hash, /^[0-9a-f]{32}$/, 'hash is 32 hex')
	const expectedHash = createHash('md5').update('ms-ceintl.vscode-language-pack-zh-hans').update('1.151.1').digest('hex')
	assert.equal(zh.hash, expectedHash, 'hash matches languagePacks.ts algorithm')
	assert.deepEqual(zh.extensions, [{
		extensionIdentifier: { id: 'ms-ceintl.vscode-language-pack-zh-hans' },
		version: '1.151.1',
	}])
	assert.deepEqual(Object.keys(zh.translations), ['vscode'], 'missing translation file omitted')
	assert.equal(zh.translations.vscode, resolve(zhPackDir, 'translations/main.i18n.json'))
	assert.ok(zh.translations.vscode.startsWith(root), 'translations are absolute paths')
	assert.equal(packs.es.label, 'Español')
	assert.deepEqual(Object.keys(packs.es.translations), ['vscode'])

	const mtimeBefore = statSync(join(userDataDir, 'languagepacks.json')).mtimeMs
	const second = seedLanguagePacks({ appDir, userDataDir })
	assert.equal(second.ok, true)
	assert.equal(statSync(join(userDataDir, 'languagepacks.json')).mtimeMs, mtimeBefore, 'repeat call must not rewrite')

	// Wrong compat target remains rejected (fail-closed).
	writeJson(join(jaPackDir, 'langpack-compat.json'), { targetVsCodeVersion: '1.999.0', sourceVersion: '1.148.0' })
	const third = seedLanguagePacks({ appDir, userDataDir })
	assert.equal(third.rejected.length, 1, 'mismatched compat target is rejected')
	assert.deepEqual(third.seeded.sort(), ['es', 'zh-cn'])
	// The factory replays the seeded content without rewriting userDataDir.
	assert.equal(third.writeFile(), readFileSync(join(userDataDir, 'languagepacks.json'), 'utf8'))
	console.log('OK locale mirror: 8 mappings + OS detection + version/compat seeding + no-rewrite')
} finally {
	rmSync(root, { recursive: true, force: true })
}
