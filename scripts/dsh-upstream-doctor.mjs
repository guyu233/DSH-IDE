#!/usr/bin/env node
/**
 * dsh-upstream-doctor.mjs — diagnostics for overlay state, caches, drift, budget.
 */
import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { repoRoot } from './dsh-upstream-materialize.mjs'

const lock = JSON.parse(fs.readFileSync(path.join(repoRoot, 'dsh/upstream.lock.json'), 'utf8'))
const overlay = path.join(repoRoot, lock.overlay || 'dsh/workbench-overlays')
const manifest = JSON.parse(fs.readFileSync(path.join(overlay, 'manifest.json'), 'utf8'))
const cache = path.join(repoRoot, lock.workbench.cache)
const prune = fs.readFileSync(path.join(overlay, manifest.pruneFile || 'prune.globs'), 'utf8').split(/\r?\n/).filter((l) => l.trim() && !l.startsWith('#')).length
const status = []
if (!fs.existsSync(cache)) status.push('MISSING upstream cache: ' + lock.workbench.cache)
else status.push('upstream cache OK: ' + lock.workbench.cache)
// check git tracked workbench sources vs generated expectation (presence only)
let tracked = 0
try { tracked = execFileSync('git', ['-C', repoRoot, 'ls-files', '-z', '--', 'packages/workbench'], { maxBuffer: 1024 * 1024 * 512 }).toString('utf8').split('\0').filter(Boolean).length } catch {}
const patches = manifest.patches.length
const chat = manifest.patches.filter((p) => p.target.includes('/contrib/chat/')).length
const budget = manifest.budget || { maxPatchedFiles: 40, maxChatPatches: 0 }
const transforms = (manifest.transforms || []).reduce((n, t) => n + (t.targets || []).length, 0)
console.log(JSON.stringify({ lock: lock.workbench.tag, dshClient: lock.dshClient && lock.dshClient.tag, cache, trackedWorkbenchFiles: tracked, patchFiles: patches, chatPatches: chat, transforms, forks: (manifest.forks || []).length, pruneGlobs: prune, budget, exitTarget: budget.exitTarget || { maxPatchedFiles: 40, maxChatPatches: 0 }, withinBudget: patches <= budget.maxPatchedFiles && chat <= budget.maxChatPatches, atExitTarget: patches <= (budget.exitTarget?.maxPatchedFiles ?? 40) && chat <= (budget.exitTarget?.maxChatPatches ?? 0), status }, null, 2))
