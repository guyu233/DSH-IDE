#!/usr/bin/env node
/**
 * Stage trimmed VS Code language packs into the packaged IDE appDir.
 *
 * Upstream vscode-loc publishes language packs for an older VS Code version
 * than the staged workbench (1.148.0 packs for a 1.151.1 app). Keep the
 * original package version intact — never spoof it — declare compatibility in
 * langpack-compat.json against the VS Code workbench baseline (dsh/upstream.lock.json
 * workbench.tag; staged product.json version is the DSH product version, not VS Code),
 * and intersect translations with the workbench nls.keys.json so obsolete keys are dropped
 * and untranslated keys fall back to English.
 *
 * 1.151.1 renamed the vs/platform/agentHost/* NLS modules to
 * vs/platform/chatContracts/* (same suffix). When a target chatContracts
 * module is absent from a 1.148.0 pack, alias the matching agentHost module
 * so those strings survive the upstream rename.
 *
 * Only node:fs / node:path / node:url; no other source files are copied.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..')
/** Configurable alias: 1.151.1 renamed vs/platform/agentHost/* → vs/platform/chatContracts/*. */
export const AGENTHOST_TO_CHATCONTRACTS_ALIAS = true
const CHAT_CONTRACTS_PREFIX = 'vs/platform/chatContracts/'
const AGENT_HOST_PREFIX = 'vs/platform/agentHost/'

/** Preferred deterministic order; any other vscode-language-pack-* dir follows. */
const PACK_DIR_ORDER = [
	'vscode-language-pack-zh-hans',
	'vscode-language-pack-ja',
	'vscode-language-pack-es',
	'vscode-language-pack-fr',
	'vscode-language-pack-de',
	'vscode-language-pack-ru',
	'vscode-language-pack-pt-BR',
]
const MAIN_TRANSLATION_REL = join('translations', 'main.i18n.json')

/** Read nls.keys.json ([[moduleId, [key, ...]], ...]) into a module → Set(keys) map. */
function readNlsKeys(nlsKeysPath) {
	if (!existsSync(nlsKeysPath)) {
		throw new Error(`dsh-langpack-stage: missing nls.keys.json at ${nlsKeysPath} (build the gulp min app first)`)
	}
	let parsed
	try {
		parsed = JSON.parse(readFileSync(nlsKeysPath, 'utf8'))
	} catch (error) {
		throw new Error(`dsh-langpack-stage: cannot parse nls.keys.json at ${nlsKeysPath}: ${error?.message ?? error}`)
	}
	if (!Array.isArray(parsed)) {
		throw new Error(`dsh-langpack-stage: invalid nls.keys.json at ${nlsKeysPath} (expected an array of [moduleId, keys])`)
	}
	const keysByModule = new Map()
	let totalKeys = 0
	for (const row of parsed) {
		if (!Array.isArray(row) || typeof row[0] !== 'string' || !Array.isArray(row[1])) {
			throw new Error(`dsh-langpack-stage: invalid nls.keys.json entry in ${nlsKeysPath}`)
		}
		const existing = keysByModule.get(row[0]) ?? new Set()
		for (const key of row[1]) {
			if (typeof key === 'string') existing.add(key)
		}
		keysByModule.set(row[0], existing)
	}
	for (const keys of keysByModule.values()) totalKeys += keys.size
	if (keysByModule.size === 0 || totalKeys === 0) {
		throw new Error(`dsh-langpack-stage: nls.keys.json has no keys: ${nlsKeysPath}`)
	}
	return { keysByModule, totalKeys }
}

export async function stageLanguagePacks({
	appDir,
	sourceDir = '.build/vscode-loc/i18n',
	nlsKeysPath = join(repoRoot, 'out-vscode-min', 'nls.keys.json'),
	productVersion,
	vsCodeVersion,
	agentHostToChatContractsAlias = AGENTHOST_TO_CHATCONTRACTS_ALIAS,
} = {}) {
	if (!appDir) {
		throw new Error('dsh-langpack-stage: appDir is required')
	}
	const appRoot = resolve(appDir)
	const productPath = join(appRoot, 'product.json')
	if (productVersion === undefined) {
		if (!existsSync(productPath)) {
			throw new Error(`dsh-langpack-stage: missing ${productPath} (cannot read product version)`)
		}
		try {
			productVersion = JSON.parse(readFileSync(productPath, 'utf8')).version
		} catch (error) {
			throw new Error(`dsh-langpack-stage: cannot read version from ${productPath}: ${error?.message ?? error}`)
		}
	}
	if (typeof productVersion !== 'string' || !productVersion) {
		throw new Error(`dsh-langpack-stage: invalid product version in ${productPath}`)
	}
	if (vsCodeVersion === undefined) {
		const lockPath = join(repoRoot, 'dsh', 'upstream.lock.json')
		try {
			vsCodeVersion = JSON.parse(readFileSync(lockPath, 'utf8'))?.workbench?.tag
		} catch (error) {
			throw new Error(`dsh-langpack-stage: cannot read workbench tag from ${lockPath}: ${error?.message ?? error}`)
		}
	}
	if (typeof vsCodeVersion !== 'string' || !vsCodeVersion) {
		throw new Error('dsh-langpack-stage: VS Code workbench tag (dsh/upstream.lock.json workbench.tag) is required for language pack compatibility')
	}

	const { keysByModule, totalKeys } = readNlsKeys(resolve(nlsKeysPath))
	const srcRoot = resolve(sourceDir)
	if (!existsSync(srcRoot)) {
		throw new Error(`dsh-langpack-stage: missing language-pack sourceDir ${srcRoot}`)
	}
	const packDirs = readdirSync(srcRoot, { withFileTypes: true })
		.filter((ent) => ent.isDirectory() && ent.name.startsWith('vscode-language-pack-'))
		.map((ent) => ent.name)
		.sort((a, b) => {
			const ai = PACK_DIR_ORDER.indexOf(a)
			const bi = PACK_DIR_ORDER.indexOf(b)
			return (ai < 0 ? PACK_DIR_ORDER.length : ai) - (bi < 0 ? PACK_DIR_ORDER.length : bi) || a.localeCompare(b)
		})
	if (packDirs.length === 0) {
		throw new Error(`dsh-langpack-stage: no vscode-language-pack-* directories in ${srcRoot}`)
	}

	const extensionsRoot = join(appRoot, 'extensions')
	const packs = []
	for (const dir of packDirs) {
		const packSrc = join(srcRoot, dir)
		const pkgPath = join(packSrc, 'package.json')
		const mainPath = join(packSrc, MAIN_TRANSLATION_REL)
		if (!existsSync(pkgPath) || !existsSync(mainPath)) {
			throw new Error(`dsh-langpack-stage: incomplete language pack ${dir} (need package.json + ${MAIN_TRANSLATION_REL})`)
		}
		let pkg
		let main
		try {
			pkg = JSON.parse(readFileSync(pkgPath, 'utf8'))
			main = JSON.parse(readFileSync(mainPath, 'utf8'))
		} catch (error) {
			throw new Error(`dsh-langpack-stage: invalid JSON in ${dir}: ${error?.message ?? error}`)
		}
		const localization = pkg?.contributes?.localizations?.[0]
		const languageId = localization?.languageId
		if (typeof languageId !== 'string' || !languageId || !localization.languageName || !localization.localizedLanguageName) {
			throw new Error(`dsh-langpack-stage: ${dir} missing contributes.localizations[0] language metadata`)
		}
		if (typeof pkg.version !== 'string' || !pkg.version) {
			throw new Error(`dsh-langpack-stage: ${dir} missing package version`)
		}
		if (!main?.contents || typeof main.contents !== 'object' || Array.isArray(main.contents)) {
			throw new Error(`dsh-langpack-stage: ${dir} main.i18n.json missing contents object`)
		}
		if (main.version === undefined) {
			throw new Error(`dsh-langpack-stage: ${dir} main.i18n.json missing version`)
		}

		let keptKeys = 0
		let aliasedKeys = 0
		const contents = {}
		for (const [moduleId, allowed] of keysByModule) {
			let sourceModule = Object.prototype.hasOwnProperty.call(main.contents, moduleId)
				? main.contents[moduleId]
				: undefined
			let isAlias = false
			if (sourceModule === undefined && agentHostToChatContractsAlias && moduleId.startsWith(CHAT_CONTRACTS_PREFIX)) {
				const legacyId = AGENT_HOST_PREFIX + moduleId.slice(CHAT_CONTRACTS_PREFIX.length)
				if (Object.prototype.hasOwnProperty.call(main.contents, legacyId)) {
					sourceModule = main.contents[legacyId]
					isAlias = true
				}
			}
			if (!sourceModule || typeof sourceModule !== 'object' || Array.isArray(sourceModule)) continue
			const keptModule = {}
			for (const key of allowed) {
				if (Object.prototype.hasOwnProperty.call(sourceModule, key)) {
					keptModule[key] = sourceModule[key]
					keptKeys++
					if (isAlias) aliasedKeys++
				}
			}
			if (Object.keys(keptModule).length > 0) contents[moduleId] = keptModule
		}

		const slimPkg = {
			name: pkg.name,
			publisher: pkg.publisher,
			version: pkg.version, // upstream 1.148.0 — intentionally NOT rewritten to productVersion
			engines: pkg.engines,
			contributes: {
				localizations: [{
					languageId,
					languageName: localization.languageName,
					localizedLanguageName: localization.localizedLanguageName,
					translations: [{ id: 'vscode', path: './translations/main.i18n.json' }],
				}],
			},
		}
		const slimMain = {
			'': main[''] ?? [],
			version: main.version,
			contents,
		}
		const compat = {
			sourceVersion: pkg.version,
			targetVsCodeVersion: vsCodeVersion,
			targetProductVersion: productVersion,
			coverage: Number((keptKeys / totalKeys).toFixed(4)),
			missingKeys: totalKeys - keptKeys,
			originalKeys: totalKeys,
		}

		const destDir = join(extensionsRoot, dir)
		const destMain = join(destDir, MAIN_TRANSLATION_REL)
		mkdirSync(dirname(destMain), { recursive: true })
		const pkgText = `${JSON.stringify(slimPkg, null, '\t')}\n`
		const mainText = JSON.stringify(slimMain)
		const compatText = `${JSON.stringify(compat, null, '\t')}\n`
		writeFileSync(join(destDir, 'package.json'), pkgText)
		writeFileSync(destMain, mainText)
		writeFileSync(join(destDir, 'langpack-compat.json'), compatText)

		packs.push({
			dir,
			languageId,
			version: pkg.version,
			originalKeys: totalKeys,
			keptKeys,
			aliasedKeys,
			coverage: compat.coverage,
			missingKeys: compat.missingKeys,
			bytes: Buffer.byteLength(pkgText) + Buffer.byteLength(mainText) + Buffer.byteLength(compatText),
		})
	}

	return {
		ok: true,
		productVersion,
		vsCodeVersion,
		packs,
		totalBytes: packs.reduce((sum, pack) => sum + pack.bytes, 0),
	}
}
