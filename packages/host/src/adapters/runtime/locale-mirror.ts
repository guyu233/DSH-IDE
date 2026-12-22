/**
 * AO-16 — DSH locale preference ↔ VS Code language pack mirror.
 *
 * Pure resolution + filesystem seeding (no third-party deps). DSH owns the
 * single language source (locale.preference); VS Code resolves NLS through
 * --locale=<id> and <userDataDir>/languagepacks.json.
 *
 * Version policy (fail-closed default + explicit compat declaration):
 * a language pack whose manifest.version major.minor differs from
 * <appDir>/product.json version major.minor is rejected unless
 * <packDir>/langpack-compat.json declares a targetProductVersion exactly
 * equal to that product version (stage-generated compatibility attestation).
 */
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

/** DSH locale id → VS Code language pack / --locale id. */
export const DSH_TO_VSCODE_LOCALE: Readonly<Record<string, string>> = {
	zh: 'zh-cn',
	en: 'en',
	ja: 'ja',
	es: 'es',
	fr: 'fr',
	de: 'de',
	ru: 'ru',
	pt: 'pt-br',
}

export const FALLBACK_IDE_LOCALE = 'en'

/** Normalize a BCP 47 tag the same way as DSH detectBrowserLocale (localeKey). */
function localeKey(value: string): string {
	return value.toLowerCase()
}

/**
 * Resolve the IDE locale from an explicit DSH preference, falling back to OS
 * language detection in the exact order of DSH detectBrowserLocale:
 * exact locale-id match (lowercase), then primary subtag match.
 * Unknown preference or no OS match returns en.
 *
 * @param preference Explicit DSH locale.preference (undefined = not set).
 * @param osLanguages Ordered OS language tags (e.g. ['zh-CN', 'en-US']).
 */
export function resolveIdeLocale(preference: unknown, osLanguages: readonly string[] = []): string {
	if (typeof preference === 'string') {
		const known = DSH_TO_VSCODE_LOCALE[localeKey(preference.trim())]
		if (known !== undefined) return known
	}
	const knownIds = Object.keys(DSH_TO_VSCODE_LOCALE)
	for (const tag of osLanguages) {
		if (typeof tag !== 'string') continue
		const requested = localeKey(tag.trim())
		if (!requested) continue
		const exact = knownIds.find((id) => localeKey(id) === requested)
		if (exact !== undefined) return DSH_TO_VSCODE_LOCALE[exact]
		const primary = requested.split('-')[0]
		const match = knownIds.find((id) => localeKey(id).split('-')[0] === primary)
		if (match !== undefined) return DSH_TO_VSCODE_LOCALE[match]
	}
	return FALLBACK_IDE_LOCALE
}

export interface LanguagePackRejection {
	dir: string
	version: string
	/** VS Code workbench baseline the pack was compared against. */
	vsCodeVersion: string
	reason: string
}

export interface LanguagePackSeedResult {
	ok: boolean
	seeded: string[]
	rejected: LanguagePackRejection[]
	/** Acceptances granted by a matching langpack-compat.json declaration. */
	compat: string[]
	error?: string
	/** Serialize the current languagepacks.json content (for staged app write-back). */
	writeFile?: () => string
}

interface LocalizationTranslation {
	id?: unknown
	path?: unknown
}

interface LocalizationContribution {
	languageId?: unknown
	languageName?: unknown
	localizedLanguageName?: unknown
	translations?: unknown
}

interface LanguagePackManifest {
	version?: unknown
	publisher?: unknown
	name?: unknown
	contributes?: { localizations?: unknown }
}

interface CompatDeclaration {
	/** VS Code workbench baseline the pack was trimmed for (authoritative). */
	targetVsCodeVersion?: unknown
	targetProductVersion?: unknown
	sourceVersion?: unknown
	coverage?: unknown
	missingKeys?: unknown
}

interface LanguagePackEntry {
	hash: string
	extensions: Array<{ extensionIdentifier: { id: string }, version: string }>
	translations: Record<string, string>
	label: string
}

function asObject(value: unknown): Record<string, unknown> | null {
	return value !== null && typeof value === 'object' && !Array.isArray(value)
		? value as Record<string, unknown>
		: null
}

function parseJsonFile(path: string): unknown | null {
	try {
		return JSON.parse(readFileSync(path, 'utf8'))
	} catch {
		return null
	}
}

function majorMinor(version: string): string {
	return version.split('-')[0].split('+')[0].split('.').slice(0, 2).join('.')
}

function compatAccepts(packDir: string, vsCodeVersion: string, packVersion: string): boolean {
	const declaration = asObject(parseJsonFile(join(packDir, 'langpack-compat.json'))) as CompatDeclaration | null
	if (!declaration) return false
	// The VS Code workbench baseline (dsh-ide.packaged.json vsCodeVersion) is the
	// version language packs follow; staged product.json.version is the DSH
	// product version and never decides pack compatibility.
	if (declaration.targetVsCodeVersion !== vsCodeVersion) return false
	if (declaration.sourceVersion !== undefined && declaration.sourceVersion !== packVersion) return false
	return true
}

/**
 * Scan <appDir>/extensions/vscode-language-pack-* and seed
 * <userDataDir>/languagepacks.json. Writes only when the serialized content
 * changes (temp file + rename). ok reports scan/write health, not acceptance.
 */
export function seedLanguagePacks(options: { appDir: string, userDataDir: string }): LanguagePackSeedResult {
	const appDir = resolve(options.appDir)
	const userDataDir = resolve(options.userDataDir)
	const result: LanguagePackSeedResult = { ok: true, seeded: [], rejected: [], compat: [] }
	const product = asObject(parseJsonFile(join(appDir, 'product.json')))
	const productVersion = typeof product?.version === 'string' ? product.version : ''
	// VS Code baseline (written by the stage script). Older staged apps without
	// the marker fall back to product.json version.
	const packaged = asObject(parseJsonFile(join(appDir, 'dsh-ide.packaged.json')))
	const vsCodeVersion = typeof packaged?.vsCodeVersion === 'string' && packaged.vsCodeVersion ? packaged.vsCodeVersion : productVersion
	const extensionsDir = join(appDir, 'extensions')
	const languagePacks: Record<string, LanguagePackEntry> = {}
	const writeFile = () => JSON.stringify(languagePacks, null, 2) + '\n'

	if (!productVersion) {
		return { ...result, ok: false, error: 'product.json version missing at ' + join(appDir, 'product.json'), writeFile }
	}
	let entries: Array<{ name: string, isDirectory(): boolean }>
	try {
		entries = readdirSync(extensionsDir, { withFileTypes: true })
	} catch (error) {
		return { ...result, ok: false, error: 'cannot read extensions dir ' + extensionsDir + ': ' + String(error), writeFile }
	}

	const packDirs = entries
		.filter((entry) => entry.isDirectory() && entry.name.startsWith('vscode-language-pack-'))
		.map((entry) => entry.name)
		.sort()

	for (const dirName of packDirs) {
		const packDir = join(extensionsDir, dirName)
		const manifest = asObject(parseJsonFile(join(packDir, 'package.json'))) as LanguagePackManifest | null
		const version = typeof manifest?.version === 'string' ? manifest.version : ''
		const reject = (reason: string) => {
			result.rejected.push({ dir: packDir, version, vsCodeVersion, reason })
		}
		if (!manifest || !version) {
			reject('missing or invalid package.json version')
			continue
		}
		const versionMatches = majorMinor(version) === majorMinor(vsCodeVersion)
		const compat = !versionMatches && compatAccepts(packDir, vsCodeVersion, version)
		if (!versionMatches && !compat) {
			reject('version ' + version + ' does not match VS Code baseline ' + vsCodeVersion + '; no matching langpack-compat.json')
			continue
		}

		const publisher = typeof manifest.publisher === 'string' ? manifest.publisher : ''
		const name = typeof manifest.name === 'string' ? manifest.name : dirName
		const extensionId = (publisher + '.' + name).toLowerCase()
		const localizations = manifest.contributes?.localizations
		if (!Array.isArray(localizations) || localizations.length === 0) {
			reject('no contributes.localizations')
			continue
		}
		for (const item of localizations) {
			const localization = asObject(item) as LocalizationContribution | null
			if (!localization || typeof localization.languageId !== 'string' || !localization.languageId) {
				reject('missing localization.languageId')
				continue
			}
			const translations: Record<string, string> = {}
			for (const entry of Array.isArray(localization.translations) ? localization.translations : []) {
				const translation = asObject(entry) as LocalizationTranslation | null
				if (!translation || typeof translation.id !== 'string' || typeof translation.path !== 'string') continue
				const abs = resolve(packDir, translation.path)
				if (existsSync(abs)) translations[translation.id] = abs
			}
			if (Object.keys(translations).length === 0) {
				reject('no existing translation files')
				continue
			}
			const label = typeof localization.localizedLanguageName === 'string'
				? localization.localizedLanguageName
				: typeof localization.languageName === 'string'
					? localization.languageName
					: localization.languageId
			const md5 = createHash('md5')
			md5.update(extensionId).update(version)
			languagePacks[localization.languageId] = {
				hash: md5.digest('hex'),
				extensions: [{ extensionIdentifier: { id: extensionId }, version }],
				translations,
				label,
			}
			result.seeded.push(localization.languageId)
			if (compat) result.compat.push(localization.languageId)
		}
	}

	const file = join(userDataDir, 'languagepacks.json')
	const next = writeFile()
	let previous = ''
	try {
		previous = readFileSync(file, 'utf8')
	} catch {
		previous = ''
	}
	if (previous !== next) {
		try {
			mkdirSync(userDataDir, { recursive: true })
			const tmp = join(userDataDir, '.languagepacks.json.' + process.pid + '.' + Date.now() + '.tmp')
			writeFileSync(tmp, next, 'utf8')
			renameSync(tmp, file)
		} catch (error) {
			return { ...result, ok: false, error: 'cannot write ' + file + ': ' + String(error), writeFile }
		}
	}
	return { ...result, writeFile }
}
