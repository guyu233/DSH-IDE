#!/usr/bin/env node
/**
 * Stage a gulp-packaged IDE tree into dsh-ide-plugin/app for Door production.
 *
 * Typical flow (Win x64):
 *   pnpm run gulp vscode-win32-x64-min
 *   node scripts/dsh-stage-slim-app.mjs
 *
 * Source defaults to ../VSCode-win32-x64/resources/app (gulp packageTask output).
 * Override with DSH_IDE_PACKAGE_APP or --from <path>.
 */
import {
	cpSync,
	existsSync,
	mkdirSync,
	readdirSync,
	rmSync,
	writeFileSync,
} from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { PRUNE_AFTER_BORROW } from '../dsh-ide-plugin/launch/borrow/catalog.mjs'

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..')
const pluginApp = join(repoRoot, 'dsh-ide-plugin', 'app')

const args = process.argv.slice(2)
let fromArg = null
for (let i = 0; i < args.length; i++) {
	if (args[i] === '--from' && args[i + 1]) {
		fromArg = args[++i]
	}
}

const defaultGulpApp = join(dirname(repoRoot), 'VSCode-win32-x64', 'resources', 'app')
const source = resolve(
	fromArg
	|| process.env.DSH_IDE_PACKAGE_APP
	|| defaultGulpApp,
)

if (!existsSync(join(source, 'package.json')) || !existsSync(join(source, 'out', 'main.js'))) {
	console.error(`slim source is not an IDE appDir: ${source}`)
	console.error('Build first: pnpm run gulp vscode-win32-x64-min')
	process.exit(1)
}

console.log(`staging ${source} â†?${pluginApp}`)
if (existsSync(pluginApp)) {
	rmSync(pluginApp, { recursive: true, force: true })
}
mkdirSync(dirname(pluginApp), { recursive: true })
cpSync(source, pluginApp, { recursive: true })

// Align with borrow prune: drop foreign native trees from the staged app.
for (const row of PRUNE_AFTER_BORROW) {
	const target = join(pluginApp, ...row.path)
	if (!existsSync(target)) {
		continue
	}
	if (row.deleteNamed) {
		pruneNamed(target, row.deleteNamed)
	} else {
		rmSync(target, { recursive: true, force: true })
		console.log(`pruned ${row.id}`)
	}
}

// Drop test-only builtin extensions if gulp left any under extensions/.
const extRoot = join(pluginApp, 'extensions')
if (existsSync(extRoot)) {
	for (const name of [
		'vscode-api-tests',
		'vscode-colorize-tests',
		'vscode-colorize-perf-tests',
		'vscode-test-resolver',
		'mermaid-markdown-features',
	]) {
		const p = join(extRoot, name)
		if (existsSync(p)) {
			rmSync(p, { recursive: true, force: true })
			console.log(`removed extension ${name}`)
		}
	}
}

writeFileSync(join(pluginApp, 'dsh-ide.packaged.json'), `${JSON.stringify({
	generatedAt: new Date().toISOString(),
	source,
	method: 'scripts/dsh-stage-slim-app.mjs',
}, null, '\t')}\n`)

console.log('staged slim app with dsh-ide.packaged.json')

function pruneNamed(root, named) {
	const stack = [root]
	while (stack.length) {
		const cur = stack.pop()
		let entries
		try {
			entries = readdirSync(cur, { withFileTypes: true })
		} catch {
			continue
		}
		for (const ent of entries) {
			const p = join(cur, ent.name)
			if (!ent.isDirectory()) {
				continue
			}
			if (ent.name === named) {
				rmSync(p, { recursive: true, force: true })
				console.log(`pruned ${relativeSafe(p)}`)
			} else {
				stack.push(p)
			}
		}
	}
}

function relativeSafe(abs) {
	return abs.slice(pluginApp.length + 1)
}
