#!/usr/bin/env node
/**
 * dsh-upstream-materialize.mjs — regenerate packages/workbench from the read-only
 * upstream cache plus dsh/workbench-overlays (prune -> new-files/fork -> transforms -> patches).
 *
 * Usage:
 *   node scripts/dsh-upstream-materialize.mjs [--out <dir>] [--tag <tag>]
 */
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { fileURLToPath, pathToFileURL } from 'node:url'

export const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const DIRS = ['src', 'build', 'extensions', 'resources', 'test']

function parseArgs(argv) {
  const out = { out: path.join(repoRoot, 'packages', 'workbench'), tag: null }
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--out') out.out = path.resolve(repoRoot, argv[++i])
    else if (argv[i] === '--tag') out.tag = argv[++i]
  }
  return out
}

function norm(buf) {
  if (buf.includes(0)) return buf
  let s = buf.toString('utf8')
  if (s.charCodeAt(0) === 0xFEFF) s = s.slice(1)
  return Buffer.from(s.replace(/\r\n/g, '\n'), 'utf8')
}

function listFiles(root, rel) {
  const full = path.join(root, rel)
  const acc = []
  if (!fs.existsSync(full)) return acc
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name)
      if (e.isDirectory()) walk(p)
      else if (e.isFile()) acc.push(path.relative(root, p).replace(/\\/g, '/'))
    }
  }
  walk(full)
  return acc
}

export function loadLock(root = repoRoot) {
  const p = path.join(root, 'dsh', 'upstream.lock.json')
  return JSON.parse(fs.readFileSync(p, 'utf8'))
}

export function loadPrune(root, relFile = 'prune.globs') {
  const lines = fs.readFileSync(path.join(root, relFile), 'utf8').split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith('#'))
  const exact = new Set(lines.filter((l) => !l.endsWith('/**')))
  const dirs = lines.filter((l) => l.endsWith('/**')).map((l) => l.slice(0, -3))
  const isPruned = (rel) => exact.has(rel) || dirs.some((d) => rel === d || rel.startsWith(d + '/'))
  return { lines, exact, dirs, isPruned }
}

export async function materialize({ out, tag } = {}) {
  out = out || path.join(repoRoot, 'packages', 'workbench')
  const lock = loadLock()
  const overlay = path.join(repoRoot, lock.overlay || 'dsh/workbench-overlays')
  const upTag = tag || lock.workbench.tag
  const up = path.join(repoRoot, '.build', 'vscode-upstream', upTag)
  if (!fs.existsSync(up)) throw new Error('upstream cache missing: ' + up)
  const manifest = JSON.parse(fs.readFileSync(path.join(overlay, 'manifest.json'), 'utf8'))
  const prune = loadPrune(overlay, manifest.pruneFile || 'prune.globs')
  const keepFile = path.join(overlay, 'keep.globs')
  const keep = new Set(fs.existsSync(keepFile) ? fs.readFileSync(keepFile, 'utf8').split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith('#')) : [])
  const isPruned = (rel) => !keep.has(rel) && prune.isPruned(rel)
  const stats = { upstream: 0, pruned: 0, patches: 0, patchFailures: [], newFiles: 0, skipped: 0, deletedStale: 0 }
  // Every file the overlay declares, so the cleanup pass can remove stale files left
  // by an earlier materialization (prune additions, dropped patches, renames).
  const produced = new Set()

  fs.mkdirSync(out, { recursive: true })
  // 1. copy upstream dirs minus prune and minus patched targets (patched targets get overwritten)
  const patched = new Set(manifest.patches.map((p) => p.target))
  for (const dir of DIRS) {
    for (const rel of listFiles(up, dir)) {
      if (isPruned(rel)) { stats.pruned++; continue }
      // Copy upstream to the generated tree. Text files are written with LF only, matching the
      // git index representation (upstream caches may be CRLF on Windows; gates hash LF blobs).
      const dst = path.join(out, rel)
      fs.mkdirSync(path.dirname(dst), { recursive: true })
      const bytes = fs.readFileSync(path.join(up, rel))
      if (!bytes.includes(0)) {
        const text = bytes.toString('utf8').replace(/\r\n/g, '\n')
        fs.writeFileSync(dst, text, 'utf8')
      } else {
        fs.writeFileSync(dst, bytes)
      }
      stats.upstream++
      produced.add(rel)
    }
  }
  // 2. overlay new-files (byte copy)
  const nfRoot = path.join(overlay, 'new-files')
  if (fs.existsSync(nfRoot)) {
    for (const rel of listFiles(nfRoot, '')) {
      const dst = path.join(out, rel)
      fs.mkdirSync(path.dirname(dst), { recursive: true })
      fs.copyFileSync(path.join(nfRoot, rel), dst)
      stats.newFiles++
      produced.add(rel)
    }
  }
  // 2b. whole-file forks (binary assets and any file replaced entirely)
  const forkRoot = path.join(overlay, 'fork')
  if (fs.existsSync(forkRoot)) {
    for (const rel of listFiles(forkRoot, '')) {
      const dst = path.join(out, rel)
      fs.mkdirSync(path.dirname(dst), { recursive: true })
      fs.copyFileSync(path.join(forkRoot, rel), dst)
      stats.forks = (stats.forks || 0) + 1
      produced.add(rel)
    }
  }
  // 2c. deterministic build-time transforms (manifest.transforms: { id, file, targets[], reason, owner })  
  const transformDir = path.join(overlay, 'transforms')
  stats.transforms = 0
  stats.transformNoop = []
  for (const t of (manifest.transforms || [])) {
    const tf = path.join(transformDir, t.file || (t.id + '.mjs'))
    if (!fs.existsSync(tf)) throw new Error('transform missing: ' + tf)
    const mod = await import(pathToFileURL(tf).href)
    const apply = typeof mod.apply === 'function' ? mod.apply : (typeof mod.default === 'function' ? mod.default : mod.default?.apply)
    if (typeof apply !== 'function') throw new Error('transform has no apply(rel, text): ' + tf)
    for (const rel of (t.targets || [])) {
      const dst = path.join(out, rel)
      if (!fs.existsSync(dst)) throw new Error('transform target missing in output: ' + rel)
      const buf = fs.readFileSync(dst)
      if (buf.includes(0)) continue
      const before = buf.toString('utf8')
      const after = apply(rel, before)
      if (typeof after === 'string' && after !== before) { fs.writeFileSync(dst, after, 'utf8'); stats.transforms++ }
      else stats.transformNoop.push({ id: t.id, target: rel })
    }
  }

  // 3. patches: plain `git apply` first, then a three-way merge fallback seeded with the
  //    patch's base blob (plan 35 §11) so an upstream bump merges instead of failing.
  const patchDir = path.join(overlay, 'patches')
  const absOut = path.resolve(out)
  // Stop git from discovering the enclosing repo above the output directory:
  // otherwise `git apply` resolves paths against that repo and silently no-ops.
  const gitEnv = { ...process.env, GIT_CEILING_DIRECTORIES: path.dirname(absOut) }
  // Patches are authored against the tag the lock currently points at; that cache supplies preimages.
  const baseCache = path.join(repoRoot, lock.workbench.cache)
  let gitDir = null
  const ensureGitDir = () => {
    if (gitDir) return gitDir
    gitDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-matgit-'))
    execFileSync('git', ['init', '-q'], { cwd: gitDir, env: { ...process.env, GIT_DIR: gitDir }, stdio: 'pipe' })
    return gitDir
  }
  const seedBaseBlob = (rel) => {
    const base = path.join(baseCache, rel)
    if (!fs.existsSync(base)) return null
    const buf = fs.readFileSync(base)
    const content = buf.includes(0) ? buf : Buffer.from(buf.toString('utf8').replace(/\r\n/g, '\n'), 'utf8')
    const dir = ensureGitDir()
    return execFileSync('git', ['--git-dir', dir, 'hash-object', '-w', '--stdin'], { input: content, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] }).trim()
  }
  stats.applied3way = 0
  stats.applied3wayIds = []
  try {
  for (const p of manifest.patches) {
    const pf = path.join(overlay, 'patches', p.file || (p.id + '.patch'))
    if (!fs.existsSync(pf)) { stats.patchFailures.push({ id: p.id, target: p.target, error: 'patch file missing' }); continue }
    const dst = path.join(absOut, p.target)
    const pre = fs.existsSync(dst) ? fs.readFileSync(dst) : null
    const lfTmp = path.join(absOut, '.mat-patch-' + p.id + '.tmp')
    try {
      // normalize target before applying for stable LF-based patches
      if (fs.existsSync(dst)) fs.writeFileSync(dst, norm(fs.readFileSync(dst)))
      // Always hand git apply an LF-only patch copy: worktree checkouts may be CRLF (core.autocrlf=true).
      fs.writeFileSync(lfTmp, fs.readFileSync(pf, 'utf8').replace(/\r\n/g, '\n'))
      try {
        execFileSync('git', ['apply', '--whitespace=nowarn', lfTmp], { cwd: absOut, env: gitEnv, stdio: 'pipe' })
      } catch (plainError) {
        // Three-way fallback: seed the preimage blob AND stage the current file in the temp
        // index (`git apply -3` refuses files that are not in the index), then let git merge.
        const dir = ensureGitDir()
        const threeWayEnv = { ...process.env, GIT_DIR: dir, GIT_WORK_TREE: absOut }
        const baseHash = seedBaseBlob(p.target)
        let merged = false
        if (baseHash && pre) {
          try {
            execFileSync('git', ['add', '--force', '--', p.target], { cwd: absOut, env: threeWayEnv, stdio: 'pipe' })
            execFileSync('git', ['apply', '-3', '--whitespace=nowarn', lfTmp], { cwd: absOut, env: threeWayEnv, stdio: 'pipe' })
            merged = true
          } catch { merged = false }
        }
        if (!merged) {
          // Leave the tree exactly as it was before this patch.
          if (pre) { fs.writeFileSync(dst, pre) } else { fs.rmSync(dst, { force: true }) }
          throw plainError
        }
        stats.applied3way++
        stats.applied3wayIds.push(p.id)
      } finally { try { fs.rmSync(lfTmp, { force: true }) } catch {} }
      // git apply may write CRLF under core.autocrlf=true; the generated tree keeps LF like the index.
      const after = fs.readFileSync(dst)
      if (!after.includes(0)) {
        const normalized = after.toString('utf8').replace(/\r\n/g, '\n')
        if (normalized !== after.toString('utf8')) fs.writeFileSync(dst, normalized, 'utf8')
      }
      stats.patches++
    } catch (error) {
      stats.patchFailures.push({ id: p.id, target: p.target, error: String(error.stderr || error.message).slice(0, 300) })
    }
  }
  } finally { if (gitDir) { try { fs.rmSync(gitDir, { recursive: true, force: true }) } catch {} } }

  // 4. stale cleanup: the generated tree is exactly the overlay output. Anything else
  //    inside the materialized roots is left over from a previous overlay revision and
  //    would make `verify --check` report "extra files". Local install/build artifacts
  //    (node_modules, dist, tsbuildinfo, build-generated files) are preserved.
  const localOnly = new Set([
    'src/vs/base/browser/ui/codicons/codicon/codicon.ttf',
    'extensions/vscode-colorize-tests/test/colorize-fixtures/test.log',
    'test/mcp/package-lock.json',
  ])
  const isLocalArtifact = (rel) => localOnly.has(rel) || rel.split('/').some((seg) => seg === 'node_modules' || seg === '.bin' || seg === '.pnpm' || seg === 'dist') || rel.endsWith('.tsbuildinfo')
  for (const dir of DIRS) {
    for (const rel of listFiles(out, dir)) {
      if (produced.has(rel) || isLocalArtifact(rel)) continue
      try {
        fs.rmSync(path.join(out, rel), { force: true })
        stats.deletedStale++
      } catch (error) {
        stats.patchFailures.push({ id: 'stale-cleanup', target: rel, error: String(error.message).slice(0, 200) })
      }
    }
  }
  // A transform whose anchor no longer matches upstream is a silent no-op — exactly the drift
  // case the transform table exists to catch. Treat it as a build failure unless explicitly relaxed.
  if (stats.transformNoop.length && process.env.DSH_ALLOW_TRANSFORM_NOOP !== '1') {
    stats.patchFailures.push({ id: 'transform-noop', target: stats.transformNoop.map((x) => x.id + ':' + x.target).slice(0, 5).join(', '), error: 'transform target produced no change (anchor drifted): ' + stats.transformNoop.length + ' target(s)' })
  }
  return stats

}

if (import.meta.url === 'file://' + process.argv[1].replace(/\\/g, '/') || process.argv[1].endsWith('dsh-upstream-materialize.mjs')) {
  const args = parseArgs(process.argv.slice(2))
  const t0 = Date.now()
  const stats = await materialize(args)
  console.log(JSON.stringify({ ok: stats.patchFailures.length === 0, out: args.out, ms: Date.now() - t0, ...stats, patchFailures: stats.patchFailures.slice(0, 10) }, null, 2))
  if (stats.patchFailures.length) process.exit(1)
}
