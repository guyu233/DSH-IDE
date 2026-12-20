#!/usr/bin/env node
/**
 * Offline size audit: Host plugin pack + optional appDir top-N.
 *
 * Usage: node scripts/dsh-size-audit.mjs
 *        pnpm run dsh:size
 */
// PowerShell wraps npm stderr as NativeCommandError; only exit code + packed line are authoritative.
import { spawnSync } from 'node:child_process'
import {
	existsSync,
	readdirSync,
	statSync,
	writeFileSync,
} from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..')
const pluginRoot = join(repoRoot, 'packages/host')
const reportPath = join(repoRoot, 'scripts', 'dsh-size-report.json')

// Never let an inventory walk descend into dependency caches. These are checkout
// environment (node_modules), local build cache (.build) or VCS metadata (.git),
// not deliverable bytes, and node_modules alone is hundreds of thousands of files.
const EXCLUDE_DIRS = new Set(['node_modules', '.build', '.git'])
// Cache-only exclusion for a PACKAGED app: its node_modules (or asar/.unpacked) are
// shipped dependency assets, so keep them; only local build cache and VCS metadata
// stay excluded. isPackagedAppDir() from packages/host/src/adapters/runtime/app-dir.ts decides which applies.
const EXCLUDE_CACHE_ONLY = new Set(['.build', '.git'])

function dirSize(abs, { maxDepth = 2, depth = 0, exclude = EXCLUDE_DIRS } = {}) {
	let total = 0
	const children = []
	if (!existsSync(abs)) {
		return { total, children }
	}
	const st = statSync(abs)
	if (!st.isDirectory()) {
		return { total: st.size, children }
	}
	for (const name of readdirSync(abs)) {
		if (exclude.has(name)) {
			continue
		}
		const child = join(abs, name)
		let size = 0
		try {
			const cst = statSync(child)
			if (cst.isDirectory()) {
				if (depth < maxDepth) {
					const nested = dirSize(child, { maxDepth, depth: depth + 1, exclude })
					size = nested.total
					if (depth === 0) {
						children.push({ name, bytes: size, top: nested.children.slice(0, 8) })
					}
				} else {
					size = walkBytes(child, exclude)
					if (depth === 0) {
						children.push({ name, bytes: size })
					}
				}
			} else {
				size = cst.size
				if (depth === 0) {
					children.push({ name, bytes: size })
				}
			}
		} catch {
			continue
		}
		total += size
	}
	children.sort((a, b) => b.bytes - a.bytes)
	return { total, children }
}

function walkBytes(abs, exclude = EXCLUDE_DIRS) {
	let total = 0
	const stack = [abs]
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
			if (ent.isDirectory()) {
				if (exclude.has(ent.name)) {
					continue
				}
				stack.push(p)
			} else if (ent.isFile()) {
				try {
					total += statSync(p).size
				} catch {
					// ignore
				}
			}
		}
	}
	return total
}

function mb(n) {
	return `${(n / (1024 * 1024)).toFixed(1)} MB`
}

console.log('══ Host plugin npm pack --dry-run ══')
const pack = spawnSync('npm', ['pack', '--dry-run', '--json'], {
	cwd: pluginRoot,
	encoding: 'utf8',
	shell: process.platform === 'win32',
})
let packSummary = null
if (pack.status === 0 && pack.stdout) {
	try {
		const start = pack.stdout.indexOf('{') >= 0 && (pack.stdout.indexOf('[') < 0 || pack.stdout.indexOf('{') < pack.stdout.indexOf('['))
			? pack.stdout.indexOf('{')
			: pack.stdout.indexOf('[')
		const raw = JSON.parse(start >= 0 ? pack.stdout.slice(start) : pack.stdout)
		const parsed = Array.isArray(raw) ? raw[0] : raw
		packSummary = {
			filename: parsed.filename,
			packedSize: parsed.size,
			unpackedSize: parsed.unpackedSize,
			entryCount: parsed.entryCount,
		}
		console.log(`packed ${mb(parsed.size)} (${parsed.size} B) / unpacked ${mb(parsed.unpackedSize)} (${parsed.unpackedSize} B) / ${parsed.entryCount} files`)
	} catch (error) {
		console.error(`pack parse failed: ${error?.message ?? error}`)
	}
} else {
	console.error(pack.stderr || pack.stdout || 'npm pack failed')
}

// Host rewrite moved app-dir from launch/ to src/adapters/runtime/app-dir.ts (Node 24 imports .ts directly).
const { resolveAppDir, isPackagedAppDir } = await import(pathToFileURL(join(pluginRoot, 'src', 'adapters', 'runtime', 'app-dir.ts')).href)
const resolvedAppDir = resolveAppDir({ pluginRoot })

// Caliber: an explicit/independent app dir (DSH_IDE_APP_DIR) is measured as a tree.
// The dev checkout resolves to repoRoot (package.json + out/main.js at the root);
// that is the *workspace*, not a deliverable, so measure only its generated build
// output (out/) instead of walking the checkout, and never fall back to cached stats.
let appTarget = resolvedAppDir
let appMode = 'external-app'
if (resolvedAppDir === null) {
	appMode = 'artifact unavailable'
	appTarget = null
} else if (resolve(resolvedAppDir) === resolve(repoRoot)) {
	appTarget = join(repoRoot, 'out')
	appMode = existsSync(appTarget) ? 'generated-output(out)' : 'artifact unavailable'
	if (!existsSync(appTarget)) {
		appTarget = null
	}
}

console.log(`\n══ appDir inventory (${appMode}${appTarget ? ': ' + (relative(repoRoot, appTarget) || '.') : ''}) ══`)
// A packaged app ships its dependencies (node_modules / asar / unpacked) as delivery
// assets: keep node_modules for it. A checkout / non-packaged target keeps excluding
// the install cache. .build and .git are always excluded.
const appExclude = appTarget && isPackagedAppDir(appTarget) ? EXCLUDE_CACHE_ONLY : EXCLUDE_DIRS
const inventory = appTarget ? dirSize(appTarget, { maxDepth: 1, exclude: appExclude }) : { total: 0, children: [] }
if (appTarget) {
	for (const row of inventory.children.slice(0, 15)) {
		console.log(`  ${mb(row.bytes).padStart(10)}  ${row.name}`)
	}
	console.log(`  ${mb(inventory.total).padStart(10)}  TOTAL`)
} else {
	console.log('  artifact unavailable')
}

const report = {
	generatedAt: new Date().toISOString(),
	pluginPack: packSummary,
	appDir: {
		path: appTarget,
		bytes: inventory.total,
		top: inventory.children.slice(0, 20),
	},
}
writeFileSync(reportPath, `${JSON.stringify(report, null, '\t')}\n`)
console.log(`\nwrote ${relative(repoRoot, reportPath)}`)
