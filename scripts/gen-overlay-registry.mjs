#!/usr/bin/env node
/**
 * gen-overlay-registry.mjs — plan 35 Phase 5: generated registry of the workbench overlay
 * source of truth (`dsh/workbench-overlays/**` + `dsh/upstream.lock.json`).
 *
 * Writes `docs/上游Overlay登记.md`. The document is a deterministic view of the manifest:
 *   - upstream lock pins (workbench tag / dshClient tag / overlay root)
 *   - budgets vs current counts (patches, chat patches, forks, new-files, transforms, prune lines)
 *   - transform table (id / targets / reason)
 *   - patch table (id / target / owner / test / reason / lastVerifiedTag), sorted by id
 *
 * No timestamps are rendered, so `--check` is byte-stable against the committed file.
 *
 * Usage:
 *   node scripts/gen-overlay-registry.mjs            # write docs/上游Overlay登记.md
 *   node scripts/gen-overlay-registry.mjs --check    # exit 1 when the file is out of date
 */
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..')
const OUT = join(repoRoot, 'docs', '上游Overlay登记.md')
const overlayDir = join(repoRoot, 'dsh', 'workbench-overlays')
const lock = JSON.parse(readFileSync(join(repoRoot, 'dsh', 'upstream.lock.json'), 'utf8'))
const manifest = JSON.parse(readFileSync(join(overlayDir, 'manifest.json'), 'utf8'))

function walkAll(dir, acc = []) {
	if (!existsSync(dir)) return acc
	for (const e of readdirSync(dir, { withFileTypes: true })) {
		if (e.name === 'node_modules' || e.name === '.git') continue
		const p = join(dir, e.name)
		if (e.isDirectory()) walkAll(p, acc)
		else acc.push(relative(dir, p).replace(/\\/g, '/'))
	}
	return acc
}

const pruneLines = readFileSync(join(overlayDir, manifest.pruneFile || 'prune.globs'), 'utf8')
	.split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith('#'))
const newFiles = walkAll(join(overlayDir, 'new-files'))
const patches = [...manifest.patches].sort((a, b) => String(a.id).localeCompare(String(b.id), 'en', { numeric: true }))
const chatPatches = patches.filter((p) => p.target.includes('/contrib/chat/'))
const transforms = manifest.transforms || []
const budget = manifest.budget || { maxPatchedFiles: 40, maxChatPatches: 0 }
const exitTarget = budget.exitTarget || { maxPatchedFiles: 40, maxChatPatches: 0 }
const ratchet = budget.mode === 'ratchet'
const brush = (s, n) => String(s ?? '').replace(/\|/g, '\\|').replace(/\s+/g, ' ').slice(0, n)

const lines = []
lines.push('# 上游 Overlay 登记（机器生成）', '')
lines.push('> **本文件由 `node scripts/gen-overlay-registry.mjs` 生成，请勿手改。**')
lines.push('> 真源：`dsh/upstream.lock.json` + `dsh/workbench-overlays/**`（manifest / prune.globs / patches / fork / new-files / transforms）。')
lines.push('> 校验：`node scripts/gen-overlay-registry.mjs --check`（`dsh:overlay:registry:check`）。', '')
lines.push('## 1. 上游锁', '')
lines.push('| 项 | 值 |', '|---|---|')
lines.push('| workbench (microsoft/vscode) | `' + lock.workbench.tag + '` · distro `' + String(lock.workbench.distro || '').slice(0, 12) + '…` · cache `' + lock.workbench.cache + '` |')
lines.push('| dshClient | `' + (lock.dshClient?.tag ?? '—') + '` · commit `' + String(lock.dshClient?.commit || '').slice(0, 12) + '…` |')
lines.push('| overlay 根 | `' + (lock.overlay || 'dsh/workbench-overlays') + '` |')
lines.push('| electronTarget | `' + (lock.workbench.electronTarget || '—') + '`（沿用 DSH Desktop 借用） |', '')
lines.push('## 2. 规模与预算', '')
lines.push('| 桶 | 当前 | 预算 | 达标 |', '|---|---|---|---|')
lines.push('| patches（上游文件） | **' + patches.length + '** | ' + (ratchet ? '棘轮 ≤ ' + budget.maxPatchedFiles + '（只降不升）；出口 ≤ ' + exitTarget.maxPatchedFiles : '≤ ' + budget.maxPatchedFiles) + ' | ' + (patches.length <= budget.maxPatchedFiles ? '棘轮 OK' : '超限') + (patches.length <= exitTarget.maxPatchedFiles ? ' / 出口达标' : ' / 出口未达') + ' |')
lines.push('| chat 目录直接 patch | **' + chatPatches.length + '** | ' + (ratchet ? '棘轮 ≤ ' + budget.maxChatPatches + '（只降不升）；出口 = ' + exitTarget.maxChatPatches : '= ' + budget.maxChatPatches) + ' | ' + (chatPatches.length <= budget.maxChatPatches ? '棘轮 OK' : '超限') + (chatPatches.length <= exitTarget.maxChatPatches ? ' / 出口达标' : ' / 出口未达') + ' |')
lines.push('| forks（整文件替换） | ' + (manifest.forks || []).length + ' | 极少（不得藏大量改动） | — |')
lines.push('| new-files（产品自有） | ' + newFiles.length + ' | 上游不得同名 | — |')
lines.push('| transforms | ' + transforms.length + ' 条 / ' + transforms.reduce((n, t) => n + (t.targets || []).length, 0) + ' targets | — | — |')
lines.push('| prune.globs 行 | ' + pruneLines.length + ' | 无泄漏 | — |', '')
lines.push('## 3. transforms', '')
lines.push('| id | targets | reason |', '|---|---|---|')
for (const t of transforms) lines.push('| `' + t.id + '` | ' + (t.targets || []).length + ' | ' + brush(t.reason, 140) + ' |')
lines.push('')
lines.push('## 4. patches（' + patches.length + ' 条；按 id 排序）', '')
lines.push('| id | target | owner | tests | reason | verified |', '|---|---|---|---|---|---|')
for (const p of patches) lines.push('| ' + p.id + ' | `' + p.target + '` | ' + (p.owner || '—') + ' | ' + ((p.tests || []).join(', ') || '—') + ' | ' + brush(p.reason, 100) + ' | ' + (p.lastVerifiedTag || '—') + ' |')
lines.push('')
lines.push('## 5. forks', '')
for (const f of manifest.forks || []) lines.push('- `' + (typeof f === 'string' ? f : f.target) + '`')
lines.push('')
lines.push('## 6. 复现命令', '')
lines.push('```powershell')
lines.push('node scripts/fetch-vscode-upstream.mjs              # 上游缓存（tag 取自 lock）')
lines.push('node scripts/dsh-upstream-materialize.mjs           # 生成 packages/workbench')
lines.push('node scripts/dsh-upstream-verify.mjs                # 生成树逐字节对账 + 碰撞检查')
lines.push('node scripts/dsh-upstream-verify.mjs --budget       # patch budget 棘轮判定（超上限 exit 1；整树门禁第 21 道 upstream-patch-budget）')
lines.push('node scripts/dsh-upstream-doctor.mjs                # 账本汇总')
lines.push('node scripts/gen-overlay-registry.mjs --check       # 本文件是否最新')
lines.push('```', '')

const md = lines.join('\n')
if (process.argv.includes('--check')) {
	const onDisk = existsSync(OUT) ? readFileSync(OUT, 'utf8') : ''
	if (onDisk !== md) { console.error('drift: docs/上游Overlay登记.md is out of date — run node scripts/gen-overlay-registry.mjs'); process.exit(1) }
	console.log('gen-overlay-registry: OK (patches ' + patches.length + ', chat ' + chatPatches.length + ', transforms ' + transforms.length + ', new-files ' + newFiles.length + ')')
	process.exit(0)
}
writeFileSync(OUT, md, 'utf8')
console.log('gen-overlay-registry: wrote docs/上游Overlay登记.md (patches ' + patches.length + ', chat ' + chatPatches.length + ', transforms ' + transforms.length + ', new-files ' + newFiles.length + ')')
