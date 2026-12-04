import { readdirSync, statSync, copyFileSync, mkdirSync, existsSync, readFileSync, writeFileSync } from 'fs'
import { join, dirname, extname, relative } from 'path'

let ROOT = 'D:/DSH-IDE'
let SRC = join(ROOT, 'src/vs')
let OUT = join(ROOT, 'out')
let OUT_VS = join(OUT, 'vs')

const changes = []
function log(msg) {
  changes.push(msg)
}

export function fixOut({ appDir } = {}) {
  if (appDir) {
    ROOT = appDir
    SRC = join(ROOT, 'src/vs')
    OUT = join(ROOT, 'out')
    OUT_VS = join(OUT, 'vs')
  }
  changes.length = 0

function read(p) {
  return readFileSync(p, 'utf8')
}
function write(p, s) {
  mkdirSync(dirname(p), { recursive: true })
  writeFileSync(p, s)
}

// ---------------------------------------------------------------- 1. aggregate css
function generateAggregateCss() {
  const outCss = []
  ;(function walk(dir) {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, entry.name)
      if (entry.isDirectory()) walk(full)
      else if (entry.name.endsWith('.css')) outCss.push(full)
    }
  })(OUT_VS)
  const target = join(OUT_VS, 'workbench/workbench.desktop.main.css')
  // The production bundler emits one complete CSS bundle at this path.
  // Preserve it; the @import aggregate below is only for a transpiled tree.
  if (existsSync(target) && statSync(target).size > 0 && !read(target).startsWith('@import url(')) return
  const base = join(OUT_VS, 'workbench')
  const rel = outCss
    .filter((p) => p !== target)
    .map((p) => {
      const r = relative(base, p).replace(/\\/g, '/')
      return r.startsWith('..') ? r : './' + r
    })
    .sort()
  const content = rel.map((p) => `@import url('${p}');`).join('\n') + '\n'
  const exists = existsSync(target)
  if (exists && read(target) === content) return
  write(target, content)
  log(`aggregate css: ${rel.length} imports`)
}

// ---------------------------------------------------------------- 2. strip css imports in js
function stripCssImports() {
  let files = 0
  let imports = 0
  const pattern =
    /^\s*(?:import|export)\s+[^;]*?from\s*['"][^'"]+\.css['"]\s*;?\s*$|^\s*import\s*['"][^'"]+\.css['"]\s*;?\s*$/gm
  ;(function walk(dir) {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, entry.name)
      if (entry.isDirectory()) walk(full)
      else if (entry.name.endsWith('.js')) {
        const text = read(full)
        if (!text.includes('.css')) continue
        const next = text.replace(pattern, '')
        if (next !== text) {
          write(full, next)
          files++
          imports += (text.match(pattern) || []).length
        }
      }
    }
  })(OUT_VS)
  if (files) log(`stripped css imports: ${imports} in ${files} files`)
}

// ---------------------------------------------------------------- 3. copy static assets
function copyAssets() {
  const wanted = new Set(['.ttf', '.woff', '.woff2', '.svg', '.png', '.gif', '.jpg', '.jpeg', '.json', '.html'])
  let copied = 0
  ;(function walk(dir) {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, entry.name)
      if (entry.isDirectory()) {
        walk(full)
        continue
      }
      const ext = extname(entry.name).toLowerCase()
      if (!wanted.has(ext)) continue
      const rel = full.slice(SRC.length + 1)
      const target = join(OUT_VS, rel)
      if (existsSync(target) && statSync(target).size === statSync(full).size) continue
      mkdirSync(dirname(target), { recursive: true })
      copyFileSync(full, target)
      copied++
    }
  })(SRC)
  if (copied) log(`copied assets: ${copied}`)
}

// ---------------------------------------------------------------- 4. stub modules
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

function writeStubs() {
  for (const [rel, content] of STUBS) {
    const target = join(OUT_VS, rel)
    if (existsSync(target) && read(target).includes('stub:')) continue
    write(target, content)
    log(`stub module: ${rel}`)
  }
}

// ---------------------------------------------------------------- 5. missing exports
function ensureExport(relPath, marker, snippet, position = 'end') {
  const target = join(OUT_VS, relPath)
  if (!existsSync(target)) return
  const text = read(target)
  if (text.includes(marker)) return
  write(target, position === 'end' ? text + '\n' + snippet + '\n' : text.replace(marker, snippet + marker))
  log(`export fix: ${relPath}`)
}

function fixMissingExports() {
  ensureExport(
    'vs/platform/mcp/common/mcpManagement.js',
    'export function normalizeMcpGalleryUrl',
    `export function normalizeMcpGalleryUrl(value) { return value; }
export function getConfiguredCustomMcpGalleryUrl() { return undefined; }
export function isProductMcpGalleryEnabled() { return false; }`
  )
  ensureExport(
    'vs/platform/mcp/common/mcpGalleryService.js',
    'class McpGalleryInvalidCursorError',
    `export class McpGalleryInvalidCursorError extends Error {
	constructor(message) { super(message); this.name = 'McpGalleryInvalidCursorError'; }
}`
  )
  ensureExport(
    'vs/platform/chatContracts/common/terminalConstants.js',
    'AGENT_HOST_TERMINAL_TRIMMED_CONTENT_LENGTH',
    `export const AGENT_HOST_TERMINAL_TRIMMED_CONTENT_LENGTH = 20000;`
  )
  ensureExport(
    'vs/platform/customizationMarketplace/common/mcpGalleryMarketplaceProvider.js',
    'normalizeMcpGalleryUrl',
    `export { normalizeMcpGalleryUrl } from '../../mcp/common/mcpManagement.js';`
  )
}

// ---------------------------------------------------------------- 6. policy downgrade (the black screen / empty Explorer root cause)
function downgradePolicy() {
  // Runtime loads the bundled workbench, not the unbundled electron-browser module.
  const targets = [
    join(OUT_VS, 'workbench/workbench.desktop.main.js'),
    join(OUT_VS, 'workbench/electron-browser/desktop.main.js'),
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
        log(`policy: channel disabled (${relative(OUT, desktopMain)})`)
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
        log(`policy: managed settings detached (${relative(OUT, desktopMain)})`)
      }
    }

    if (changed) write(desktopMain, text)
  }

  const managedOld =
    "const { createWatcher } = this.watcherFactory ? { createWatcher: this.watcherFactory } : await import('@vscode/policy-watcher');"
  const managed = join(OUT_VS, 'platform/policy/node/nativeManagedSettingsService.js')
  if (existsSync(managed)) {
    const text2 = read(managed)
    if (text2.includes(managedOld)) {
      write(
        managed,
        text2.replace(
          managedOld,
          "const { createWatcher } = this.watcherFactory ? { createWatcher: this.watcherFactory } : await import('@vscode/policy-watcher').catch(() => ({ createWatcher: () => ({ dispose() { } }) }));"
        )
      )
      log('policy: watcher import fallback')
    }
  }
}

// ---------------------------------------------------------------- 7. nls messages stub
function ensureNls() {
  const target = join(OUT, 'nls.messages.json')
  if (!existsSync(target)) {
    write(target, '{}')
    log('nls.messages.json stub')
  }
}

  generateAggregateCss()
  stripCssImports()
  copyAssets()
  writeStubs()
  fixMissingExports()
  downgradePolicy()
  ensureNls()

  return changes
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/').split('/').pop())) {
  const list = fixOut({ appDir: process.argv[2] })
  console.log(list.length ? list.join('\n') : 'out is already up to date')
}
