#!/usr/bin/env node
/**
 * Host plugin build — TypeScript sources to ESM artifacts (W1, Q7/Q14).
 *
 * Single esbuild chain (esbuild 0.27.2, same toolchain as packages/workbench/build/next):
 * every TypeScript source under packages/host/src is transpiled to a mirrored path under
 * packages/host/dist. No bundling: the plugin's module boundary stays one file
 * per module (dynamic imports and layer isolation must stay intact).
 *
 * The emitted import specifiers are rewritten from '.ts' to '.js' because the
 * source graph uses explicit .ts specifiers (Node 24 type-stripping style).
 *
 * dist/ is a build artifact: it is gitignored and excluded from the source tree.
 * Run from anywhere: node packages/host/scripts/build-host.mjs [--check]
 *
 * --check: exit 1 when dist is missing or does not match a fresh build (no writes).
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync, statSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const pluginRoot = join(here, '..')
const repoRoot = join(pluginRoot, '..', '..')
const srcDir = join(pluginRoot, 'src')
const distDir = join(pluginRoot, 'dist')
const checkOnly = process.argv.includes('--check')

function walk(dir, base = dir, out = []) {
	for (const entry of readdirSync(dir, { withFileTypes: true })) {
		const abs = join(dir, entry.name)
		if (entry.isDirectory()) walk(abs, base, out)
		else if (entry.name.endsWith('.ts') && !entry.name.endsWith('.d.ts')) {
			out.push(relative(base, abs).split(sep).join('/'))
		}
	}
	return out
}

const entries = walk(srcDir).sort()
if (entries.length === 0) {
	console.error('build-host: no src/**/*.ts files found')
	process.exit(1)
}

const require = createRequire(join(repoRoot, 'package.json'))
const esbuild = require('esbuild')

function rewriteSpecifiers(code) {
	// esbuild's transpile-only mode keeps import specifiers verbatim. The src
	// graph uses explicit .ts specifiers; emit .js so the dist graph is real ESM.
	return code.replace(/(['"])(\.{1,2}\/[^'"\n]+?)\.ts\1/g, '$1$2.js$1')
}

async function buildTexts() {
	const result = await esbuild.build({
		entryPoints: entries.map((entry) => join(srcDir, entry)),
		outbase: srcDir,
		outdir: distDir,
		format: 'esm',
		platform: 'node',
		target: 'node24',
		bundle: false,
		sourcemap: false,
		logLevel: 'silent',
		write: false,
	})
	const out = new Map()
	for (const file of result.outputFiles) {
		const rel = relative(distDir, file.path).split(sep).join('/')
		if (!rel.endsWith('.js')) continue
		out.set(rel, rewriteSpecifiers(file.text))
	}
	return out
}

if (checkOnly) {
	if (!existsSync(distDir)) {
		console.error('build-host: dist/ missing — run node packages/host/scripts/build-host.mjs')
		process.exit(1)
	}
	const texts = await buildTexts()
	for (const [rel, text] of texts) {
		const target = join(distDir, rel)
		if (!existsSync(target) || readFileSync(target, 'utf8') !== text) {
			console.error('build-host: dist is stale at ' + rel + ' — rerun the build')
			process.exit(1)
		}
	}
	console.log('build-host: dist up to date (' + texts.size + ' files)')
	process.exit(0)
}

rmSync(distDir, { recursive: true, force: true })
mkdirSync(distDir, { recursive: true })
const texts = await buildTexts()
for (const [rel, text] of texts) {
	const target = join(distDir, rel)
	mkdirSync(dirname(target), { recursive: true })
	writeFileSync(target, text, 'utf8')
}
console.log('build-host: wrote ' + texts.size + ' ESM files to packages/host/dist')
