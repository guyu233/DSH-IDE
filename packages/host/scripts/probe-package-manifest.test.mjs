#!/usr/bin/env node
/**
 * DSH bundle manifest gate: exported resources, publish coverage, locale meta,
 * detail document, icon size, and patch row identity.
 */
import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))

assert.equal(pkg.name, 'dsh-ide')
assert.equal(pkg.type, 'module')
assert.equal(pkg.private, true)
assert.equal(pkg.dsh?.bundle?.patch, './cordis.patch.yml')
assert.equal(pkg.dsh?.client?.platform, 'web')
assert.equal(pkg.dsh?.client?.immediately, true, 'client half must load at boot to register menus')
	assert.match(pkg.engines?.dsh ?? '', /^\^0\.3\.0-alpha\.1$/)

	// Peer ranges must accept the versions the live Desktop actually ships.
	// `>=3.19.0 <4` silently excluded the prerelease `3.20.0-alpha.3`, making
	// `npm ls` fail with ELSPROBLEMS even though the module resolves.
	const semver = JSON.parse(readFileSync(join(root, 'node_modules/@deepseek-ai/schemastery/package.json'), 'utf8'))
	assert.equal(semver.name, '@deepseek-ai/schemastery')
	assert.match(
		pkg.peerDependencies?.['@deepseek-ai/schemastery'] ?? '',
		/>=\s*3\.20\.0-0/,
		'schemastery peer range must admit the Desktop prerelease line',
	)

for (const key of ['.', './client', './cordis.patch.yml', './locale/*.json', './icon', './package.json']) {
	assert.ok(pkg.exports?.[key], `exports["${key}"] is required`)
}
for (const key of ['.', './client', './cordis.patch.yml', './icon', './package.json']) {
	const target = pkg.exports[key]
	assert.ok(target && existsSync(join(root, target)), `exports["${key}"] target must exist: ${target}`)
}

const patch = readFileSync(join(root, 'cordis.patch.yml'), 'utf8')
assert.match(patch, /insert:\s*\n\s*-\s*id:\s*dsh-ide/)
assert.match(patch, /name:\s*['"]?dsh-ide['"]?/)

const files = pkg.files ?? []
assert.ok(files.includes('config.mjs'), 'config.mjs must ship')
assert.ok(files.includes('docs/**'))
assert.ok(files.includes('catalog/**'))
assert.ok(files.includes('launch/**'))
assert.ok(files.includes('peer/**'))
assert.ok(files.includes('agent/**'))
assert.ok(files.includes('shared/**'))
assert.ok(files.includes('icon.svg'))
assert.ok(!files.some((entry) => entry === 'logo.svg' || entry === 'logo.png' || entry === 'icon.png'), 'duplicate artwork must not ship')

const configSource = readFileSync(join(root, 'config.mjs'), 'utf8')
assert.match(configSource, /export const Config = z\.object\(/)
assert.match(readFileSync(join(root, 'index.js'), 'utf8'), /export \{ Config \} from '\.\/config\.mjs'/)

for (const language of ['en', 'zh']) {
	const locale = JSON.parse(readFileSync(join(root, 'catalog', 'locale', `${language}.json`), 'utf8'))
	assert.ok(locale.meta?.title?.trim(), `${language} meta.title`)
	assert.ok(locale.meta?.description?.trim(), `${language} meta.description`)
	assert.match(locale.meta.description.trim(), /[.。]$/, `${language} meta.description punctuation`)
	assert.equal(locale.meta.detail, language === 'zh' ? 'docs/DETAIL.zh.md' : 'docs/DETAIL.md')
	const detailPath = join(root, locale.meta.detail)
	assert.ok(existsSync(detailPath), `${locale.meta.detail} exists`)
	const lines = readFileSync(detailPath, 'utf8').split(/\r?\n/).map((line) => line.trim()).filter(Boolean)
	assert.equal(lines.length, 1, `${locale.meta.detail} has exactly one image line`)
	const match = lines[0].match(/^!\[([^\]]+)\]\(([^)]+)\)$/)
	assert.ok(match, `${locale.meta.detail} image syntax`)
	assert.ok(existsSync(join(dirname(detailPath), match[2])), `${locale.meta.detail} image exists`)
}

const iconPath = join(root, pkg.icon ?? pkg.exports['./icon'])
assert.ok(existsSync(iconPath), 'icon exists')
assert.ok(statSync(iconPath).size <= 256 * 1024, 'icon <= 256 KiB')
assert.match(iconPath, /\.(svg|png|jpe?g|webp)$/i)

const allFiles = []
const walk = (dir) => {
	for (const entry of readdirSync(dir, { withFileTypes: true })) {
		if (entry.name === 'node_modules' || entry.name === 'dist' || entry.name === '.git') continue
		const abs = join(dir, entry.name)
		if (entry.isDirectory()) walk(abs)
		else allFiles.push(relative(root, abs).split('\\').join('/'))
	}
}
walk(root)
assert.ok(allFiles.includes('docs/preview.svg'), 'detail image ships beside the document')
assert.ok(!files.some((entry) => entry.startsWith('scripts/probe-')), 'probe scripts are development-only')

console.log('OK bundle manifest (exports, files, locale, detail, icon, patch)')
