#!/usr/bin/env node
/**
 * H6/H15 — prepack check for the native platform package: Node-API export presence
 * + CPU arch match (win32-x64). Run before packing.
 */
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const pkgDir = join(here, '..', 'packages', 'win32-x64-msvc')
const pkg = JSON.parse(readFileSync(join(pkgDir, 'package.json'), 'utf8'))
const nodeFile = join(pkgDir, 'dsh-ide-native.win32-x64-msvc.node')
if (!existsSync(nodeFile)) { console.error('prepack: missing platform .node'); process.exit(1) }
if (!pkg.os?.includes('win32') || !pkg.cpu?.includes('x64')) { console.error('prepack: platform metadata is not win32-x64'); process.exit(1) }
// Node-API export check: load the addon and confirm the napi export table.
const mod = { exports: {} }
try { process.dlopen(mod, nodeFile); if (typeof mod.exports.sampleProcesses !== 'function' || typeof mod.exports.discoverRegistry !== 'function') throw new Error('exports missing') }
catch (e) { console.error('prepack: Node-API export check failed: ' + e.message); process.exit(1) }
console.log('prepack: OK dsh-ide-native-win32-x64-msvc (Node-API exports + win32-x64)')
