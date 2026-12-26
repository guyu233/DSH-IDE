#!/usr/bin/env node
/**
 * probe-overlay-tooling.test.mjs — OV-7 coverage for the DSH client overlay
 * tooling added under plan 35 Phase 4 (OV-1/OV-2/OV-4/OV-5).
 * Uses temp fixtures only; never edits dsh/client.
 */
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const repoRoot = path.resolve(here, '..')
const script = (name) => path.join(repoRoot, 'scripts', name)

// --- OV-1 single entry: --check runs gen + sync + delta and exits 0 on the current repo
{
  const r = spawnSync(process.execPath, [script('dsh-overlay-sync.mjs'), '--check'], { encoding: 'utf8' })
  assert.equal(r.status, 0, 'dsh-overlay-sync --check should pass: ' + (r.stderr || r.stdout).slice(0, 400))
  assert.match(r.stdout, /dsh-overlay-sync: OK/)
}

// --- OV-3: registry has no placeholder reasons; the generated doc block is in sync (gen --check passed above)
{
  const registry = JSON.parse(fs.readFileSync(path.join(repoRoot, 'dsh', 'ide-overlays', 'client-overlays.json'), 'utf8'))
  const placeholders = []
  for (const [pkg, entry] of Object.entries(registry.packages)) for (const [rel, row] of Object.entries(entry.files)) if (!row.reason || row.reason.includes('see docs')) placeholders.push(pkg + '/' + rel)
  assert.deepEqual(placeholders, [], 'overlay reasons must be filled (no placeholder reason)')
  const doc = fs.readFileSync(path.join(repoRoot, 'docs', '前端分叉登记.md'), 'utf8')
  assert.match(doc, /<!-- BEGIN overlay-registry/, 'doc has generated block markers')
  const fresh = spawnSync(process.execPath, [script('gen-client-overlays.mjs'), '--check'], { encoding: 'utf8' })
  assert.equal(fresh.status, 0, 'gen-client-overlays --check must fail on doc drift: ' + (fresh.stderr || fresh.stdout).slice(0, 300))
}

// --- Phase 2 transform mechanism: manifest transforms are registered, target files
// are disjoint from patches/forks/prune, and the alias transform is deterministic/idempotent.
{
  const manifest = JSON.parse(fs.readFileSync(path.join(repoRoot, 'dsh', 'workbench-overlays', 'manifest.json'), 'utf8'))
  const pruneText = fs.readFileSync(path.join(repoRoot, 'dsh', 'workbench-overlays', pruneTextFile(manifest)), 'utf8')
  const transforms = manifest.transforms || []
  assert.ok(transforms.length > 0, 'at least one transform must be registered')
  const patched = new Set(manifest.patches.map((p) => p.target))
  // One target = one patch record: duplicate records would inflate the ratchet count
  // (found and merged 033/905 + 239/904 in batch29).
  const patchTargets = manifest.patches.map((p) => p.target)
  assert.equal(new Set(patchTargets).size, patchTargets.length, 'manifest patches must have unique targets (no duplicate patch records)')
  const forked = new Set((manifest.forks || []).map((f) => f.target))
  // forks are whole-file replacements; the fork budget (batch31) keeps a patch moved into fork/
  // from silently evading the patch ratchet.
  if (typeof manifest.budget?.maxForkedFiles === 'number') {
    assert.ok((manifest.forks || []).length <= manifest.budget.maxForkedFiles, 'forks within budget.maxForkedFiles (' + (manifest.forks || []).length + ' <= ' + manifest.budget.maxForkedFiles + ')')
  }
  for (const t of transforms) {
    const modPath = path.join(repoRoot, 'dsh', 'workbench-overlays', 'transforms', t.file)
    assert.ok(fs.existsSync(modPath), 'transform file exists: ' + t.file)
    const mod = await import(pathToFileURL(modPath).href)
    const apply = typeof mod.apply === 'function' ? mod.apply : mod.default?.apply
    assert.equal(typeof apply, 'function', 'transform exports apply')
    for (const rel of t.targets) {
      assert.ok(!patched.has(rel), 'transform target also patched: ' + rel)
      assert.ok(!forked.has(rel), 'transform target also forked: ' + rel)
      assert.ok(!pruneText.split(/\r?\n/).includes(rel), 'transform target also pruned: ' + rel)
    }
    if (t.id === 'chatcontracts-agenthost-path') {
      const sample = "import x from '../../agentHost/common/a.js';\nimport y from '../../platform/agentHost/common/b.js';\n"
      const once = apply('x.ts', sample)
      assert.equal(once, sample.replaceAll('/agentHost/', '/chatContracts/'), 'alias rewrite')
      assert.equal(apply('x.ts', once), once, 'idempotent')
    }
  }
}

// --- Phase 2 transform hit check: with the pinned upstream cache present, every transform target
// must actually change the upstream text. A transform whose anchor drifted is a silent no-op and
// would let the built tree quietly diverge from the overlay's intent.
{
  const lock = JSON.parse(fs.readFileSync(path.join(repoRoot, 'dsh', 'upstream.lock.json'), 'utf8'))
  const cache = path.join(repoRoot, lock.workbench.cache)
  if (fs.existsSync(cache)) {
    const manifest = JSON.parse(fs.readFileSync(path.join(repoRoot, 'dsh', 'workbench-overlays', 'manifest.json'), 'utf8'))
    const missed = []
    for (const t of manifest.transforms || []) {
      const mod = await import(pathToFileURL(path.join(repoRoot, 'dsh', 'workbench-overlays', 'transforms', t.file || (t.id + '.mjs'))).href)
      const apply = typeof mod.apply === 'function' ? mod.apply : mod.default?.apply
      for (const rel of t.targets || []) {
        const src = path.join(cache, rel)
        if (!fs.existsSync(src)) continue
        const before = fs.readFileSync(src, 'utf8').replace(/\r\n/g, '\n')
        let after = before
        try { after = apply(rel, before) } catch (e) { missed.push(t.id + ':' + rel + ' (threw ' + e.message + ')'); continue }
        if (after === before) missed.push(t.id + ':' + rel)
      }
    }
    assert.deepEqual(missed, [], 'transform targets must all hit (no silent no-op anchors)')
  }
}

function pruneTextFile(m) { return m.pruneFile || 'prune.globs' }

// --- OV-4 upgrade classifier: read-only report on the current pristine upstream
{
  const reportPath = path.join(repoRoot, '.build', 'ov7-upgrade-report.json')
  const r = spawnSync(process.execPath, [script('dsh-client-upgrade.mjs'), '--report', reportPath], { encoding: 'utf8' })
  assert.equal(r.status, 0, 'dsh-client-upgrade should exit 0 on the current baseline: ' + (r.stderr || r.stdout).slice(0, 400))
  const report = JSON.parse(fs.readFileSync(reportPath, 'utf8'))
  assert.equal(report.kind, 'dsh-client-upgrade')
  assert.ok(report.rows.length > 0, 'rows should be present')
  assert.ok(report.rows.every((x) => typeof x.verdict === 'string'), 'every row has a verdict')
  assert.ok(!report.rows.some((x) => x.verdict === 'CONFLICT'), 'baseline has no conflicts')
  fs.rmSync(reportPath, { force: true })
}

// --- OV-5 patch renderer: outputs unified diff and errors without upstream
{
  const r = spawnSync(process.execPath, [script('dsh-client-patch.mjs'), '--pkg', 'ui-settings-account'], { encoding: 'utf8' })
  assert.equal(r.status, 0, 'dsh-client-patch should succeed: ' + (r.stderr || r.stdout).slice(0, 400))
  assert.match(r.stdout, /diff --git a\/dsh\/client\/ui-settings-account\/src\/client\/index\.ts b\/dsh\/client/)
  const bad = spawnSync(process.execPath, [script('dsh-client-upgrade.mjs'), '--upstream', path.join(os.tmpdir(), 'no-such-upstream-ov7')], { encoding: 'utf8' })
  assert.notEqual(bad.status, 0, 'missing upstream must fail')
  assert.match(bad.stderr + bad.stdout, /pristine upstream missing|dsh-client-upgrade/)
}

// --- OV-4 classification on a synthetic fixture (patch OK/CONFLICT, fork CONFLICT/OK, delete REVIEW/OK)
{
  const { classifyUpgrade } = await import('./dsh-client-upgrade.mjs')
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ov7-upgrade-'))
  try {
    const up = path.join(tmp, '.build', 'dsh-upstream', 'packages', 'client')
    const sha = (s) => createHash('sha256').update(s).digest('hex')
    fs.mkdirSync(path.join(up, 'pkg', 'src', 'client'), { recursive: true })
    fs.mkdirSync(path.join(up, 'pkg2', 'src'), { recursive: true })
    fs.writeFileSync(path.join(up, 'pkg', 'src', 'client', 'same.ts'), 'same')
    fs.writeFileSync(path.join(up, 'pkg', 'src', 'client', 'changed.ts'), 'upstream changed')
    fs.mkdirSync(path.join(tmp, 'dsh', 'ide-overlays', 'client'), { recursive: true })
    const registry = {
      packages: {
        pkg: { files: {
          'src/client/same.ts': { class: 'patch', baselineSha256: sha('same') },
          'src/client/changed.ts': { class: 'patch', baselineSha256: sha('old') },
          'src/client/fork.ts': { class: 'fork', baselineSha256: null },
          'src/client/gone.ts': { class: 'delete', baselineSha256: sha('gone') },
          'src/client/changed-delete.ts': { class: 'delete', baselineSha256: sha('old2') },
        } },
        pkg2: { files: {
          'src/exists-fork.ts': { class: 'fork', baselineSha256: null },
        } },
      },
    }
    // actual fixture files for the remaining cases
    fs.writeFileSync(path.join(up, 'pkg', 'src', 'client', 'changed-delete.ts'), 'upstream-new')
    fs.writeFileSync(path.join(up, 'pkg2', 'src', 'exists-fork.ts'), 'exists')
    fs.mkdirSync(path.join(tmp, 'dsh', 'ide-overlays'), { recursive: true })
    fs.writeFileSync(path.join(tmp, 'dsh', 'ide-overlays', 'client-overlays.json'), JSON.stringify(registry))
    const rep = classifyUpgrade({ repoRoot: tmp, upstreamDir: up })
    const v = (rel) => rep.rows.find((r) => r.rel === rel)?.verdict
    assert.equal(v('src/client/same.ts'), 'OK', 'patch unchanged upstream = OK')
    assert.equal(v('src/client/changed.ts'), 'CONFLICT', 'patch changed upstream = CONFLICT')
    assert.equal(v('src/client/fork.ts'), 'OK', 'fork absent upstream = OK')
    assert.equal(v('src/client/gone.ts'), 'INFO', 'delete row whose upstream file is gone = INFO')
    assert.equal(v('src/client/changed-delete.ts'), 'REVIEW', 'delete row changed upstream = REVIEW')
    assert.equal(rep.rows.find((r) => r.pkg === 'pkg2')?.verdict, 'CONFLICT', 'fork with new upstream same-path = CONFLICT')
  } finally { fs.rmSync(tmp, { recursive: true, force: true }) }
}


// ── G10 gate-self-test: reverse injection ───────────────────────────────────────
// A gate that never fails is not a gate. Inject one violation per budget axis into the
// real manifest, run the shipped verifier, and assert it turns red — then restore the
// manifest and prove the bytes came back. The verifier derives its root from its own
// module URL (not cwd), so a temp-copy fixture would silently test nothing.
{
  const manifestPath = path.join(repoRoot, 'dsh', 'workbench-overlays', 'manifest.json')
  const original = fs.readFileSync(manifestPath)
  const originalHash = createHash('sha256').update(original).digest('hex')
  let injected = false
  try {
    const m = JSON.parse(original.toString('utf8'))
    m.budget.maxPatchedFiles = 0            // every real patch is now over budget
    m.budget.maxPatchLines = 0
    m.budget.maxForkedFiles = 0
    m.budget.maxHotPathPatches = 0
    fs.writeFileSync(manifestPath, JSON.stringify(m, null, 2) + '\n')
    injected = true
    const r = spawnSync(process.execPath, [path.join(repoRoot, 'scripts', 'dsh-upstream-verify.mjs'), '--budget'], {
      cwd: repoRoot, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024,
    })
    const out = (r.stdout ?? '') + (r.stderr ?? '')
    assert.notEqual(r.status, 0, 'G10: verifier must fail when every budget axis is exceeded')
    assert.match(out, /patch budget exceeded/, 'G10: patched-file ratchet must report')
    assert.match(out, /patch line budget exceeded/, 'G10: patch-line ratchet must report')
    assert.match(out, /fork budget exceeded/, 'G10: fork ratchet must report')
    assert.match(out, /hot-path patch budget exceeded/, 'G10: hot-path ratchet must report')
  } finally {
    if (injected) {
      fs.writeFileSync(manifestPath, original)
      const restored = createHash('sha256').update(fs.readFileSync(manifestPath)).digest('hex')
      assert.equal(restored, originalHash, 'G10: manifest must be restored byte-for-byte after the self-test')
    }
  }
}

console.log('OK overlay tooling: OV-1 sync entry, OV-4 upgrade classifier (fixture), OV-5 patch renderer')
