/**
 * Generate the overlay registry `dsh/ide-overlays/client-overlays.json` from the
 * sealed baseline plus the live `dsh/client` tree (plan R-13/R-14).
 *
 * One row per forked file, whole-file granularity, with both hashes:
 * `baselineSha256` (upstream) and `overlaySha256` (ours). `class` is `patch`
 * for a modified upstream file, `fork` for a file upstream does not have, and
 * `delete` for an upstream file removed on purpose. The live-vs-baseline diff
 * itself comes from `scripts/dsh-client-delta.mjs` so there is one detector.
 *
 * The registry is derived, never hand-written: run this after
 * `scripts/seal-client-baseline.mjs --seal`.
 *
 * Usage:
 *   node scripts/gen-client-overlays.mjs           # write the registry
 *   node scripts/gen-client-overlays.mjs --check   # fail when the file is stale
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { detectDshClientChanges } from './dsh-client-delta.mjs'

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..')
const baselinePath = join(repoRoot, 'dsh', 'client', 'client-baseline.json')
const registryPath = join(repoRoot, 'dsh', 'ide-overlays', 'client-overlays.json')
const check = process.argv.includes('--check')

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
	'ui-settings-account': 'DSH 账号登录 IDE 壳适配：callbackOrigin 用 Host loopback origin（修 vscode-file:// 被 loginOrigin 拒）；IDE 壳授权页走 window.open 外开系统浏览器',
	'ui-settings-general': 'DSH_IDE_SETTINGS_HOST / DSH_IDE_SHELL_CHROME：设置宿主嵌入 IDE 壳',
	'ui-settings-models': '删除 Preview Notice 欢迎/预览弹窗（组件、状态、文案、注册与测试）；去除 ui-settings-general.welcomeNoticeVersion 配置',
	'ui-sidebar-right': '右侧栏 IDE 启动器 + 编辑器页签宿主（StartLauncherButton / SidebarRight dispose 收口）',
	'ui-theme': 'DSH_IDE_THEME__：主题写入只经 IDE 主题根',
	'ui-workspace': 'DSH_IDE_SINGLE_WORKSPACE：单工作区身份与导航',
	modules: 'BC-1（AO 阶段 2）启动优化：entries.ts 对 IDE 壳下发的延迟名单（__DSH_IDE_DEFER_PLUGINS__）在首帧后空闲时创建入口；其余宿主/测试不设该全局时行为不变（manifest/batches 字节不变）',
}

/** File-level reasons where the package line would be too vague. */
const FILE_REASONS = {
	'connection/src/client/index.ts': 'DSH_IDE_CONNECTION_PUBLISH：发布 __DSH_CONNECTION__',
	'ui-primitives/client/ideBridge.ts': 'IDE 命令桥 + runIdeCommandAwaitAck（IDE-DEF-33 回执）',
	'ui-primitives/client/floatingPortalRoot.ts': '浮层根解析（getFloatingPortalRoot / isDshIdeShell）',
	'ui-renderer/client/document-portal.tsx': 'document portal 挂到 __DSH_IDE_THEME__ 浮层根（IDE-DEF-06）',
	'ui-chat/client/apply.ts': 'openIdeFile：聊天里的文件打开转 IDE',
	'ui-reference/client/FileReference.tsx': 'openFile 增加行区间参数（#L 引用在 IDE 里定位到行）',
	'ui-reference/client/index.ts': 'openIdeFile：引用打开转 IDE',
	'ui-workspace/client/rows/WorkspaceBrowser.tsx': 'DSH_IDE_SINGLE_WORKSPACE：单工作区浏览',
	'ui-settings-models/client/index.ts': '删除 Preview Notice 注册与 welcome 状态依赖（只保留 Models 与官方 DeepSeek 引导）',
	'ui-settings-models/client/locales.ts': '删除 8 种语言的 Preview Notice 欢迎文案（welcomeTitle/Body/Continue/Error）',
	'ui-settings-models/client/WelcomeNotice.tsx': '删除 Preview Notice 组件',
	'ui-settings-models/client/WelcomeNotice.module.css': '删除 Preview Notice 样式',
	'ui-settings-models/client/welcome-store.ts': '删除 Preview Notice 确认状态 store',
	'ui-settings-models/onboarding-copy.ts': '删除 Preview Notice 版本/确认字段常量',
	'ui-settings-account/client/index.ts': 'DSH 账号登录：callbackOrigin 用 __DSH_TRANSPORT__.streamBaseUrl 的 loopback origin；IDE 壳（isDshIdeShell）走 BrowserLogin 外部开浏览器分支',
	'ui-settings-account/client/browser-login.ts': 'BrowserLogin 增 external 模式（IDE 壳）：不预开 about:blank，授权链接以 window.open(url,\'_blank\',\'noopener,noreferrer\') 交 Workbench openExternal 开系统浏览器',
	'ui-settings-general/index.ts': '删除 welcomeNoticeVersion 配置（Preview Notice 的持久化字段）',
	'ui-deliverables/client/ReviewTab.tsx': 'isDshIdeShell 下文件打开走 openIdeFile（IDE 编辑器）',
	'ui-layout/client/AppFrame.tsx': 'AppFrame：上游 grid + rightbar portal 到编辑器页签画布（__DSH_IDE_CANVAS__）',
	'ui-layout/client/AppFrame.module.css': 'AppFrame IDE 壳布局样式（data-dsh-canvas-slot 等）',
	'ui-layout/client/columns.ts': 'AppFrame 两列布局列定义（columns）',
	'ui-layout/client/index.ts': 'IDE 壳布局入口：主题/宿主桥接与右栏挂载',
	'ui-layout/client/service.ts': 'layout service IDE 壳扩展（右栏/宿主接口）',
	'ui-open-in-app/client/context-menus.tsx': 'isDshIdeShell 下文件/URL 打开改走 openIdeFile / openIdeBrowser',
	'ui-sidebar/client/contract/slots.ts': '侧栏 slot 契约（IDE 壳）',
	'ui-sidebar/client/HeaderLeadingControls.tsx': '侧栏头部控件按 IDE 壳简化',
	'ui-sidebar/client/locales.ts': '侧栏字典（IDE 壳）',
	'ui-sidebar/client/SidebarRoot.tsx': '侧栏根组件按 IDE 壳两列布局适配',
	'ui-sidebar/client/SidebarRoot.module.css': '侧栏根组件 IDE 壳样式',
	'ui-sidebar-browser/client/index.ts': 'IDE 壳下停用 DSH 侧栏 browser（isDshIdeShell 早退）',
	'ui-sidebar-documentpreview/client/index.ts': 'IDE 壳下停用 text 预览，保留 compaction-summary / changes-review',
	'ui-sidebar-files/client/index.ts': 'IDE 壳下停用 DSH 侧栏 files（isDshIdeShell 早退）',
	'ui-sidebar-terminal/client/index.ts': 'IDE 壳下停用 DSH 侧栏 terminal（isDshIdeShell 早退）',
	'ui-skill/client/index.ts': 'isDshIdeShell 下文件打开走 openIdeFile',
}

if (!existsSync(baselinePath)) {
	console.error('gen-client-overlays: missing dsh/client/client-baseline.json (run seal-client-baseline --seal)')
	process.exit(1)
}

const diff = detectDshClientChanges({ repoRoot })
if (diff.problems.length > 0) {
	console.error(`gen-client-overlays: baseline problem(s):\n  ${diff.problems.join('\n  ')}`)
	process.exit(1)
}

const packages = {}
const existing = existsSync(registryPath) ? JSON.parse(readFileSync(registryPath, 'utf8')) : undefined
for (const [display, info] of Object.entries(diff.details)) {
	const slash = display.indexOf('/')
	const pkg = display.slice(0, slash)
	const rel = display.slice(slash + 1)
	const rows = packages[pkg]?.files ?? {}
	const previousReason = existing?.packages?.[pkg]?.files?.[rel]?.reason
	rows[rel] = {
		class: info.class,
		baselineSha256: info.baselineSha256,
		overlaySha256: info.overlaySha256,
		reason: (previousReason && !previousReason.includes('see docs')) ? previousReason : (FILE_REASONS[`${pkg}/${rel.replace(/^src\//, '')}`] ?? PACKAGE_REASONS[pkg] ?? 'see docs/前端分叉登记.md'),
	}
	packages[pkg] = { baselineCommit: diff.baseline.dshCommit, files: rows }
}
for (const [pkg, entry] of Object.entries(packages)) {
	entry.files = Object.fromEntries(Object.entries(entry.files).sort(([a], [b]) => a.localeCompare(b)))
}

const baseline = JSON.parse(readFileSync(baselinePath, 'utf8'))
const registry = {
	$comment:
		'Overlay registry (plan R-13/R-14, architecture §9.5). Derived, do not hand-edit: ' +
		'`node scripts/seal-client-baseline.mjs --seal && node scripts/gen-client-overlays.mjs`. ' +
		'Generated from scripts/dsh-client-delta.mjs. Per package: baselineCommit. Per file: class ' +
		'(patch = modified upstream file, fork = file upstream lacks, delete = upstream file removed), ' +
		'baselineSha256 (null for fork), overlaySha256 (null for delete), reason. Whole-file replacement only.',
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

// OV-3: render the controlled docs table from the registry; keep all manual prose outside markers.
const DOC_PATH = join(repoRoot, 'docs', '前端分叉登记.md')
const DOC_BEGIN = '<!-- BEGIN overlay-registry (generated; edit scripts/gen-client-overlays.mjs, not this block) -->'
const DOC_END = '<!-- END overlay-registry -->'
function countClass(cls) { let n = 0; for (const p of Object.values(packages)) for (const row of Object.values(p.files)) if (row.class === cls) n++; return n }
function renderDoc(current) {
	const table = ['| 包 | 文件（相对包根） | class | reason（overlay json 原文） |', '|---|---|---:|---|']
	for (const [pkg, entry] of Object.entries(registry.packages)) {
		for (const [rel, row] of Object.entries(entry.files)) {
			table.push('| ' + pkg + ' | `' + rel + '` | ' + row.class + ' | ' + String(row.reason).replace(/\|/g, '\\|') + ' |')
		}
	}
	table.push('', '**统计：' + Object.keys(packages).length + ' 包 / ' + fileCount + ' 文件（' + countClass('patch') + ' patch + ' + countClass('fork') + ' fork + ' + countClass('delete') + ' delete）。**')
	const i = current.indexOf(DOC_BEGIN), j = current.indexOf(DOC_END)
	if (i < 0 || j < 0) return null
	return current.slice(0, i + DOC_BEGIN.length) + '\n' + table.join('\n') + '\n' + current.slice(j)
}

if (check) {
	if (!existsSync(registryPath)) {
		console.error(`gen-client-overlays: missing ${relative(repoRoot, registryPath)}`)
		process.exit(1)
	}
	if (readFileSync(registryPath, 'utf8') !== text) {
		console.error(`gen-client-overlays: ${relative(repoRoot, registryPath)} is stale (expected ${summary}); re-run without --check`)
		process.exit(1)
	}
	const currentDoc = existsSync(DOC_PATH) ? readFileSync(DOC_PATH, 'utf8') : ''
	const nextDoc = renderDoc(currentDoc)
	if (nextDoc === null) { console.error('gen-client-overlays: docs/前端分叉登记.md is missing overlay-registry generated-block markers'); process.exit(1) }
	if (currentDoc !== nextDoc) {
		console.error('gen-client-overlays: docs/前端分叉登记.md generated block is stale; re-run without --check')
		process.exit(1)
	}
	console.log(`OK overlay registry up to date (${summary})`)
	process.exit(0)
}

writeFileSync(registryPath, text, 'utf8')
const currentDoc = existsSync(DOC_PATH) ? readFileSync(DOC_PATH, 'utf8') : ''
const nextDoc = renderDoc(currentDoc)
if (nextDoc !== null && nextDoc !== currentDoc) { writeFileSync(DOC_PATH, nextDoc, 'utf8'); console.log(`wrote ${relative(repoRoot, DOC_PATH)} generated block`) }
console.log(`wrote ${relative(repoRoot, registryPath)} — ${summary}`)
