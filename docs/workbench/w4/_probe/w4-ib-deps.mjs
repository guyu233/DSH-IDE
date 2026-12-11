// W4-INSPECT-B case: dependency-interaction
// Physical paths, versions, instanceof cross-copy risk, dsh.client.inject presence, peer resolution.
// Reads real Desktop install and real ~/.dsh profile (READ ONLY).
import { createRequire } from 'node:module'
import { existsSync, readFileSync, realpathSync, statSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { pathToFileURL } from 'node:url'

const PLUGIN = 'D:/DSH-IDE/dsh-ide-plugin'
const requireFromPlugin = createRequire(join(PLUGIN, 'package.json'))
const pkg = JSON.parse(readFileSync(join(PLUGIN, 'package.json'), 'utf8'))
const LOCALAPPDATA = process.env.LOCALAPPDATA
const DESKTOP = join(LOCALAPPDATA, 'Programs', 'DeepSeek Harness')
const DSH_HOME_REAL = join(process.env.USERPROFILE, '.dsh')
const PROFILE = join(DSH_HOME_REAL, 'profiles', 'desktop')

function pkgVersion(dir) {
  try { return JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')).version ?? '?' } catch { return '?' }
}
function resolvedPath(from, spec) {
  try { return requireFromPlugin.resolve(spec, { paths: [from] }) } catch (e) { return `ERR:${e.code}` }
}
function physical(path) {
  try { return realpathSync(path) } catch { return path }
}

console.log('=== VERSION MATRIX ===')
console.log('DECLARED.peerDependencies=' + JSON.stringify(pkg.peerDependencies))
console.log('DECLARED.engines=' + JSON.stringify(pkg.engines))
console.log('RUNTIME_HOST=0.2.3-alpha.4 (per task brief)')
for (const name of Object.keys(pkg.peerDependencies)) {
  const spec = resolvedPath(PLUGIN, name)
  const dir = spec.endsWith('package.json') ? dirname(spec) : (spec.includes('index') ? dirname(spec) : spec)
  const localDir = join(PLUGIN, 'node_modules', ...name.split('/'))
  const shim = JSON.parse(readFileSync(join(localDir, 'package.json'), 'utf8'))
  console.log(`PEER ${name}: declared=${pkg.peerDependencies[name]} localDir=${localDir} version=${shim.version} shim=${shim.dshIdePeerShim === true} resolve=${spec}`)
  if (spec.startsWith('file:///')) {
    const u = new URL(spec)
    const asarPath = u.pathname.replace(/^\/([A-Za-z]:)/, '$1').replace(/%20/g, ' ')
    console.log(`  DESKTOP_TARGET=${asarPath}`)
  }
}

console.log('=== SCHEMASTERY PHYSICAL COPIES ===')
const schemPluginShim = join(PLUGIN, 'node_modules', '@deepseek-ai', 'schemastery')
const schemProfile = join(PROFILE, 'node_modules', '@deepseek-ai', 'schemastery')
const schemAsar = join(DESKTOP, 'resources', 'app.asar', 'dsh', 'node_modules', '@deepseek-ai', 'schemastery')
for (const [label, dir] of [['plugin-shim', schemPluginShim], ['profile-real', schemProfile], ['desktop-asar', schemAsar]]) {
  const exists = existsSync(join(dir, 'package.json'))
  console.log(`COPY ${label}: dir=${dir} pkgJsonExists=${exists} version=${pkgVersion(dir)} realpath=${physical(dir)}`)
}
// shim target
const shimIndex = readFileSync(join(schemPluginShim, 'index.js'), 'utf8')
const targetURL = shimIndex.match(/from\s+"(file:\/\/[^"]+)"/)?.[1]
console.log('SHIM_TARGET_URL=' + targetURL)
console.log('SHIM_TARGET_REAL=' + (targetURL ? physical(new URL(targetURL).pathname.replace(/^\/([A-Za-z]:)/, '$1').replace(/%20/g, ' ')) : 'n/a'))

// instanceof cross-copy test: import from profile real copy vs plugin shim (which re-exports asar).
// Plain Node cannot read app.asar, so shim import fails here — but profile copy is a real dir.
const profileEntry = join(schemProfile, 'lib', 'index.mjs')
console.log('PROFILE_ENTRY_EXISTS=' + existsSync(profileEntry))
try {
  const profileMod = await import(pathToFileURL(profileEntry).href)
  const A = profileMod.default ?? profileMod
  // Independent evaluation of the SAME physical file (cache-busting query) models
  // two distinct module instances, exactly as two physical copies would.
  const second = await import(`${pathToFileURL(profileEntry).href}?ib=2`)
  const B = second.default ?? second
  const schemaA = A.object({ x: A.string() })
  const schemaB = B.object({ x: B.string() })
  console.log('DUP_MODULE_classIdentity_equal=' + (A === B))
  console.log('DUP_MODULE_z_objectIdentity_equal=' + (A.object === B.object))
  console.log('DUP_MODULE_schemaA_instanceof_B=' + (schemaA instanceof B))
  console.log('DUP_MODULE_schemaB_instanceof_A=' + (schemaB instanceof A))
  console.log('DUP_MODULE_schemaA_instanceof_A=' + (schemaA instanceof A))
  console.log('DUP_MODULE_schemaB_instanceof_B=' + (schemaB instanceof B))
  console.log('DUP_MODULE_globalKeys=' + JSON.stringify(Object.getOwnPropertyNames(globalThis).filter(k => k.startsWith('__schemastery'))))
  // Host config.mjs schema (from A) validated by a Host worker that loaded B.
  // Cordis schemastery consumers typically do `instanceof Schema` before `.parse`.
  const looksLikeSchema = (s, SchemaClass) => s instanceof SchemaClass
  console.log('HOST_RECOGNITION_A_schema_by_B=' + looksLikeSchema(schemaA, B))
  console.log('HOST_RECOGNITION_B_schema_by_A=' + looksLikeSchema(schemaB, A))
} catch (e) {
  console.log('PROFILE_IMPORT_ERR=' + e.code + ' ' + String(e.message).slice(0, 200))
}

console.log('=== dsh.client.inject PRESENCE ===')
for (const name of pkg.dsh.client.inject) {
  const local = join(PLUGIN, 'node_modules', ...name.split('/'))
  const prof = join(PROFILE, 'node_modules', ...name.split('/'))
  const asar = join(DESKTOP, 'resources', 'app.asar', 'dsh', 'node_modules', ...name.split('/'))
  console.log(`INJECT ${name}: local=${existsSync(join(local, 'package.json'))} profile=${existsSync(join(prof, 'package.json'))} asarPkg=${existsSync(join(asar, 'package.json'))}`)
}

console.log('=== PEER RESOLUTION PATHS ===')
console.log('NODE_VERSION=' + process.version)
console.log('NODE_LINKER=hoisted autoInstallPeers=false (per brief)')
const dshSub = resolvedPath(PLUGIN, '@deepseek-ai/dsh-subprocess')
const dshTools = resolvedPath(PLUGIN, '@deepseek-ai/dsh-tools')
const schem = resolvedPath(PLUGIN, '@deepseek-ai/schemastery')
console.log('RESOLVE dsh-subprocess=' + dshSub)
console.log('RESOLVE dsh-tools=' + dshTools)
console.log('RESOLVE schemastery=' + schem)
console.log('RESOLVE FROM PROFILE dsh-subprocess=' + resolvedPath(PROFILE, '@deepseek-ai/dsh-subprocess'))
console.log('RESOLVE FROM PROFILE schemastery=' + resolvedPath(PROFILE, '@deepseek-ai/schemastery'))

console.log('=== FILE SIZE / MTIME EVIDENCE ===')
for (const [label, p] of [
  ['plugin-schemastery-index', join(schemPluginShim, 'index.js')],
  ['profile-schemastery-mjs', join(schemProfile, 'lib', 'index.mjs')],
  ['profile-schemastery-cjs', join(schemProfile, 'lib', 'index.cjs')],
]) {
  if (existsSync(p)) { const s = statSync(p); console.log(`FILE ${label}: bytes=${s.size} mtime=${s.mtime.toISOString()} sha256len=n/a path=${p}`) }
}
