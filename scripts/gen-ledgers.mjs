#!/usr/bin/env node
/**
 * R-24 · 九类台账生成器
 *
 * The project's ledgers were prose tables maintained by hand, so they drifted
 * from the tree. This generator reads the nine authoritative sources and emits
 * JSON as the single truth; the Markdown view is rendered from that JSON.
 *
 * Nine classes (per 方案 R-24 / 架构 §9.7):
 *   1. ui-packages       — dsh/client package inventory + source kind
 *   2. spine-packages    — packages wired into the Host bundle (`dsh.client.inject`)
 *   3. inject-manifest   — packages/host/package.json dsh.client.inject
 *   4. peer-dependencies — every workspace package's peerDependencies
 *   5. borrowed-resources— host vs in-tree split (lib-manifest.sources)
 *   6. build-snapshot    — tgz + baseline + lib-stamp digests
 *   7. protocol-truth    — dshProtocol.ts contract surface
 *   8. stock-changes     — DSH-headed files under src/vs
 *   9. runtime-mounts    — dshShell service files (the runtime mount layer)
 *  10. workbench-boundary — Workbench stage-0 contract probe registry + vs/dsh import rules
 *
 * Usage:
 *   node scripts/gen-ledgers.mjs            # write .build/ledgers/*.json + docs/DSH-IDE-台账.md
 *   node scripts/gen-ledgers.mjs --check    # exit 1 when the tree disagrees with the JSON
 *   node scripts/gen-ledgers.mjs --json     # print to stdout, write nothing
 */
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..')
const OUT_DIR = join(repoRoot, '.build', 'ledgers')
const MD_PATH = join(repoRoot, 'docs', 'DSH-IDE-台账.md')
const CLIENT = join(repoRoot, 'dsh', 'client')

const readJson = (p) => JSON.parse(readFileSync(p, 'utf8'))
const walk = (dir, acc = []) => {
	if (!existsSync(dir)) return acc
	for (const e of readdirSync(dir, { withFileTypes: true })) {
		if (e.name === 'node_modules' || e.name === '.git') continue
		const p = join(dir, e.name)
		if (e.isDirectory()) walk(p, acc)
		else if (/\.(ts|tsx|css)$/.test(e.name)) acc.push(p)
	}
	return acc
}
const rel = (p) => relative(repoRoot, p).split('\\').join('/')

// ── 1. ui-packages ─────────────────
function uiPackages() {
	const manifest = readJson(join(CLIENT, 'lib-manifest.json'))
	const dirs = readdirSync(CLIENT, { withFileTypes: true })
		.filter((e) => {
			if (e.isDirectory()) return true
			// junctions (the borrowed host packages) are symlinks, not directories
			try { return statSync(join(CLIENT, e.name)).isDirectory() } catch { return false }
		})
		.map((e) => e.name)
		.sort()
	return {
		generatedAt: new Date().toISOString(),
		source: 'dsh/client/* + lib-manifest.json',
		total: dirs.length,
		packages: dirs.map((name) => {
			const pkgJson = join(CLIENT, name, 'package.json')
			let version = null
			let isJunction = false
			try { version = readJson(pkgJson).version } catch { /* junction or missing */ }
			try { isJunction = statSync(join(CLIENT, name)).isSymbolicLink() } catch { /* ignore */ }
			return {
				name,
				version,
				source: manifest.sources?.[name] ?? 'unknown',
				linked: isJunction,
				hasSrc: existsSync(join(CLIENT, name, 'src')),
				hasLib: existsSync(join(CLIENT, name, 'lib')),
			}
		}),
	}
}

// ── 2. spine-packages ──────────────────
function spinePackages() {
	const host = readJson(join(repoRoot, 'packages', 'host', 'package.json'))
	const inject = host.dsh?.client?.inject ?? []
	return {
		generatedAt: new Date().toISOString(),
		source: 'packages/host/package.json dsh.client.inject',
		total: inject.length,
		packages: inject.map((spec) => ({
			spec,
			inTree: existsSync(join(CLIENT, spec.replace('@deepseek-ai/dsh-client-', ''))),
		})),
	}
}

// ── 3. inject-manifest ─────────────────
function injectManifest() {
	const host = readJson(join(repoRoot, 'packages', 'host', 'package.json'))
	return {
		generatedAt: new Date().toISOString(),
		source: 'packages/host/package.json',
		manifestVersion: host.dsh?.manifestVersion ?? null,
		bundle: host.dsh?.bundle ?? null,
		client: host.dsh?.client ?? null,
		engines: host.engines ?? null,
	}
}

// ── 4. peer-dependencies ───────────────────
function peerDependencies() {
	const rows = []
	const host = readJson(join(repoRoot, 'packages', 'host', 'package.json'))
	if (host.peerDependencies) rows.push({ package: 'packages/host', peers: host.peerDependencies })
	for (const e of readdirSync(CLIENT, { withFileTypes: true })) {
		if (!e.isDirectory()) continue
		try {
			const pkg = readJson(join(CLIENT, e.name, 'package.json'))
			if (pkg.peerDependencies && Object.keys(pkg.peerDependencies).length) {
				rows.push({ package: 'dsh/client/' + e.name, peers: pkg.peerDependencies })
			}
		} catch { /* junction without package.json */ }
	}
	return { generatedAt: new Date().toISOString(), source: 'workspace package.json peerDependencies', total: rows.length, rows }
}

// ── 5. borrowed-resources ──────────────────
function borrowedResources() {
	const manifest = readJson(join(CLIENT, 'lib-manifest.json'))
	const sources = manifest.sources ?? {}
	const byKind = {}
	for (const [name, kind] of Object.entries(sources)) (byKind[kind] ??= []).push(name)
	return {
		generatedAt: new Date().toISOString(),
		source: 'dsh/client/lib-manifest.json sources',
		total: Object.keys(sources).length,
		byKind,
		hostPackages: manifest.hostPackages ?? [],
		inTreePackages: manifest.packages ?? [],
	}
}

// ── 6. build-snapshot ──────────────────
function sha256(p) {
	try { return createHash('sha256').update(readFileSync(p)).digest('hex') } catch { return null }
}
function buildSnapshot() {
	const tgz = join(repoRoot, 'packages', 'host', 'dist', 'dsh-ide-1.0.0-dev.2.tgz')
	return {
		generatedAt: new Date().toISOString(),
		source: 'dist tgz + client baseline + lib stamp',
		tgz: existsSync(tgz) ? { path: rel(tgz), bytes: statSync(tgz).size, sha256: sha256(tgz) } : null,
		baseline: { path: 'dsh/client/client-baseline.json', sha256: sha256(join(CLIENT, 'client-baseline.json')) },
		libStamp: { path: 'dsh/client/lib-stamp.json', sha256: sha256(join(CLIENT, 'lib-stamp.json')) },
		libManifest: { path: 'dsh/client/lib-manifest.json', sha256: sha256(join(CLIENT, 'lib-manifest.json')) },
	}
}

// ── 7. protocol-truth ──────────────────
function protocolTruth() {
	const p = join(repoRoot, 'packages', 'workbench', 'src', 'vs', 'platform', 'dsh', 'common', 'dshProtocol.ts')
	if (!existsSync(p)) return { generatedAt: new Date().toISOString(), source: rel(p), missing: true }
	const text = readFileSync(p, 'utf8')
	const exports = [...text.matchAll(/export\s+(?:const|interface|type|enum|function|class)\s+(\w+)/g)].map((m) => m[1])
	return {
		generatedAt: new Date().toISOString(),
		source: rel(p),
		sha256: sha256(p),
		lines: text.split('\n').length,
		exports,
		total: exports.length,
	}
}

// ── 8. stock-changes ───────────────────
function stockChanges() {
	const root = join(repoRoot, 'packages', 'workbench', 'src', 'vs')
	const files = []
	for (const f of walk(root)) {
		const head = readFileSync(f, 'utf8').slice(0, 400)
		if (/DSH-IDE contributors/.test(head)) files.push(rel(f))
	}
	return { generatedAt: new Date().toISOString(), source: 'src/vs copyright headers', total: files.length, files: files.sort() }
}

// ── 9. runtime-mounts ──────────────────
function runtimeMounts() {
	const root = join(repoRoot, 'packages', 'workbench', 'src', 'vs', 'workbench', 'services', 'dshShell')
	const files = walk(root).map(rel).sort()
	return {
		generatedAt: new Date().toISOString(),
		source: 'packages/workbench/src/vs/workbench/services/dshShell',
		total: files.length,
		files: files.map((f) => ({ path: f, sha256: sha256(join(repoRoot, f)) })),
	}
}

// ── 10. workbench-boundary ──────────────────
function workbenchBoundary() {
	const scriptsDir = join(repoRoot, 'scripts')
	const probes = readdirSync(scriptsDir)
		.filter((name) => /^probe-(?:workbench-|dsh-host-release).*\.test\.mjs$/.test(name))
		.sort()
	const probeList = probes.map((name) => ({ path: 'scripts/' + name, sha256: sha256(join(scriptsDir, name)) }))
	return {
		generatedAt: new Date().toISOString(),
		source: 'scripts/workbench-boundary-scan.mjs rules + scripts/probe-*.test.mjs registry',
		rules: [
			'dsh-imports-host-src',
			'dsh-imports-client-src',
			'dsh-imports-disallowed-vs-layer',
			'stock-imports-dsh',
			'code-imports-dsh-unregistered',
		],
		codeHookAllowlist: [],
		entryHookAllowlist: [{
			file: 'packages/workbench/src/vs/workbench/workbench.desktop.main.ts',
			specifier: '../dsh/assembly/entry.js',
		}],
		total: probeList.length,
		probes: probeList,
	}
}

const LEDGERS = {
	'ui-packages': uiPackages,
	'spine-packages': spinePackages,
	'inject-manifest': injectManifest,
	'peer-dependencies': peerDependencies,
	'borrowed-resources': borrowedResources,
	'build-snapshot': buildSnapshot,
	'protocol-truth': protocolTruth,
	'stock-changes': stockChanges,
	'runtime-mounts': runtimeMounts,
	'workbench-boundary': workbenchBoundary,
}

// ── render ─────────────────
function renderMarkdown(all) {
	const lines = [
		'# DSH-IDE 台账（十类 · 机器生成）',
		'',
		'> **本文件由 `node scripts/gen-ledgers.mjs` 生成，请勿手改。**',
		'> JSON 真相在 `.build/ledgers/*.json`；本文件只是渲染视图。',
		'>',
		'> 生成时间：' + all['build-snapshot'].generatedAt,
		'',
	]
	const titles = {
		'ui-packages': '1. UI 包',
		'spine-packages': '2. 骨架神经包（Host inject）',
		'inject-manifest': '3. 注入清单',
		'peer-dependencies': '4. peer 依赖',
		'borrowed-resources': '5. 借用资源（host / in-tree）',
		'build-snapshot': '6. 构建快照',
		'protocol-truth': '7. 协议真源',
		'stock-changes': '8. stock 改动',
		'runtime-mounts': '9. 运行时挂载',
		'workbench-boundary': '10. Workbench 边界探针登记',
	}
	for (const key of Object.keys(LEDGERS)) {
		const data = all[key]
		lines.push('## ' + titles[key], '')
		lines.push('来源：`' + data.source + '` · 总数 **' + (data.total ?? '—') + '**', '')
		if (key === 'ui-packages') {
			lines.push('| 包 | 版本 | 来源 | 链接 | src | lib |', '|---|---|')
			for (const p of data.packages) {
				lines.push('| `' + p.name + '` | ' + (p.version ?? '—') + ' | ' + p.source + ' | ' + (p.linked ? 'junction' : 'real') + ' | ' + (p.hasSrc ? '✓' : '') + ' | ' + (p.hasLib ? '✓' : '') + ' |')
			}
		} else if (key === 'spine-packages') {
			lines.push('| 包 | in-tree |', '|---|---|')
			for (const p of data.packages) lines.push('| `' + p.spec + '` | ' + (p.inTree ? '✓' : '✗') + ' |')
		} else if (key === 'peer-dependencies') {
			lines.push('| 包 | peer |', '|---|---|')
			for (const r of data.rows) lines.push('| `' + r.package + '` | ' + Object.keys(r.peers).join(', ') + ' |')
		} else if (key === 'borrowed-resources') {
			for (const kind of Object.keys(data.byKind)) lines.push('- **' + kind + '** (' + data.byKind[kind].length + ')：' + data.byKind[kind].map((n) => '`' + n + '`').join(', '))
		} else if (key === 'build-snapshot') {
			if (data.tgz) lines.push('- tgz：`' + data.tgz.path + '` · **' + data.tgz.bytes + '** B · `' + data.tgz.sha256.slice(0, 16) + '…`')
			lines.push('- baseline sha：`' + data.baseline.sha256.slice(0, 16) + '…`')
			lines.push('- lib-stamp sha：`' + data.libStamp.sha256.slice(0, 16) + '…`')
		} else if (key === 'protocol-truth') {
			lines.push('- 导出 ' + data.total + ' 项：' + data.exports.map((e) => '`' + e + '`').join(', '))
		} else if (key === 'stock-changes') {
			lines.push('| 文件 |', '|---|')
			for (const f of data.files) lines.push('| `' + f + '` |')
		} else if (key === 'runtime-mounts') {
			lines.push('| 文件 | sha256 |', '|---|---|')
			for (const f of data.files) lines.push('| `' + f.path + '` | `' + f.sha256.slice(0, 12) + '…` |')
		} else if (key === 'workbench-boundary') {
			lines.push('- 规则：' + data.rules.map((r) => '`' + r + '`').join(', '))
			lines.push('- vs/code HOOK 白名单：' + (data.codeHookAllowlist.length ? data.codeHookAllowlist.join(', ') : '（空）'))
			lines.push('- 渲染入口装配根 HOOK 白名单：' + (data.entryHookAllowlist?.length ? data.entryHookAllowlist.map((h) => '`' + h.file + '` → `' + h.specifier + '`').join('; ') : '（空）'))
			lines.push('', '| 探针 | sha256 |', '|---|---|')
			for (const p of data.probes) lines.push('| `' + p.path + '` | `' + p.sha256.slice(0, 12) + '…` |')
		}
		lines.push('')
	}
	return lines.join('\n')
}

// ── main ───────────────────
const all = {}
for (const [key, fn] of Object.entries(LEDGERS)) all[key] = fn()

if (process.argv.includes('--json')) {
	console.log(JSON.stringify(all, null, 2))
	process.exit(0)
}

const md = renderMarkdown(all)

if (process.argv.includes('--check')) {
	let drift = 0
	for (const key of Object.keys(LEDGERS)) {
		const p = join(OUT_DIR, key + '.json')
		if (!existsSync(p)) { console.error('missing ' + rel(p)); drift++; continue }
		const onDisk = readJson(p)
		const now = { ...all[key] }
		// ignore timestamps: they change every run and are not "truth"
		delete onDisk.generatedAt
		delete now.generatedAt
		if (JSON.stringify(onDisk) !== JSON.stringify(now)) { console.error('drift: ' + key); drift++ }
	}
	if (drift) { console.error(drift + ' ledger(s) out of date — run node scripts/gen-ledgers.mjs'); process.exit(1) }
	console.log('gen-ledgers: OK all ' + Object.keys(LEDGERS).length + ' ledgers match the tree')
	process.exit(0)
}

mkdirSync(OUT_DIR, { recursive: true })
for (const key of Object.keys(LEDGERS)) writeFileSync(join(OUT_DIR, key + '.json'), JSON.stringify(all[key], null, 2) + '\n', 'utf8')
writeFileSync(MD_PATH, md + '\n', 'utf8')
console.log('gen-ledgers: wrote ' + Object.keys(LEDGERS).length + ' JSON + ' + rel(MD_PATH))
for (const key of Object.keys(LEDGERS)) console.log('  ' + key + ': ' + (all[key].total ?? '—'))
