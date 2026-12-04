import { copyFileSync, cpSync, existsSync, linkSync, mkdirSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { join, dirname, resolve } from 'node:path'
import { homedir } from 'node:os'

export const EXE_NAME = 'DeepSeek Harness.exe'

/** Root of every Electron file a runtime copy needs. `resources/` is deliberately excluded. */
export const RUNTIME_FILES = [
  EXE_NAME,
  'version',
  'ffmpeg.dll',
  'd3dcompiler_47.dll',
  'dxcompiler.dll',
  'dxil.dll',
  'vk_swiftshader.dll',
  'vulkan-1.dll',
  'icudtl.dat',
  'resources.pak',
  'chrome_100_percent.pak',
  'chrome_200_percent.pak',
  'snapshot_blob.bin',
  'v8_context_snapshot.bin',
  'vk_swiftshader_icd.json',
]

export function stateRoot() {
  return join(process.env.LOCALAPPDATA || join(homedir(), 'AppData', 'Local'), 'dsh-ide')
}

export function runtimeDir(version) {
  return join(stateRoot(), 'runtime', version)
}

function linkOrCopy(src, dst) {
  try {
    linkSync(src, dst)
    return 'hardlink'
  } catch {
    copyFileSync(src, dst)
    return 'copy'
  }
}

function makeJunction(target, linkPath) {
  try {
    execFileSync('cmd', ['/c', 'mklink', '/J', linkPath, target], { windowsHide: true, stdio: 'ignore' })
    return 'junction'
  } catch {
    cpSync(target, linkPath, { recursive: true })
    return 'copy'
  }
}

function isComplete(dir, root) {
  if (!existsSync(join(dir, EXE_NAME))) return false
  for (const name of RUNTIME_FILES) {
    const src = join(root, name)
    if (!existsSync(src)) continue
    const dst = join(dir, name)
    if (!existsSync(dst)) return false
    try {
      if (statSync(dst).size !== statSync(src).size) return false
    } catch {
      return false
    }
  }
  return existsSync(join(dir, 'locales'))
}

/**
 * Make a runtime copy for the given Electron version, reusing the existing one when it validates.
 * Same-volume files become hard links; a cross-volume target falls back to copying.
 */
export function ensureRuntime({ root, version }) {
  const dir = runtimeDir(version)
  const missing = !isComplete(dir, root)

  if (!missing) {
    return { dir, action: 'reuse' }
  }

  mkdirSync(dir, { recursive: true })
  const linked = []
  for (const name of RUNTIME_FILES) {
    const src = join(root, name)
    if (!existsSync(src)) continue
    const dst = join(dir, name)
    if (existsSync(dst) && statSync(dst).size === statSync(src).size) continue
    linked.push({ name, action: linkOrCopy(src, dst) })
  }

  let locales = 'existing'
  const srcLocales = join(root, 'locales')
  const dstLocales = join(dir, 'locales')
  if (existsSync(srcLocales) && !existsSync(dstLocales)) {
    locales = makeJunction(srcLocales, dstLocales)
  }

  writeFileSync(
    join(dir, 'adapter-state.json'),
    JSON.stringify({ version, sourceRoot: root, files: linked, locales, createdAt: new Date().toISOString() }, null, 2),
  )

  return { dir, action: 'created', linked, locales }
}

/** Point `<runtime>/resources/app` at the compiled application. */
export function ensureVSCodeApp(dir, appDir) {
  const resources = join(dir, 'resources')
  const appLink = join(resources, 'app')
  mkdirSync(resources, { recursive: true })

  if (existsSync(appLink)) {
    try {
      if (realpathSync(appLink) === realpathSync(resolve(appDir))) {
        return { path: appLink, action: 'existing' }
      }
    } catch {
      // fall through and replace
    }
    rmSync(appLink, { recursive: true, force: true })
  }

  return { path: appLink, action: makeJunction(resolve(appDir), appLink) }
}

/**
 * Binaries DSH already ships that the IDE can reuse instead of carrying its own copy.
 * Each entry maps a path under the DSH install root to a path under the IDE application.
 */
const BORROWED_BINARIES = [
  {
    name: 'ripgrep',
    from: ['resources', 'app.asar.unpacked', 'dsh', 'node_modules', '@vscode', 'ripgrep-win32-x64', 'bin', 'rg.exe'],
    to: ['node_modules', '@vscode', 'ripgrep-universal', 'bin', 'win32-x64', 'rg.exe'],
  },
  {
    name: 'node-pty:conpty',
    from: ['resources', 'app.asar.unpacked', 'dsh', 'node_modules', 'node-pty', 'prebuilds', 'win32-x64', 'conpty.node'],
    to: ['node_modules', 'node-pty', 'build', 'Release', 'conpty.node'],
    backup: true,
    env: 'DSH_IDE_DSH_NODE_PTY',
  },
  {
    name: 'node-pty:conpty-console-list',
    from: ['resources', 'app.asar.unpacked', 'dsh', 'node_modules', 'node-pty', 'prebuilds', 'win32-x64', 'conpty_console_list.node'],
    to: ['node_modules', 'node-pty', 'build', 'Release', 'conpty_console_list.node'],
    backup: true,
    env: 'DSH_IDE_DSH_NODE_PTY',
  },
]

function envEnabled(name) {
  if (!name) return true
  const value = process.env[name]
  return !(value === '0' || value === 'false' || value === 'off')
}

/**
 * Link them into the IDE application tree. A source the install does not have, or a
 * destination package the IDE does not have, is reported and skipped, never created.
 * Entries with `backup` keep the IDE's own binary as `<file>.native` before the first
 * replacement, so an environment toggle can restore it instead of needing a rebuild.
 */
export function borrowBinaries({ root, appDir }) {
  const results = []
  const appRoot = resolve(appDir)

  for (const item of BORROWED_BINARIES) {
    const src = join(root, ...item.from)
    const dst = join(appRoot, ...item.to)
    const backup = `${dst}.native`

    if (!envEnabled(item.env)) {
      if (item.backup && existsSync(backup)) {
        rmSync(dst, { force: true })
        copyFileSync(backup, dst)
        results.push({ name: item.name, action: 'restored', path: dst })
      } else {
        results.push({ name: item.name, action: 'disabled', path: dst })
      }
      continue
    }

    if (!existsSync(src)) {
      results.push({ name: item.name, action: 'missing-source', path: dst })
      continue
    }

    if (!existsSync(dirname(dst))) {
      results.push({ name: item.name, action: 'missing-target-package', path: dst })
      continue
    }

    if (existsSync(dst) && statSync(dst).size === statSync(src).size) {
      results.push({ name: item.name, action: 'present', path: dst, size: statSync(src).size })
      continue
    }

    if (item.backup && existsSync(dst) && !existsSync(backup)) copyFileSync(dst, backup)
    if (existsSync(dst)) rmSync(dst, { force: true })
    mkdirSync(dirname(dst), { recursive: true })
    results.push({ name: item.name, action: linkOrCopy(src, dst), path: dst, size: statSync(src).size })
  }

  return results
}
