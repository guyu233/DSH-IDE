/**
 * Generate the overlay registry `dsh/ide-overlays/client-overlays.json` from the
 * sealed baseline plus the live `dsh/client` tree (plan R-13/R-14).
 *
 * One row per forked file, whole-file granularity, with both hashes:
 * `baselineSha256` (upstream) and `overlaySha256` (ours). `class` is `patch`
 * for a modified upstream file and `fork` for a file upstream does not have.
 *
 * The registry is derived, never hand-written: run this after
 * `scripts/seal-client-baseline.mjs --seal`.
 *
 * Usage:
 *   node scripts/gen-client-overlays.mjs           # write the registry
 *   node scripts/gen-client-overlays.mjs --check   # fail when the file is stale
 */
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { dirname, join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..')
const liveRoot = join(repoRoot, 'dsh', 'client')
const baselinePath = join(liveRoot, 'client-baseline.json')
const registryPath = join(repoRoot, 'dsh', 'ide-overlays', 'client-overlays.json')
const check = process.argv.includes('--check')

const sha256 = (file) => createHash('sha256').update(readFileSync(file)).digest('hex')

function walkFiles(dir, acc = [], base = dir) {
	if (!existsSync(dir)) return acc
	for (const entry of readdirSync(dir, { withFileTypes: true })) {
		const path = join(dir, entry.name)
		if (entry.isDirectory()) walkFiles(path, acc, base)
		else if (entry.isFile()) acc.push(relative(base, path).split(sep).join('/'))
	}
	return acc
}

/** Why a package deviates from upstream. One line per package, product-level. */
const PACKAGE_REASONS = {
	connection: 'DSH_IDE_CONNECTION_PUBLISH：把 Connection handle 发布为 __DSH_CONNECTION__ 供 IDE 侧绑定',
	'ui-chat': 'isDshIdeShell / openIdeFile：文件打开转 IDE，浮层改挂主题 portal root',
	'ui-conversation': '会话骨架 IDE 壳适配（isDshIdeShell / 单工作区身份）',
	'ui-dockkit': 'hideStrip 收起 dock 条；浮层改挂主题 portal root',
	'ui-plugin-manager': '设置内插件入口改指 IDE 插件页',
	'ui-primitives': 'floatingPortalRoot / ideBridge：IDE 命令桥 + 浮层主题根',
	'ui-reference': 'openIdeFile：引用打开转 IDE',
	'ui-renderer': 'document portal 挂载到 __DSH_IDE_THEME__ 浮层根（IDE-DEF-06）',
	'ui-settings-general': 'DSH_IDE_SETTINGS_HOST / DSH_IDE_SHELL_CHROME：设置宿主嵌入 IDE 壳',
	'ui-sidebar': 'DSH_IDE_SHELL_CHROME：侧栏壳 chrome 由 IDE 接管',
	'ui-sidebar-right': '右侧栏 IDE 启动器（StartLauncherButton / GuideLauncher）',
	'ui-theme': 'DSH_IDE_THEME__：主题写入只经 IDE 主题根',
	'ui-workspace': 'DSH_IDE_SINGLE_WORKSPACE：单工作区身份与导航',
}

/** File-level reasons where the package line would be too vague. */
const FILE_REASONS = {
	'connection/src/client/index.ts': 'DSH_IDE_CONNECTION_PUBLISH：发布 __DSH_CONNECTION__',
	'ui-primitives/src/client/ideBridge.ts': 'IDE 命令桥 + runIdeCommandAwaitAck（IDE-DEF-33 回执）',
	'ui-primitives/src/client/floatingPortalRoot.ts': '浮层根解析（getFloatingPortalRoot / isDshIdeShell）',
	'ui-renderer/src/client/document-portal.tsx': 'document portal 挂到 __DSH_IDE_THEME__ 浮层根（IDE-DEF-06）',
	'ui-chat/src/client/apply.ts': 'openIdeFile：聊天里的文件打开转 IDE',
	'ui-reference/src/client/FileReference.tsx': 'openFile 增加行区间参数（#L 引用在 IDE 里定位到行）',
	'ui-reference/src/client/index.ts': 'openIdeFile：引用打开转 IDE',
	'ui-workspace/src/client/rows/WorkspaceBrowser.tsx': 'DSH_IDE_SINGLE_WORKSPACE：单工作区浏览',
}

if (!existsSync(baselinePath)) {
	console.error('gen-client-overlays: missing dsh/client/client-baseline.json (run seal-client-baseline --seal)')
	process.exit(1)
}
const baseline = JSON.parse(readFileSync(baselinePath, 'utf8'))
if (baseline.surface !== 'src') {
	console.error(`gen-client-overlays: baseline surface is ${String(baseline.surface ?? '(none)')}, expected src`)
	process.exit(1)
}

const packages = {}
for (const [pkg, { files }] of Object.entries(baseline.packages)) {
	const rows = {}
	for (const [rel, upstreamSha] of Object.entries(files)) {
		const live = join(liveRoot, pkg, rel)
		if (!existsSync(live)) continue
		const liveSha = sha256(live)
		if (liveSha === upstreamSha) continue
		rows[rel] = {
			class: 'patch',
			baselineSha256: upstreamSha,
			overlaySha256: liveSha,
			reason: FILE_REASONS[`${pkg}/${rel.replace(/^src\//, '')}`] ?? PACKAGE_REASONS[pkg] ?? 'see docs/前端分叉登记.md',
		}
	}
	const sealed = new Set(Object.keys(files))
	for (const rel of walkFiles(join(liveRoot, pkg, 'src'))) {
		if (sealed.has(`src/${rel}`)) continue
		rows[`src/${rel}`] = {
			class: 'fork',
			baselineSha256: null,
			overlaySha256: sha256(join(liveRoot, pkg, 'src', rel)),
			reason: FILE_REASONS[`${pkg}/${rel}`] ?? PACKAGE_REASONS[pkg] ?? 'see docs/前端分叉登记.md',
		}
	}
	if (Object.keys(rows).length === 0) continue
	const sorted = Object.fromEntries(Object.entries(rows).sort(([a], [b]) => a.localeCompare(b)))
	packages[pkg] = { baselineCommit: baseline.dshCommit, files: sorted }
}

const registry = {
	$comment:
		'Overlay registry (plan R-13/R-14, architecture §9.5). Derived, do not hand-edit: ' +
		'`node scripts/seal-client-baseline.mjs --seal && node scripts/gen-client-overlays.mjs`. ' +
		'Per package: baselineCommit. Per file: class (patch = modified upstream file, fork = file upstream lacks), ' +
		'baselineSha256 (null for fork), overlaySha256, reason. Whole-file replacement only.',
	schema: 2,
	surface: 'src',
	dshTag: baseline.dshTag,
	dshCommit: baseline.dshCommit,
	baseline: 'dsh/client/client-baseline.json',
	sourceRegistry: 'docs/前端分叉登记.md',
	packages: Object.fromEntries(Object.entries(packages).sort(([a], [b]) => a.localeCompare(b))),
}

const text = `${JSON.stringify(registry, null, '\t')}\n`
const fileCount = Object.values(packages).reduce((n, p) => n + Object.keys(p.files).length, 0)
const summary = `${Object.keys(packages).length} packages / ${fileCount} files`

if (check) {
	if (!existsSync(registryPath)) {
		console.error(`gen-client-overlays: missing ${relative(repoRoot, registryPath)}`)
		process.exit(1)
	}
	if (readFileSync(registryPath, 'utf8') !== text) {
		console.error(`gen-client-overlays: ${relative(repoRoot, registryPath)} is stale (expected ${summary}); re-run without --check`)
		process.exit(1)
	}
	console.log(`OK overlay registry up to date (${summary})`)
	process.exit(0)
}

writeFileSync(registryPath, text, 'utf8')
console.log(`wrote ${relative(repoRoot, registryPath)} — ${summary}`)
