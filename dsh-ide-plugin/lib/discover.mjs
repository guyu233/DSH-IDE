import { existsSync, readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { execFileSync } from 'node:child_process'
import { EXE_NAME } from './runtime.mjs'

const VERSION_FILE = 'version'

/** Walk up from any path until a directory looks like a DSH install root. */
export function findInstallRoot(startPath) {
  let dir = resolve(startPath)
  for (let depth = 0; depth < 6; depth += 1) {
    if (existsSync(join(dir, EXE_NAME)) && existsSync(join(dir, VERSION_FILE))) {
      return dir
    }
    const parent = dirname(dir)
    if (parent === dir) break
    dir = parent
  }
  return null
}

export function readElectronVersion(root) {
  return readFileSync(join(root, VERSION_FILE), 'utf8').trim().replace(/^v/, '')
}

function readAppPaths() {
  try {
    const output = execFileSync(
      'reg',
      ['query', 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\App Paths\\DeepSeek Harness.exe', '/ve'],
      { encoding: 'utf8', windowsHide: true, timeout: 4000 },
    )
    const match = output.match(/REG_SZ\s+(.+)/)
    if (!match) return null
    return match[1].trim().replace(/^"|"$/g, '')
  } catch {
    return null
  }
}

function readUninstallLocation() {
  try {
    const output = execFileSync(
      'reg',
      ['query', 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall', '/s', '/f', 'DeepSeek Harness'],
      { encoding: 'utf8', windowsHide: true, timeout: 6000 },
    )
    const location = output.match(/InstallLocation\s+REG_SZ\s+(.+)/)
    if (location) return location[1].trim()
    const icon = output.match(/DisplayIcon\s+REG_SZ\s+(.+)/)
    if (icon) {
      const text = icon[1].trim()
      const argument = text.lastIndexOf(',')
      const path = argument >= 0 && /^,\d+\s*$/.test(text.slice(argument)) ? text.slice(0, argument) : text
      return path.trim().replace(/^"|"$/g, '')
    }
  } catch {
    // registry lookup is best-effort
  }
  return null
}

/**
 * Probe for a DSH installation. Never assumes a fixed path:
 * environment -> own process location -> App Paths registry.
 */
export function discoverDsh() {
  const tried = []
  const candidates = [
    ['env:DSH_DESKTOP_PRIMARY_RUNTIME_DIR', process.env.DSH_DESKTOP_PRIMARY_RUNTIME_DIR],
    ['env:DSH_DESKTOP_DSH_DIR', process.env.DSH_DESKTOP_DSH_DIR],
    ['env:DSH_DESKTOP_PNPM_ENTRY', process.env.DSH_DESKTOP_PNPM_ENTRY],
    ['localPrograms', process.env.LOCALAPPDATA ? join(process.env.LOCALAPPDATA, 'Programs', 'DeepSeek Harness') : null],
    ['process.execPath', process.execPath],
  ]

  for (const [source, value] of candidates) {
    if (!value) continue
    tried.push({ source, value })
    const root = findInstallRoot(value)
    if (root) return { root, version: readElectronVersion(root), source, tried }
  }

  const registry = readAppPaths() ?? readUninstallLocation()
  if (registry) {
    tried.push({ source: 'registry', value: registry })
    const root = findInstallRoot(registry)
    if (root) return { root, version: readElectronVersion(root), source: 'registry', tried }
  }

  return { root: null, version: null, source: null, tried }
}
