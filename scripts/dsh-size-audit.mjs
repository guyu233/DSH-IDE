#!/usr/bin/env node
/**
 * Offline size audit: Host plugin pack + optional appDir top-N.
 *
 * Usage: node scripts/dsh-size-audit.mjs
 *        pnpm run dsh:size
 */
import { spawnSync } from 'node:child_process'
import {
	existsSync,
	readdirSync,
	statSync,
	writeFileSync,
} from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..')
const pluginRoot = join(repoRoot, 'dsh-ide-plugin')
const reportPath = join(repoRoot, 'scripts', 'dsh-size-report.json')

function dirSize(abs, { maxDepth = 2, depth = 0 } = {}) {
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
		const child = join(abs, name)
		let size = 0
		try {
			const cst = statSync(child)
			if (cst.isDirectory()) {
				if (depth < maxDepth) {
					const nested = dirSize(child, { maxDepth, depth: depth + 1 })
					size = nested.total
					if (depth === 0) {
						children.push({ name, bytes: size, top: nested.children.slice(0, 8) })
					}
				} else {
					size = walkBytes(child)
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

function walkBytes(abs) {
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
		console.log(`packed ${mb(parsed.size)} / unpacked ${mb(parsed.unpackedSize)} / ${parsed.entryCount} files`)
	} catch (error) {
		console.error(`pack parse failed: ${error?.message ?? error}`)
	}
} else {
	console.error(pack.stderr || pack.stdout || 'npm pack failed')
}

const { resolveAppDir } = await import(pathToFileURL(join(pluginRoot, 'lib', 'app-dir.mjs')).href)
const appDir = resolveAppDir({ pluginRoot })

console.log(`\n══ appDir inventory (${relative(repoRoot, appDir) || '.'}) ══`)
const inventory = dirSize(appDir, { maxDepth: 1 })
for (const row of inventory.children.slice(0, 15)) {
	console.log(`  ${mb(row.bytes).padStart(10)}  ${row.name}`)
}
console.log(`  ${mb(inventory.total).padStart(10)}  TOTAL`)

const report = {
	generatedAt: new Date().toISOString(),
	pluginPack: packSummary,
	appDir: {
		path: appDir,
		bytes: inventory.total,
		top: inventory.children.slice(0, 20),
	},
}
writeFileSync(reportPath, `${JSON.stringify(report, null, '\t')}\n`)
console.log(`\nwrote ${relative(repoRoot, reportPath)}`)
