import { spawn } from 'node:child_process'
import { readdirSync, statSync, copyFileSync, mkdirSync, existsSync, readFileSync, writeFileSync } from 'fs'
import { join, dirname, extname, relative } from 'path'
import { fileURLToPath } from 'node:url'

const DEFAULT_APP_DIR = 'D:/DSH-IDE'
/** Written after a successful fixOut; cold relaunch skips the tree walk when still valid. */
const OUT_STAMP = '.dsh-ide-out-stamp.json'

/** Paths under a compiled IDE application tree. */
function resolvePaths(appDir) {
	const root = appDir || DEFAULT_APP_DIR
	const src = join(root, 'src/vs')
	const out = join(root, 'out')
	return { root, src, out, outVs: join(out, 'vs') }
}

function mainBundleStats(outVs) {
	const target = join(outVs, 'workbench/workbench.desktop.main.js')
	if (!existsSync(target)) return null
	try {
		const info = statSync(target)
		return { size: info.size, mtimeMs: info.mtimeMs }
	} catch {
		return null
	}
}

function readOutStamp(out) {
	try {
		return JSON.parse(readFileSync(join(out, OUT_STAMP), 'utf8'))
	} catch {
		return null
	}
}

function writeOutStamp(out, stats) {
	write(join(out, OUT_STAMP), `${JSON.stringify({ version: 1, ...stats, at: new Date().toISOString() }, null, 2)}\n`)
}

/** True when prior fixOut stamp still matches the bundled workbench. */
function outStampFresh(paths) {
	const stats = mainBundleStats(paths.outVs)
	if (!stats) return false
	const stamp = readOutStamp(paths.out)
	return !!stamp && stamp.size === stats.size && stamp.mtimeMs === stats.mtimeMs
}

function read(p) {
	return readFileSync(p, 'utf8')
}

function write(p, s) {
	mkdirSync(dirname(p), { recursive: true })
	writeFileSync(p, s)
}

function walkDir(dir, onFile) {
	for (const entry of readdirSync(dir, { withFileTypes: true })) {
		const full = join(dir, entry.name)
		if (entry.isDirectory()) walkDir(full, onFile)
		else onFile(full, entry.name)
	}
}

// ---------------------------------------------------------------- stubs (immutable)
const STUBS = [
	[
		'vs/platform/theme/common/iconReplacement.js',
		`/* stub: DSH removed icon replacement support */
export function registerIconReplacement() { return { dispose() { } }; }
export const iconReplacementRegistry = { registerIconReplacement() { } };
`,
	],
	[
		'vs/platform/agentHost/common/agentHostUri.js',
		`/* stub: agent host support removed from this fork */
export const AGENT_HOST_SCHEME = 'agent-host';
export function toAgentHostUri(uri) { return uri; }
export function isAgentHostUri(uri) { return false; }
`,
	],
	[
		'vs/workbench/api/common/extHostRemoteAgentHosts.js',
		`/* stub: remote agent hosts removed from this fork */
export class ExtHostRemoteAgentHosts {
	registerRemoteAgentHost() { return Promise.reject(new Error('remote agent hosts are not supported')); }
	unregisterRemoteAgentHost() { }
	getRemoteAgentHosts() { return []; }
}
`,
	],
	[
		'vs/workbench/api/browser/mainThreadRemoteAgentHosts.js',
		`/* stub: remote agent hosts removed from this fork */
export function registerMainThreadRemoteAgentHosts() { }
`,
	],
]

function copyAssets({ src, outVs }, log) {
	const wanted = new Set(['.ttf', '.woff', '.woff2', '.svg', '.png', '.gif', '.jpg', '.jpeg', '.json', '.html'])
	let copied = 0
	walkDir(src, (full) => {
		const ext = extname(full).toLowerCase()
		if (!wanted.has(ext)) return
		const rel = full.slice(src.length + 1)
		const target = join(outVs, rel)
		if (existsSync(target) && statSync(target).size === statSync(full).size) return
		mkdirSync(dirname(target), { recursive: true })
		copyFileSync(full, target)
		copied++
	})
	if (copied) log(`copied assets: ${copied}`)
}

function writeStubs({ outVs }, log) {
	for (const [rel, content] of STUBS) {
		const target = join(outVs, rel)
		if (existsSync(target) && read(target).includes('stub:')) continue
		write(target, content)
		log(`stub module: ${rel}`)
	}
}

function ensureExport(outVs, relPath, marker, snippet, position = 'end', log) {
	const target = join(outVs, relPath)
	if (!existsSync(target)) return
	const text = read(target)
	if (text.includes(marker)) return
	write(target, position === 'end' ? text + '\n' + snippet + '\n' : text.replace(marker, snippet + marker))
	log(`export fix: ${relPath}`)
}

function fixMissingExports({ outVs }, log) {
	ensureExport(
		outVs,
		'vs/platform/mcp/common/mcpManagement.js',
		'export function normalizeMcpGalleryUrl',
		`export function normalizeMcpGalleryUrl(value) { return value; }
export function getConfiguredCustomMcpGalleryUrl() { return undefined; }
export function isProductMcpGalleryEnabled() { return false; }`,
		'end',
		log,
	)
	ensureExport(
		outVs,
		'vs/platform/mcp/common/mcpGalleryService.js',
		'class McpGalleryInvalidCursorError',
		`export class McpGalleryInvalidCursorError extends Error {
	constructor(message) { super(message); this.name = 'McpGalleryInvalidCursorError'; }
}`,
		'end',
		log,
	)
	ensureExport(
		outVs,
		'vs/platform/chatContracts/common/terminalConstants.js',
		'AGENT_HOST_TERMINAL_TRIMMED_CONTENT_LENGTH',
		`export const AGENT_HOST_TERMINAL_TRIMMED_CONTENT_LENGTH = 20000;`,
		'end',
		log,
	)
	ensureExport(
		outVs,
		'vs/platform/customizationMarketplace/common/mcpGalleryMarketplaceProvider.js',
		'normalizeMcpGalleryUrl',
		`export { normalizeMcpGalleryUrl } from '../../mcp/common/mcpManagement.js';`,
		'end',
		log,
	)
}

function downgradePolicy({ out, outVs }, log) {
	// Runtime loads the bundled workbench, not the unbundled electron-browser module.
	const targets = [
		join(outVs, 'workbench/workbench.desktop.main.js'),
		join(outVs, 'workbench/electron-browser/desktop.main.js'),
	]

	for (const desktopMain of targets) {
		if (!existsSync(desktopMain)) continue
		let text = read(desktopMain)
		let changed = false

		const channelPatterns = [
			[
				'const policyChannel = this.configuration.policiesData ? this._register(new PolicyChannelClient(this.configuration.policiesData, mainProcessService.getChannel("policy"))) : void 0;',
				'const policyChannel = void 0; // host does not expose the policy channel',
			],
			[
				"const policyChannel = this.configuration.policiesData ? this._register(new PolicyChannelClient(this.configuration.policiesData, mainProcessService.getChannel('policy'))) : undefined;",
				'const policyChannel = undefined; // host does not expose the policy channel',
			],
		]
		for (const [from, to] of channelPatterns) {
			if (text.includes(from)) {
				text = text.replace(from, to)
				changed = true
				log(`policy: channel disabled (${relative(out, desktopMain)})`)
			}
		}

		const detachPatterns = [
			[
				'const nativeManagedSettings = this._register(new NativeManagedSettingsChannelClient(mainProcessService.getChannel("nativeManagedSettings"), logService));\n    serviceCollection.set(INativeManagedSettingsService, nativeManagedSettings);\n    const fileManagedSettings = this._register(new FileManagedSettingsChannelClient(mainProcessService.getChannel("fileManagedSettings")));\n    serviceCollection.set(IFileManagedSettingsService, fileManagedSettings);\n    const accountPolicy = this._register(new AccountPolicyService(logService, defaultAccountService, policyChannel, nativeManagedSettings, fileManagedSettings));',
				'const nativeManagedSettings = {\n      _serviceBrand: void 0,\n      managedSettings: {},\n      onDidChangeManagedSettings: Event2.None,\n      initialize: async () => ({}),\n      updatePolicyDefinitions: async () => ({})\n    };\n    serviceCollection.set(INativeManagedSettingsService, nativeManagedSettings);\n    const fileManagedSettings = {\n      _serviceBrand: void 0,\n      managedSettings: {},\n      rawManagedSettings: {},\n      onDidChangeManagedSettings: Event2.None,\n      onDidChangeRawManagedSettings: Event2.None,\n      initialize: async () => ({})\n    };\n    serviceCollection.set(IFileManagedSettingsService, fileManagedSettings);\n    const accountPolicy = this._register(new AccountPolicyService(logService, defaultAccountService, policyChannel, nativeManagedSettings, fileManagedSettings)); // managed-settings channels are not served by this host',
			],
		]
		for (const [from, to] of detachPatterns) {
			if (text.includes(from)) {
				text = text.replace(from, to)
				changed = true
				log(`policy: managed settings detached (${relative(out, desktopMain)})`)
			}
		}

		if (changed) write(desktopMain, text)
	}

	const managedOld =
		"const { createWatcher } = this.watcherFactory ? { createWatcher: this.watcherFactory } : await import('@vscode/policy-watcher');"
	const managed = join(outVs, 'platform/policy/node/nativeManagedSettingsService.js')
	if (existsSync(managed)) {
		const text2 = read(managed)
		if (text2.includes(managedOld)) {
			write(
				managed,
				text2.replace(
					managedOld,
					"const { createWatcher } = this.watcherFactory ? { createWatcher: this.watcherFactory } : await import('@vscode/policy-watcher').catch(() => ({ createWatcher: () => ({ dispose() { } }) }));",
				),
			)
			log('policy: watcher import fallback')
		}
	}
}

function ensureNls({ out }, log) {
	const target = join(out, 'nls.messages.json')
	if (!existsSync(target)) {
		write(target, '{}')
		log('nls.messages.json stub')
	}
}

/**
 * Patch a compiled IDE `out/` tree so it runs under the DSH Electron host.
 * All filesystem roots come from `appDir` (no module-level mutable paths).
 * Skips the walk when `.dsh-ide-out-stamp.json` still matches the main bundle.
 */
export function fixOut({ appDir } = {}) {
	const paths = resolvePaths(appDir)
	if (outStampFresh(paths)) {
		return []
	}

	const changes = []
	const log = (msg) => changes.push(msg)

	copyAssets(paths, log)
	writeStubs(paths, log)
	fixMissingExports(paths, log)
	downgradePolicy(paths, log)
	ensureNls(paths, log)

	const stats = mainBundleStats(paths.outVs)
	if (stats) writeOutStamp(paths.out, stats)

	return changes
}

/**
 * Run `fixOut` in a child process so the Host event loop stays responsive
 * (door hello/render/ws must not block behind a multi-minute out/ walk).
 */
export function fixOutInChild({ appDir } = {}) {
	const paths = resolvePaths(appDir)
	if (outStampFresh(paths)) {
		return Promise.resolve([])
	}
	const script = fileURLToPath(import.meta.url)
	const args = appDir ? [script, appDir] : [script]
	return new Promise((resolvePromise, reject) => {
		const child = spawn(process.execPath, args, {
			stdio: ['ignore', 'pipe', 'pipe'],
			windowsHide: true,
		})
		let output = ''
		child.stdout.on('data', (chunk) => { output += chunk })
		child.stderr.on('data', (chunk) => { output += chunk })
		child.on('error', reject)
		child.on('exit', (code) => {
			if (code === 0) {
				const lines = output.trim() ? output.trim().split(/\r?\n/) : []
				resolvePromise(lines[0] === 'out is already up to date' ? [] : lines)
				return
			}
			reject(new Error(`fixOut child exited ${code}: ${output.slice(0, 500)}`))
		})
	})
}

const isMain = process.argv[1]
	&& fileURLToPath(import.meta.url).replace(/\\/g, '/').endsWith(String(process.argv[1]).replace(/\\/g, '/').split(/[/\\]/).pop())

if (isMain) {
	const list = fixOut({ appDir: process.argv[2] })
	console.log(list.length ? list.join('\n') : 'out is already up to date')
}
