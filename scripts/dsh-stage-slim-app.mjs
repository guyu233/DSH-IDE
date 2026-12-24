#!/usr/bin/env node
/**
 * Stage a gulp-packaged IDE tree into packages/host/app for Door production,
 * then aggressively prune for tgz size (contract §0.0 体积小 / Harness 借用优先).
 *
 * Typical flow (Win x64):
 *   pnpm run gulp vscode-win32-x64-min
 *   node scripts/dsh-stage-slim-app.mjs
 *
 * Source defaults to ../VSCode-win32-x64/resources/app (gulp packageTask output).
 * Override with DSH_IDE_PACKAGE_APP or --from <path>.
 * Re-prune already-staged app: --from packages/host/app (copies onto itself via temp).
 */
import { createHash } from 'node:crypto'
import {
	closeSync,
	cpSync,
	ftruncateSync,
	openSync,
	writeSync,
	existsSync,
	mkdirSync,
	mkdtempSync,
	readdirSync,
	readFileSync,
	rmSync,
	statSync,
	writeFileSync,
} from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { PRUNE_AFTER_BORROW } from '../packages/host/src/adapters/runtime/borrow/catalog.ts'
import { stageLanguagePacks } from './dsh-langpack-stage.mjs'

const require = createRequire(import.meta.url)
const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..')
const pluginApp = join(repoRoot, 'packages/host', 'app')

/** Product-critical builtins only (JS/TS/web IDE + DSH accounts/git/debug). */
const EXTENSION_ALLOWLIST = new Set([
	'configuration-editing',
	'css',
	'css-language-features',
	'debug-auto-launch',
	'debug-server-ready',
	'diff',
	'docker',
	'dotenv',
	'emmet',
	'extension-editing',
	'git',
	'git-base',
	'github',
	'github-authentication',
	'html',
	'html-language-features',
	'ini',
	'javascript',
	'json',
	'json-language-features',
	'log',
	'markdown-basics',
	'markdown-language-features',
	'merge-conflict',
	'microsoft-authentication',
	'ms-vscode.js-debug',
	'ms-vscode.js-debug-companion',
	'npm',
	'prompt-basics',
	'references-view',
	'search-result',
	'shellscript',
	'simple-browser',
	'theme-defaults',
	'theme-modern-icons',
	'theme-seti',
	'tunnel-forwarding',
	'typescript-basics',
	'typescript-language-features',
	'xml',
	'yaml',
	// shared TS under extensions/node_modules — not an extension id
	'node_modules',
])

/** Paths inside node_modules.asar to delete after extract (unpacked natives stay). */
const ASAR_DELETE_PATHS = [
	// node-pty 1.2 (DSH 0.4 / VS Code 1.151) keeps its natives under prebuilds/<platform>-<arch>;
	// keep only win32-x64 runtime files (the conpty.node / conpty.dll / OpenConsole.exe trio that
	// utils.js loads from prebuilds/win32-x64) and drop the other platforms plus the .pdb symbols.
	'node-pty/prebuilds/darwin-arm64',
	'node-pty/prebuilds/darwin-x64',
	'node-pty/prebuilds/linux-arm64',
	'node-pty/prebuilds/linux-x64',
	'node-pty/prebuilds/win32-arm64',
	'node-pty/prebuilds/win32-x64/conpty.pdb',
	'node-pty/prebuilds/win32-x64/conpty_console_list.pdb',
	'katex',
	// Whole codicons package: the workbench CSS references out/media/codicon.ttf;
	// no built file imports @vscode/codicons (stage-2 measured 2.69 MB packed).
	'@vscode/codicons',
	// Windows terminal sandbox is unsupported (isTerminalSandboxSupported returns
	// false on Windows); the package and its duplicated real-files copies are dead
	// weight on this target (stage-2 measured 2.83 MB packed + 2.88 MB real).
	'@vscode/sandbox-runtime',
	// Optional tree-sitter grammars (keep typescript/css/regex/ini + runtime).
	'@vscode/tree-sitter-wasm/wasm/tree-sitter-bash.wasm',
	'@vscode/tree-sitter-wasm/wasm/tree-sitter-powershell.wasm',
	// Non-boot tooling (Browser keeps playwright-core; profiling/ligatures/telemetry optional).
	'chrome-remote-interface',
	'opentype.js',
	'@microsoft/1ds-core-js',
	'@microsoft/1ds-post-js',
	'@microsoft/applicationinsights-core-js',
	'@microsoft/applicationinsights-shims',
	// Optional / unused at IDE runtime (keep Browser playwright-core).
	'@vscode/deviceid',
	'vscode-textmate-tests',
]

/**
 * Unpack globs applied when repacking node_modules.asar. Must stay aligned with
 * the unpack globs in packages/workbench/build/gulpfile.vscode.ts: plain
 * `asar.createPackage` drops the header `unpacked` flags, putting .node/.dll/
 * worker files back inside the archive. Electron then extracts .node to a temp
 * file, so node-pty's GetModuleHandleA("conpty.node") fails (error 126).
 */
const ASAR_UNPACK_GLOBS = [
	'**/*.node',
	'**/@vscode/ripgrep-universal/bin/**',
	'**/@devcontainers/cli/**',
	'**/node-pty/build/Release/*',
	'**/node-pty/build/Release/conpty/*',
	'**/node-pty/prebuilds/win32-x64/*.node',
	'**/node-pty/prebuilds/win32-x64/conpty/*',
	'**/node-pty/lib/worker/conoutSocketWorker.js',
	'**/node-pty/lib/shared/conout.js',
	'**/node-pty/package.json',
	'**/*.wasm',
	'**/@vscode/vsce-sign/bin/*',
]

/** Icons the packaged main process can actually reference (windows.ts / windowImpl.ts). */
const WIN32_ICON_KEEP = new Set([
	'code.ico',
	'sessions.ico',
])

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

const bytesBefore = dirBytes(source)
console.log(`staging ${source} → ${pluginApp}`)
console.log(`source size ${(bytesBefore / 1e6).toFixed(1)} MB`)

// Copy via temp when source === dest so prune is re-runnable on staged app.
const stagingFrom = resolve(source) === resolve(pluginApp)
	? mirrorToTemp(source)
	: source

if (existsSync(pluginApp)) {
	try {
		rmSync(pluginApp, { recursive: true, force: true })
	} catch (error) {
		// Windows: a file already mapped by a running process (EBUSY/EPERM) cannot be removed or renamed.
		// Empty the directory except the locked entries and let cpSync overwrite them in place below.
		console.error(`stage: could not remove staged app wholesale (${error?.code ?? error}); clearing unlocked entries`)
		for (const entry of readdirSync(pluginApp)) {
			const p = join(pluginApp, entry)
			try { rmSync(p, { recursive: true, force: true }) } catch { console.error(`stage: keeping locked entry ${entry}`) }
		}
	}
}
mkdirSync(dirname(pluginApp), { recursive: true })
cpSync(stagingFrom, pluginApp, { recursive: true, force: true })

// Compliance (C-R1): the OSS licence inventory files travel with the packaged app.
// gulp only copies LICENSE.txt / ThirdPartyNotices.txt; the CG manifests are added here
// so root and staged app copies stay byte-identical (probe-compliance pins the SHA-256).
for (const name of ['cglicenses.json', 'cgmanifest.json']) {
	cpSync(join(repoRoot, name), join(pluginApp, name))
}
if (stagingFrom !== source) {
	rmSync(stagingFrom, { recursive: true, force: true })
}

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

pruneExtensions(join(pluginApp, 'extensions'))
// AO-16: 8-language UI (en built-in + 7 staged packs), trimmed to shipped nls keys.
// Fail closed: a missing nls.keys.json or language-pack cache must fail the stage.
let stagedVsCodeVersion
let stagedLangPackBytes = 0
try {
	const langpacks = await stageLanguagePacks({
		appDir: pluginApp,
		nlsKeysPath: join(repoRoot, 'out-vscode-min', 'nls.keys.json'),
	})
	stagedVsCodeVersion = langpacks.vsCodeVersion
	stagedLangPackBytes = langpacks.totalBytes
	console.log(`language packs: staged ${langpacks.packs.length} packs, ${(langpacks.totalBytes / 1e6).toFixed(2)} MB (vscode ${langpacks.vsCodeVersion}; product ${langpacks.productVersion})`)
} catch (error) {
	console.error(`stage: language pack staging failed: ${error?.message ?? error}`)
	process.exit(1)
}
pruneMarkdownKatexAssets(join(pluginApp, 'extensions', 'markdown-language-features'))
pruneMarkdownEditorSrc(join(pluginApp, 'extensions', 'markdown-language-features'))
pruneTsLocales(join(pluginApp, 'extensions', 'node_modules', 'typescript', 'lib'))
pruneOutDts(join(pluginApp, 'out'))
pruneOutNlsDead(join(pluginApp, 'out'))
pruneWelcomeSvg(join(pluginApp, 'out'))
pruneDuplicateSandboxNodeModules(join(pluginApp, 'node_modules'))
ensureWorkbenchCssMedia(pluginApp)
patchPackagedAccountsGesture(pluginApp)
patchPackagedInspectorIngestGuard(pluginApp)
patchPackagedDef26PushBeforeWarm(pluginApp)
pruneWin32Icons(join(pluginApp, 'packages', 'workbench', 'resources', 'win32'))
await slimNodeModulesAsar(join(pluginApp, 'node_modules.asar'))

// Native shell boots from dirname(out)/dsh/client/lib-manifest.json (in-tree only).
// Without this tree, packaged installs ERR_FILE_NOT_FOUND → Conversation "Failed to fetch".
{
	const { spawnSync } = await import('node:child_process')
	const staged = spawnSync(process.execPath, [join(repoRoot, 'scripts', 'dsh-stage-client-runtime.mjs'), '--into', pluginApp], {
		stdio: 'inherit',
	})
	if (staged.status !== 0) {
		process.exit(staged.status ?? 1)
	}
	const stripped = spawnSync(process.execPath, [join(repoRoot, 'scripts', 'dsh-strip-inspector-injection.mjs'), '--into', pluginApp], {
		stdio: 'inherit',
	})
	if (stripped.status !== 0) {
		process.exit(stripped.status ?? 1)
	}
}

// AO stage 4: `ui-sidebar-documentpreview` lazy chunks are reachable only in the standalone
// DSH Desktop shell. In the IDE shell (isDshIdeShell()) the text/PDF/Office preview registrations
// are skipped (`if (!ide)`), fused instead into Workbench native docpreview editors, so these
// react.lazy(require.async) chunks are never fetched. Drop them from the staged app only.
const IDE_UNREACHABLE_DOCPREVIEW_CHUNKS = [
	'client.pdf.js', // pdfjs (6.85 MB)
	'client.excel.js', // SheetJS xlsx (5.61 MB)
	'client.source-preview.js', // 1.45 MB
	'client.frontmatter-fields.js', // 0.14 MB
]
{
	const libDir = join(pluginApp, 'dsh', 'client', 'ui-sidebar-documentpreview', 'lib')
	let saved = 0
	let removed = 0
	for (const name of IDE_UNREACHABLE_DOCPREVIEW_CHUNKS) {
		const file = join(libDir, name)
		if (!existsSync(file)) continue
		saved += statSync(file).size
		rmSync(file, { force: true })
		removed += 1
	}
	console.log(`stage: removed ${removed} IDE-shell-unreachable docpreview chunk(s) (~${(saved / 1e6).toFixed(2)} MB)`)
}

// Stage patches workbench (gestures / ingest stub / media). Refresh product.json
// checksums so IntegrityService does not warn "installation appears to be corrupt".
refreshProductChecksums(pluginApp)

const bytesAfter = dirBytes(pluginApp)
writeFileSync(join(pluginApp, 'dsh-ide.packaged.json'), `${JSON.stringify({
	generatedAt: new Date().toISOString(),
	source,
	method: 'scripts/dsh-stage-slim-app.mjs',
	extensionAllowlist: [...EXTENSION_ALLOWLIST].sort(),
	// AO-16: the VS Code workbench baseline the staged app was built from (language packs follow it).
	vsCodeVersion: stagedVsCodeVersion,
	langPackBytes: stagedLangPackBytes,
	bytesBefore,
	bytesAfter,
	savedBytes: Math.max(0, bytesBefore - bytesAfter),
}, null, '\t')}\n`)

// Fail closed: packaged app must retain DSH main/workbench markers (Failed to fetch root).
assertPackagedDshSurface(pluginApp)

console.log(`staged slim app: ${(bytesAfter / 1e6).toFixed(1)} MB (saved ${((bytesBefore - bytesAfter) / 1e6).toFixed(1)} MB)`)

function assertPackagedDshSurface(appDir) {
	const mainImpl = join(appDir, 'out', 'mainImpl.js')
	const workbench = join(appDir, 'out', 'vs', 'workbench', 'workbench.desktop.main.js')
	const checkoutDsh = join(appDir, 'out', 'vs', 'platform', 'dsh')
	const clientManifest = join(appDir, 'dsh', 'client', 'lib-manifest.json')
	const uiLayoutShell = join(appDir, 'dsh', 'client', 'ui-layout', 'lib', 'client.js')
	const hasCheckoutLayout = existsSync(checkoutDsh)
	const hasClientRuntime = existsSync(clientManifest) && existsSync(uiLayoutShell)
	const mainText = existsSync(mainImpl) ? readFileSync(mainImpl, 'utf8') : ''
	const wbText = existsSync(workbench) ? readFileSync(workbench, 'utf8') : ''
	const hasMain = mainText.includes('dshMainService') || mainText.includes('dsh-ide-endpoint')
	const hasWorkbench = wbText.includes('rewriteDshFetchTarget') || wbText.includes('/api/remote.mux') || wbText.includes('dshOrigin')
	const mediaRequired = [
		'letterpress-light.svg',
		'dsh-whale-mask.svg',
		'dsh-whale.svg',
		'code-icon.svg',
	]
	// CSS url("../../media") from out/vs/workbench/ → out/media/
	const mediaRoot = join(appDir, 'out', 'media')
	const missingMedia = mediaRequired.filter((name) => !existsSync(join(mediaRoot, name)))
	const whaleForFileAccess = join(appDir, 'out', 'vs', 'workbench', 'contrib', 'dsh', 'browser', 'media', 'dsh-whale.svg')
	const connectionClient = join(appDir, 'dsh', 'client', 'connection', 'lib', 'client.js')
	const hasConnectionClient = existsSync(connectionClient)
	const injectsInspector = /new Set\(\[\s*["']__DSH_REMOTE_ACCESS__["']\s*,\s*["']__DSH_INSPECTOR__["']/.test(mainText)
	if (!hasClientRuntime) {
		console.error('staged app missing dsh/client runtime (lib-manifest.json + ui-layout/lib/client.js)')
		console.error(`  expected under ${join(appDir, 'dsh', 'client')}`)
		process.exit(1)
	}
	if (missingMedia.length > 0) {
		console.error(`staged app missing out/media (CSS ../../media from workbench): ${missingMedia.join(', ')}`)
		process.exit(1)
	}
	if (!existsSync(whaleForFileAccess)) {
		console.error(`staged app missing FileAccess whale: ${whaleForFileAccess}`)
		process.exit(1)
	}
	if (!hasConnectionClient) {
		console.error(`staged app missing ${connectionClient} (alias client.browser.js → client.js)`)
		process.exit(1)
	}
	if (injectsInspector) {
		console.error('staged mainImpl still forwards __DSH_INSPECTOR__ (vscode-file Origin → /ingest 403 spam)')
		process.exit(1)
	}
	if (hasCheckoutLayout) {
		console.log('packaged DSH surface: checkout-style out/vs/platform/dsh + dsh/client + out/media ok')
		return
	}
	if (hasMain && hasWorkbench) {
		console.log('packaged DSH surface: minified mainImpl + workbench + dsh/client + out/media ok')
		return
	}
	console.error('staged app missing DSH surface (mainImpl/workbench markers or platform/dsh)')
	console.error(`  mainImpl dsh: ${hasMain}  workbench dsh: ${hasWorkbench}  platform/dsh: ${hasCheckoutLayout}`)
	process.exit(1)
}

function mirrorToTemp(src) {
	const dest = mkdtempSync(join(tmpdir(), 'dsh-slim-'))
	cpSync(src, dest, { recursive: true })
	return dest
}

function pruneExtensions(extRoot) {
	if (!existsSync(extRoot)) {
		return
	}
	let removed = 0
	let saved = 0
	for (const name of readdirSync(extRoot)) {
		if (EXTENSION_ALLOWLIST.has(name)) {
			continue
		}
		const p = join(extRoot, name)
		saved += dirBytes(p)
		rmSync(p, { recursive: true, force: true })
		removed++
	}
	console.log(`extensions: removed ${removed} dirs (~${(saved / 1e6).toFixed(1)} MB); kept allowlist`)
}

function pruneOutDts(outRoot) {
	const dts = join(outRoot, 'vscode-dts')
	if (existsSync(dts)) {
		const n = dirBytes(dts)
		rmSync(dts, { recursive: true, force: true })
		console.log(`removed out/vscode-dts (~${(n / 1e6).toFixed(1)} MB)`)
	}
}

/**
 * Match gulp `computeChecksum` / IntegrityService: sha256 → base64, strip `=`.
 * Must run after every patch that touches product.json `checksums` paths.
 */
function refreshProductChecksums(appDir) {
	const productPath = join(appDir, 'product.json')
	if (!existsSync(productPath)) {
		console.error(`missing ${productPath}`)
		process.exit(1)
	}
	const product = JSON.parse(readFileSync(productPath, 'utf8'))
	const checksums = product.checksums
	if (!checksums || typeof checksums !== 'object') {
		return
	}
	const outRoot = join(appDir, 'out')
	let updated = 0
	for (const rel of Object.keys(checksums)) {
		const file = join(outRoot, rel)
		if (!existsSync(file)) {
			console.error(`product.json checksum target missing: out/${rel}`)
			process.exit(1)
		}
		const next = createHash('sha256').update(readFileSync(file)).digest('base64').replace(/=+$/, '')
		if (checksums[rel] !== next) {
			checksums[rel] = next
			updated++
		}
	}
	if (updated > 0) {
		product.checksums = checksums
		writeFileSync(productPath, `${JSON.stringify(product, null, '\t')}\n`)
		console.log(`refreshed product.json checksums (${updated} file(s) after stage patches)`)
	} else {
		console.log('product.json checksums already match staged out/')
	}
}

/**
 * workbench.desktop.main.css uses url("../../media/<file>.svg") from
 * out/vs/workbench/ → resolves to out/media/ (NOT out/vs/media/).
 *
 * FileAccess.asBrowserUri('vs/workbench/contrib/dsh/browser/media/dsh-whale.svg')
 * still needs the source-shaped path under out/ (ViewContainer icon).
 */
function ensureWorkbenchCssMedia(appDir) {
	const cssMediaDest = join(appDir, 'out', 'media')
	const legacyVsMediaDest = join(appDir, 'out', 'vs', 'media')
	const fileAccessWhaleDest = join(appDir, 'out', 'vs', 'workbench', 'contrib', 'dsh', 'browser', 'media')
	mkdirSync(cssMediaDest, { recursive: true })
	mkdirSync(legacyVsMediaDest, { recursive: true })
	mkdirSync(fileAccessWhaleDest, { recursive: true })
	const copies = [
		[join(repoRoot, 'packages/workbench/src/vs/workbench/browser/parts/editor/media/letterpress-light.svg'), 'letterpress-light.svg'],
		[join(repoRoot, 'packages/workbench/src/vs/workbench/browser/parts/editor/media/letterpress-dark.svg'), 'letterpress-dark.svg'],
		[join(repoRoot, 'packages/workbench/src/vs/workbench/browser/parts/editor/media/letterpress-hcLight.svg'), 'letterpress-hcLight.svg'],
		[join(repoRoot, 'packages/workbench/src/vs/workbench/browser/parts/editor/media/letterpress-hcDark.svg'), 'letterpress-hcDark.svg'],
		[join(repoRoot, 'packages/workbench/src/vs/workbench/contrib/dsh/browser/media/dsh-whale-mask.svg'), 'dsh-whale-mask.svg'],
		[join(repoRoot, 'packages/workbench/src/vs/workbench/contrib/dsh/browser/media/dsh-whale.svg'), 'dsh-whale.svg'],
		[join(repoRoot, 'packages/workbench/src/vs/workbench/browser/media/code-icon.svg'), 'code-icon.svg'],
	]
	let n = 0
	for (const [src, name] of copies) {
		if (!existsSync(src)) {
			console.error(`missing workbench css media source: ${src}`)
			process.exit(1)
		}
		cpSync(src, join(cssMediaDest, name))
		cpSync(src, join(legacyVsMediaDest, name))
		n++
	}
	cpSync(join(repoRoot, 'packages/workbench/src/vs/workbench/contrib/dsh/browser/media/dsh-whale.svg'), join(fileAccessWhaleDest, 'dsh-whale.svg'))
	cpSync(join(repoRoot, 'packages/workbench/src/vs/workbench/contrib/dsh/browser/media/dsh-whale-mask.svg'), join(fileAccessWhaleDest, 'dsh-whale-mask.svg'))
	console.log(`ensured out/media (${n} svg for CSS ../../media) + FileAccess contrib whale`)
}

/**
 * IDE shell: stub Host inspector Client ingest WS (loopback /ingest) so
 * vscode-file Origin does not 403-reconnect-spam DevTools.
 * Source: dshNativeShellTransport. Patch until the next gulp emit.
 */
function patchPackagedInspectorIngestGuard(appDir) {
	const workbench = join(appDir, 'out', 'vs', 'workbench', 'workbench.desktop.main.js')
	if (!existsSync(workbench)) {
		return
	}
	const before = readFileSync(workbench, 'utf8')
	if (before.includes('dsh-ide blocked inspector ingest') || before.includes('dshIdeWs')) {
		console.log('inspector ingest guard already present in packaged workbench')
		return
	}
	const from = 'globalThis.WebSocket=u;let p=r===void 0?void 0:class extends r{constructor(v,b){let y=lQt(v,i,a);super(y??v,b)}};p!==void 0&&(globalThis.EventSource=p);'
	if (!before.includes(from)) {
		console.error('packaged workbench WebSocket bridge site not found for inspector ingest guard')
		process.exit(1)
	}
	// Plain string (not a template literal): regex escapes must not trip module parse.
	const to = [
		'globalThis.WebSocket=function dshIdeWs(v,b){',
		'let H=typeof v=="string"?v:v instanceof URL?v.href:String(v);',
		'if(/^(?:ws|wss):\\/\\/(?:127\\.0\\.0\\.1|localhost|\\[::1\\])(?::\\d+)?\\/ingest(?:[?#]|$)/i.test(H)){',
		'let e=new EventTarget,s={readyState:0,bufferedAmount:0,extensions:"",',
		'protocol:typeof b=="string"?b:Array.isArray(b)?b[0]||"":"",url:H,binaryType:"blob",',
		'onopen:null,onerror:null,onclose:null,onmessage:null,',
		'addEventListener:function(){return e.addEventListener.apply(e,arguments)},',
		'removeEventListener:function(){return e.removeEventListener.apply(e,arguments)},',
		'dispatchEvent:function(A){return e.dispatchEvent(A)},send:function(){},',
		'close:function(c,r){if(s.readyState!==3){s.readyState=3;var x=new CloseEvent("close",{code:c||1000,reason:r||"dsh-ide blocked inspector ingest",wasClean:!0});if(s.onclose)s.onclose(x);e.dispatchEvent(x)}}};',
		'queueMicrotask(function(){if(s.readyState===0){s.readyState=1;var o=new Event("open");if(s.onopen)s.onopen(o);e.dispatchEvent(o)}});',
		'return s}',
		'return new u(v,b)};',
		'Object.assign(globalThis.WebSocket,{CONNECTING:0,OPEN:1,CLOSING:2,CLOSED:3,prototype:n.prototype});',
		'let p=r===void 0?void 0:class extends r{constructor(v,b){let y=lQt(v,i,a);super(y??v,b)}};p!==void 0&&(globalThis.EventSource=p);',
	].join('')
	writeFileSync(workbench, before.replace(from, to))
	console.log('patched packaged inspector ingest guard (stub /ingest under IDE shell)')
}

/**
 * IDE-DEF-26: push folders[0] onto the bridge before Ready→warmAttachReady.
 * Already-minified workbench keeps method names; patch until next gulp emit.
 */
function patchPackagedDef26PushBeforeWarm(appDir) {
	const workbench = join(appDir, 'out', 'vs', 'workbench', 'workbench.desktop.main.js')
	if (!existsSync(workbench)) {
		return
	}
	const before = readFileSync(workbench, 'utf8')
	// 1.151.1 minifier renames the outcome helper (d→u etc.): match any identifier, incl. numeric literal args.
	const already = /settleBootOutcome\(e,t\)\{this\.ensureOfflineChrome\(\),this\.bootStarted=!1;let o=[A-Za-z0-9_$]+\(e,t,[A-Za-z0-9_$]+\(\d+,null\)\);this\.pushWorkspace\(\),this\.setState\(/
	if (already.test(before)) {
		console.log('settleBootOutcome already pushWorkspace-before-setState (IDE-DEF-26)')
		return
	}
	const re = /settleBootOutcome\(e,t\)\{this\.ensureOfflineChrome\(\),this\.bootStarted=!1;let o=([A-Za-z0-9_$]+)\(e,t,[A-Za-z0-9_$]+\(\d+,null\)\);this\.setState\(([A-Za-z0-9]+)\(o\)\),o\.kind==="ready"&&o\.softOffline!==void 0&&this\.connectionService\.notifyDisconnected\(o\.softOffline\),this\.pushWorkspace\(\)\}/
	const m = before.match(re)
	if (!m) {
		console.error('packaged workbench settleBootOutcome not found for IDE-DEF-26 push-before-warm patch')
		process.exit(1)
	}
	const fixed = m[0].replace(
		`this.setState(${m[2]}(o)),o.kind==="ready"&&o.softOffline!==void 0&&this.connectionService.notifyDisconnected(o.softOffline),this.pushWorkspace()`,
		`this.pushWorkspace(),this.setState(${m[2]}(o)),o.kind==="ready"&&o.softOffline!==void 0&&this.connectionService.notifyDisconnected(o.softOffline)`,
	)
	writeFileSync(workbench, before.replace(m[0], fixed))
	console.log('patched packaged settleBootOutcome → pushWorkspace before setState (IDE-DEF-26)')
}

/**
 * Contract §0.4: click = spout only; double-click = open Desktop.
 * Already-minified workbench keeps method names; patch until next gulp emit.
 */
function patchPackagedAccountsGesture(appDir) {
	const workbench = join(appDir, 'out', 'vs', 'workbench', 'workbench.desktop.main.js')
	if (!existsSync(workbench)) {
		return
	}
	const before = readFileSync(workbench, 'utf8')
	const from = 'this._register($(this.container,ne.CLICK,t=>{t.button===0&&(It.stop(t,!0),this.dshAccountService.openDesktop(),this.playSpout())}))'
	const to = 'this._register($(this.container,ne.CLICK,t=>{t.button===0&&(It.stop(t,!0),this.playSpout())})),this._register($(this.container,ne.DBLCLICK,t=>{t.button===0&&(It.stop(t,!0),this.dshAccountService.openDesktop())}))'
	if (!before.includes(from)) {
		if (before.includes(to) || (/DBLCLICK/.test(before) && /playSpout\(\)/.test(before) && /openDesktop\(\)/.test(before))) {
			console.log('accounts gesture already §0.4 (click spout / dblclick Desktop)')
			return
		}
		console.error('packaged workbench accounts click handler not found for §0.4 patch')
		process.exit(1)
	}
	writeFileSync(workbench, before.replace(from, to))
	console.log('patched packaged accounts gesture → click spout / dblclick Desktop (§0.4)')
}

function pruneWelcomeSvg(outRoot) {
	if (!existsSync(outRoot)) {
		return
	}
	let removed = 0
	let saved = 0
	const stack = [outRoot]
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
				continue
			}
			if (!ent.isFile() || !ent.name.endsWith('.svg')) {
				continue
			}
			// Keep codicons / essential UI; drop Getting Started media blobs.
			if (!/[\\/](media|gettingStarted|walkthrough|welcome)[\\/]/i.test(p)) {
				continue
			}
			// workbench.desktop.main.css resolves url("../../media/*.svg") → out/media/.
			// Also keep out/vs/media mirror + FileAccess contrib whale paths.
			if (/[\\/]out[\\/]media[\\/]/i.test(p) || /[\\/]out[\\/]vs[\\/]media[\\/]/i.test(p)) {
				continue
			}
			if (/[\\/]contrib[\\/]dsh[\\/]browser[\\/]media[\\/]dsh-whale(-mask)?\.svg$/i.test(p)) {
				continue
			}
			// Same assets may also sit under source-shaped …/browser/…/media/ paths.
			if (/^(letterpress[^/\\]*|dsh-whale(-mask)?|code-icon)\.svg$/i.test(ent.name)) {
				continue
			}
			saved += dirBytes(p)
			rmSync(p, { force: true })
			removed++
		}
	}
	if (removed) {
		console.log(`out welcome/media svg: removed ${removed} (~${(saved / 1e6).toFixed(1)} MB)`)
	}
}

function pruneMarkdownKatexAssets(mdRoot) {
	if (!existsSync(mdRoot)) {
		return
	}
	let saved = 0
	const stack = [mdRoot]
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
				if (ent.name === 'notebook-out') {
					saved += dirBytes(p)
					rmSync(p, { recursive: true, force: true })
					continue
				}
				stack.push(p)
				continue
			}
			if (/KaTeX_/i.test(ent.name) || /\.woff2?$/i.test(ent.name) && /KaTeX/i.test(ent.name)) {
				saved += dirBytes(p)
				rmSync(p, { force: true })
			}
		}
	}
	if (saved) {
		console.log(`markdown katex/notebook assets (~${(saved / 1e6).toFixed(1)} MB)`)
	}
}

function pruneMarkdownEditorSrc(mdRoot) {
	const src = join(mdRoot, 'markdown-editor-src')
	if (!existsSync(src)) return
	const saved = dirBytes(src)
	rmSync(src, { recursive: true, force: true })
	console.log(`markdown-editor-src removed (~${(saved / 1e6).toFixed(1)} MB); only dist/ is loaded`)
}

/** Keep TypeScript diagnostic locales for the product's languages (en built-in, zh-cn, zh-tw). */
function pruneTsLocales(tsLib) {
	const TS_LOCALE_KEEP = new Set(['zh-cn', 'zh-tw'])
	if (!existsSync(tsLib)) return
	let removed = 0
	let saved = 0
	for (const name of readdirSync(tsLib)) {
		const p = join(tsLib, name)
		let st
		try { st = statSync(p) } catch { continue }
		if (!st.isDirectory() || TS_LOCALE_KEEP.has(name)) continue
		saved += dirBytes(p)
		rmSync(p, { recursive: true, force: true })
		removed++
	}
	console.log(`typescript locales: removed ${removed} non-en/zh dirs (~${(saved / 1e6).toFixed(1)} MB); kept zh-cn/zh-tw`)
}

/** out/nls.metadata.json is a build-time artifact no shipped file reads; nls.messages.js is never loaded (runtime reads nls.messages.json). */
function pruneOutNlsDead(outRoot) {
	for (const name of ['nls.metadata.json', 'nls.messages.js']) {
		const p = join(outRoot, name)
		if (!existsSync(p)) continue
		const saved = statSync(p).size
		rmSync(p, { force: true })
		console.log(`removed out/${name} (~${(saved / 1e6).toFixed(1)} MB)`)
	}
}

/** The sandbox runtime is duplicated into real node_modules for a subprocess that Windows never starts. */
function pruneDuplicateSandboxNodeModules(nodeModules) {
	if (!existsSync(nodeModules)) return
	let saved = 0
	for (const rel of ['@vscode/sandbox-runtime', '@pondwader/socks5-server', 'shell-quote']) {
		const p = join(nodeModules, ...rel.split('/'))
		if (!existsSync(p)) continue
		saved += dirBytes(p)
		rmSync(p, { recursive: true, force: true })
		console.log(`removed duplicated node_modules/${rel}`)
	}
	if (saved) console.log(`duplicated sandbox node_modules removed (~${(saved / 1e6).toFixed(1)} MB)`)
}

function pruneWin32Icons(win32Root) {
	if (!existsSync(win32Root)) {
		return
	}
	let removed = 0
	let saved = 0
	for (const name of readdirSync(win32Root)) {
		if (WIN32_ICON_KEEP.has(name)) {
			continue
		}
		const p = join(win32Root, name)
		saved += dirBytes(p)
		rmSync(p, { recursive: true, force: true })
		removed++
	}
	console.log(`resources/win32: removed ${removed} files (~${(saved / 1e6).toFixed(1)} MB)`)
}

async function slimNodeModulesAsar(asarPath) {
	if (!existsSync(asarPath)) {
		console.log('no node_modules.asar — skip asar slim')
		return
	}
	let asar
	try {
		asar = require('asar')
	} catch {
		console.warn('asar package missing — skip asar slim')
		return
	}
	const before = statSync(asarPath).size
	const originalUnpack = asar.listPackage(asarPath, { isPack: true }).filter((line) => line.startsWith("unpack : ")).map((line) => line.replace("unpack : ", "").split(String.fromCharCode(92)).join("/"))
	const extractDir = mkdtempSync(join(tmpdir(), 'dsh-asar-'))
	try {
		asar.extractAll(asarPath, extractDir)
		let saved = 0
		for (const rel of ASAR_DELETE_PATHS) {
			const p = join(extractDir, ...rel.split('/'))
			if (!existsSync(p)) {
				continue
			}
			saved += dirBytes(p)
			rmSync(p, { recursive: true, force: true })
			console.log(`asar removed ${rel}`)
		}
		// Source maps inside node_modules.asar are never loaded at runtime (stage-2
		// measured 4.63 MB; xterm bundles dominate). Remove every *.map.
		for (const mapFile of listFiles(extractDir).filter((f) => f.endsWith('.map'))) {
			saved += statSync(mapFile).size
			rmSync(mapFile, { force: true })
		}
		// Drop non-win32 ripgrep bins if still inside asar (not only unpacked).
		const rgBin = join(extractDir, '@vscode', 'ripgrep', 'bin')
		if (existsSync(rgBin)) {
			for (const name of readdirSync(rgBin)) {
				if (name === 'win32-x64' || name === 'rg.exe') {
					continue
				}
				const p = join(rgBin, name)
				saved += dirBytes(p)
				rmSync(p, { recursive: true, force: true })
				console.log(`asar removed @vscode/ripgrep/bin/${name}`)
			}
		}
		// A packaged app that is currently mapped on Windows (EBUSY) cannot be removed/renamed, but its bytes can
		// be overwritten in place. Build the slim asar next to the extract dir, then copy its bytes over the target.
		let removeOk = true
		try { rmSync(asarPath, { force: true }) } catch (error) { removeOk = false; console.warn(`stage: node_modules.asar is locked (${error?.code ?? error}); overwriting in place`) }
		if (removeOk) {
			await asar.createPackageWithOptions(extractDir, asarPath, {
				unpack: `{${ASAR_UNPACK_GLOBS.join(',')}}`,
				dot: true,
			})
		} else {
			const tmpAsar = join(tmpdir(), `dsh-asar-out-${process.pid}-${Date.now()}.asar`)
			try {
				await asar.createPackageWithOptions(extractDir, tmpAsar, {
					unpack: `{${ASAR_UNPACK_GLOBS.join(',')}}`,
					dot: true,
				})
				const fd = openSync(asarPath, 'r+')
				try {
					const outBuf = readFileSync(tmpAsar)
					writeSync(fd, outBuf, 0, outBuf.length, 0)
					ftruncateSync(fd, outBuf.length)
				} finally { closeSync(fd) }
			} finally { rmSync(tmpAsar, { force: true }) }
		}
		const packState = asar.listPackage(asarPath, { isPack: true })
		// 1.151.1 stopped shipping node-pty native binaries as asar unpack entries; assert preservation of
		// whatever the original asar marked unpacked (native/worker) instead of a hard-coded 1.148 list.
		const unpackedSet = new Set(packState.filter((line) => line.startsWith('unpack : ')).map((line) => line.slice(9).split(String.fromCharCode(92)).join('/')))
		for (const rel of originalUnpack) {
			if (/node-pty|conpty/.test(rel) && !unpackedSet.has(rel)) throw new Error(`node_modules.asar lost unpack flag for ${rel} (asar repack must preserve native/worker unpacking)`)
		}
		const after = statSync(asarPath).size
		console.log(`node_modules.asar ${(before / 1e6).toFixed(1)} → ${(after / 1e6).toFixed(1)} MB (tree cut ~${(saved / 1e6).toFixed(1)} MB)`)
	} finally {
		rmSync(extractDir, { recursive: true, force: true })
	}
}

function listFiles(root) {
	const out = []
	const stack = [root]
	while (stack.length) {
		const cur = stack.pop()
		let entries
		try { entries = readdirSync(cur, { withFileTypes: true }) } catch { continue }
		for (const ent of entries) {
			const p = join(cur, ent.name)
			if (ent.isDirectory()) stack.push(p)
			else if (ent.isFile()) out.push(p)
		}
	}
	return out
}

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

function dirBytes(root) {
	if (!existsSync(root)) {
		return 0
	}
	const st = statSync(root)
	if (!st.isDirectory()) {
		return st.size
	}
	let total = 0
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
			if (ent.isDirectory()) {
				stack.push(p)
			} else if (ent.isFile()) {
				try {
					total += statSync(p).size
				} catch {
					/* ignore */
				}
			}
		}
	}
	return total
}
