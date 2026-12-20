#!/usr/bin/env node
/**
 * Fail-closed scan for dev-only DSH client artifacts inside a staged app.
 *
 * Checks the staged runtime manifest, the disk tree (including .asar.unpacked)
 * and every `*.asar` archive. The scanned tree is diagnostic material only:
 * nothing here modifies the app.
 *
 * Usage:
 *   node scripts/dsh-scan-packaged-artifacts.mjs [--app <dir>]
 */
import { createRequire } from 'node:module'
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { validateStagedManifest } from './dsh-staged-manifest.mjs'

const require = createRequire(import.meta.url)
const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const DEFAULT_APP_DIR = join(repoRoot, 'packages', 'host', 'app')

const FORBIDDEN_BASENAMES = new Set([
	'client-baseline.json',
	'client-overlays.json',
	'dsh-client-change-report.json',
	'dsh-client-changes.json',
	'lib-stamp.json',
])

function posixPath(value) {
	return value.split(sep).join('/')
}

function forbiddenProblem(label, relPath) {
	const parts = posixPath(relPath).split('/')
	const basename = parts.at(-1)
	if (FORBIDDEN_BASENAMES.has(basename)) return `${label} contains forbidden dev artifact: ${posixPath(relPath)}`
	if (/^dsh-client-change-report(?:\..*)?$/.test(basename)) return `${label} contains forbidden dev artifact: ${posixPath(relPath)}`
	if (/^dsh-client-changes(?:\..*)?$/.test(basename)) return `${label} contains forbidden dev artifact: ${posixPath(relPath)}`
	if (basename === 'SOURCE.md' && parts.some((part, index) => part === 'dsh' && parts[index + 1] === 'client')) {
		return `${label} contains forbidden dev artifact: ${posixPath(relPath)}`
	}
	return null
}

function normalizeAsarEntry(entry) {
	let path = String(entry)
	// asar.listPackage(isPack:true) yields "pack   : \\a\\b" / "unpack : \\a\\b".
	const marker = path.indexOf(':')
	if (marker > 0 && /^(pack|unpack)\s*$/.test(path.slice(0, marker).trim())) {
		path = path.slice(marker + 1).trim()
	}
	return path.replace(/\\/g, '/').replace(/^\/+/, '')
}

function walkDisk(dir, appDir, problems, scannedAsar) {
	if (!existsSync(dir)) return 0
	let count = 0
	for (const entry of readdirSync(dir, { withFileTypes: true })) {
		const abs = join(dir, entry.name)
		const rel = posixPath(relative(appDir, abs))
		if (entry.isDirectory()) {
			if (entry.name === '.build' && rel === '.build') {
				problems.push('app/.build directory must not be packaged')
			}
			count += walkDisk(abs, appDir, problems, scannedAsar)
		} else if (entry.isFile()) {
			count += 1
			const problem = forbiddenProblem('app', rel)
			if (problem) problems.push(problem)
			if (entry.name.endsWith('.asar')) {
				scannedAsar.push(rel)
				scanAsar(abs, rel, problems)
			}
		}
	}
	return count
}

function scanAsar(asarPath, relAsar, problems) {
	let asar
	try {
		asar = require('asar')
	} catch (error) {
		problems.push(`cannot load asar package for ${relAsar}: ${error instanceof Error ? error.message : String(error)}`)
		return
	}
	let entries
	try {
		entries = asar.listPackage(asarPath, { isPack: true })
	} catch (error) {
		problems.push(`cannot read asar ${relAsar}: ${error instanceof Error ? error.message : String(error)}`)
		return
	}
	for (const raw of entries) {
		const entry = normalizeAsarEntry(raw)
		const problem = forbiddenProblem(`asar ${relAsar}`, entry)
		if (problem) problems.push(problem)
	}
}

/** Scan a staged app for forbidden dev artifacts and manifest violations. */
export function scanPackagedApp(appDir) {
	const root = resolve(appDir)
	const problems = []
	const scannedAsar = []
	let scannedFiles = 0

	if (!existsSync(root) || !statSync(root).isDirectory()) {
		return { problems: [`app directory does not exist: ${root}`], scannedAsar, scannedFiles }
	}

	const manifestPath = join(root, 'dsh', 'client', 'lib-manifest.json')
	if (!existsSync(manifestPath)) {
		problems.push('app/dsh/client/lib-manifest.json is missing')
	} else {
		let manifest
		try {
			manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
		} catch (error) {
			problems.push(`app/dsh/client/lib-manifest.json is not valid JSON: ${error instanceof Error ? error.message : String(error)}`)
		}
		if (manifest !== undefined) {
			for (const problem of validateStagedManifest(manifest)) {
				problems.push(`app/dsh/client/lib-manifest.json: ${problem}`)
			}
		}
	}

	scannedFiles = walkDisk(root, root, problems, scannedAsar)
	return { problems, scannedAsar, scannedFiles }
}

function main() {
	const args = process.argv.slice(2)
	let appDir = DEFAULT_APP_DIR
	for (let index = 0; index < args.length; index += 1) {
		if (args[index] === '--app' && args[index + 1]) {
			appDir = args[++index]
		} else if (args[index] === '--help' || args[index] === '-h') {
			console.log('usage: node scripts/dsh-scan-packaged-artifacts.mjs [--app <dir>]')
			return
		} else {
			console.error(`unknown argument: ${args[index]}`)
			process.exitCode = 1
			return
		}
	}

	const result = scanPackagedApp(appDir)
	console.log(`scanned ${result.scannedFiles} file(s), ${result.scannedAsar.length} asar(s): ${result.scannedAsar.join(', ') || '(none)'}`)
	if (result.problems.length > 0) {
		console.error(`packaged artifact scan failed (${result.problems.length} problem(s)):`)
		for (const problem of result.problems) console.error(`  ${problem}`)
		process.exitCode = 1
		return
	}
	console.log('packaged artifact scan OK')
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
	main()
}
