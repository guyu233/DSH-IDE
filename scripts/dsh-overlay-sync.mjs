#!/usr/bin/env node
/**
 * dsh-overlay-sync.mjs — OV-1 single entry for DSH client overlay edits:
 * runs gen-client-overlays.mjs then sync-client-overlays.mjs.
 *
 * Usage: node scripts/dsh-overlay-sync.mjs [--check]
 */
import { spawnSync } from 'node:child_process'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

export const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..')
const check = process.argv.includes('--check')

function run(script, args) {
  const result = spawnSync(process.execPath, [join(repoRoot, 'scripts', script), ...args], { stdio: 'inherit' })
  if (result.status !== 0) {
    console.error(`dsh-overlay-sync: ${script} failed (exit ${result.status ?? 'signal'}); stopping`)
    process.exit(result.status ?? 1)
  }
}

run('gen-client-overlays.mjs', check ? ['--check'] : [])
run('sync-client-overlays.mjs', check ? ['--check'] : [])
if (check) run('dsh-client-delta.mjs', ['--check'])
console.log(`dsh-overlay-sync: OK${check ? ' (check)' : ' (gen → sync)'}`)
