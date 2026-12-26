#!/usr/bin/env node
/**
 * gen-upstream-registry.mjs — render docs/upstream-registry.md from the lock plus the
 * overlay manifests. This is gate G8 (registry-fresh): the file is machine-generated
 * and must never be hand-edited; `--check` fails when the tree and the file disagree.
 *
 * Sources (all machine truth):
 *   dsh/upstream.lock.json                  upstream pointers (workbench + dshClient)
 *   dsh/workbench-overlays/manifest.json    prune / transforms / new-files / patches / forks
 *   dsh/ide-overlays/client-overlays.json   DSH client overlay registry
 *
 * Usage:
 *   node scripts/gen-upstream-registry.mjs           # write docs/upstream-registry.md
 *   node scripts/gen-upstream-registry.mjs --check   # fail on drift
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const OUT = path.join(repoRoot, 'docs', 'upstream-registry.md')
const check = process.argv.includes('--check')

const readJson = (rel) => JSON.parse(fs.readFileSync(path.join(repoRoot, rel), 'utf8'))
const lock = readJson('dsh/upstream.lock.json')
const manifest = readJson('dsh/workbench-overlays/manifest.json')
const client = readJson('dsh/ide-overlays/client-overlays.json')

const pruneGlobs = fs
	.readFileSync(path.join(repoRoot, lock.overlay || 'dsh/workbench-overlays', manifest.pruneFile || 'prune.globs'), 'utf8')
	.split(/\r?\n/)
	.filter((l) => l.trim() && !l.startsWith('#')).length

/** Count added/deleted lines the same way dsh-upstream-verify does, so the two never disagree. */
function countPatchLines() {
	let total = 0
	const dir = path.join(repoRoot, lock.overlay || 'dsh/workbench-overlays', 'patches')
	for (const p of manifest.patches) {
		const file = path.join(dir, p.file || p.id + '.patch')
		if (!fs.existsSync(file)) continue
		for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
			if (line.startsWith('+++') || line.startsWith('---')) continue
			if (line.startsWith('+') || line.startsWith('-')) total++
		}
	}
	return total
}

const patchLines = countPatchLines()
const patchTargets = manifest.patches.map((p) => p.target)
const HOT_PATH_SEGMENTS = ['/contrib/chat/', '/platform/agentHost/', '/contrib/agents/']
const hotPathPatches = patchTargets.filter((t) => HOT_PATH_SEGMENTS.some((seg) => t.includes(seg)))
const budget = manifest.budget || {}

const clientClasses = {}
let clientFiles = 0
for (const entry of Object.values(client.packages || {})) {
	for (const info of Object.values(entry.files || {})) {
		clientFiles++
		clientClasses[info.class] = (clientClasses[info.class] || 0) + 1
	}
}
const clientPackages = Object.keys(client.packages || {}).length

/** Markdown table cell: keep pipes and newlines from breaking the row. */
const cell = (v) => String(v ?? '').replace(/\|/g, '\\|').replace(/\r?\n/g, ' ').trim()
const row = (cells) => `| ${cells.map(cell).join(' | ')} |`

const status = (actual, cap) =>
	typeof cap === 'number' ? (actual <= cap ? `✅ ${actual} ≤ ${cap}` : `❌ ${actual} > ${cap}`) : `⚠️ 未设上限（${actual}）`

const lines = []
lines.push('# 上游登记表（机器生成，请勿手改）')
lines.push('')
lines.push(`> 由 \`node scripts/gen-upstream-registry.mjs\` 从 \`dsh/upstream.lock.json\`、\`dsh/workbench-overlays/manifest.json\`、`)
lines.push('> `dsh/ide-overlays/client-overlays.json` 生成；门禁 G8 `registry-fresh` 用 `--check` 校验一致性。')
lines.push('> 任何改动请改声明（manifest / lock / 声明文件），再重新生成本表。')
lines.push('')
lines.push('## 1. 上游指针（lock）')
lines.push('')
lines.push(row(['上游', 'tag', 'commit', 'cache / source']))
lines.push(row(['---', '---', '---', '---']))
lines.push(row(['microsoft/vscode (workbench)', lock.workbench.tag, lock.workbench.sha || '（未钉）', lock.workbench.cache]))
lines.push(row(['microsoft/vscode (完整源码)', lock.workbench.tag, lock.workbench.sha || '（未钉）', lock.workbench.source || '（未登记）']))
lines.push(row(['deepseek-harness (client)', lock.dshClient.tag, lock.dshClient.commit, `dsh/client（overlay ${clientPackages} 包）`]))
lines.push('')
lines.push('## 2. Overlay 五桶与预算')
lines.push('')
lines.push(row(['桶', '计数', '说明']))
lines.push(row(['---', '---', '---']))
lines.push(row(['prune', `${pruneGlobs} globs`, '整块裁掉的上游区域，上游改动自动忽略']))
lines.push(row(['transform', `${(manifest.transforms || []).length} 条 / ${(manifest.transforms || []).reduce((n, t) => n + (t.targets || []).length, 0)} targets`, '构建期确定性改写，命中数必须等于期望值']))
lines.push(row(['new-files', `${manifest.newFiles?.length ?? '（目录扫描）'}`, '上游不存在的路径，天然零冲突']))
lines.push(row(['patch', `${manifest.patches.length} 文件`, `共 ${patchLines} 行改动（+/-）`]))
lines.push(row(['fork', `${(manifest.forks || []).length} 文件`, '整文件替换，单独限量']))
lines.push('')
lines.push('### 四条棘轮（只降不升）')
lines.push('')
lines.push(row(['轴', '当前', '上限', '状态']))
lines.push(row(['---', '---', '---', '---']))
lines.push(row(['patch 覆盖的上游文件数', patchTargets.length, budget.maxPatchedFiles ?? '—', status(patchTargets.length, budget.maxPatchedFiles)]))
lines.push(row(['高改动区 patch 数（chat / agentHost / agents）', hotPathPatches.length, budget.maxHotPathPatches ?? budget.maxChatPatches ?? '—', status(hotPathPatches.length, budget.maxHotPathPatches ?? budget.maxChatPatches)]))
lines.push(row(['fork 文件数', (manifest.forks || []).length, budget.maxForkedFiles ?? '—', status((manifest.forks || []).length, budget.maxForkedFiles)]))
lines.push(row(['patch 总行数', patchLines, budget.maxPatchLines ?? '—', status(patchLines, budget.maxPatchLines)]))
lines.push('')
lines.push(`出口目标：patch ≤ ${budget.exitTarget?.maxPatchedFiles ?? '—'} 文件、高改动区 patch ≤ ${budget.exitTarget?.maxChatPatches ?? '—'}。`)
lines.push('')
lines.push('## 3. patch 清单')
lines.push('')
lines.push(row(['id', 'target', 'reason', 'owner', 'lastVerifiedTag']))
lines.push(row(['---', '---', '---', '---', '---']))
for (const p of [...manifest.patches].sort((a, b) => String(a.id).localeCompare(String(b.id)))) {
	lines.push(row([p.id, p.target, p.reason, p.owner ?? 'dsh-ide', p.lastVerifiedTag ?? manifest.lastVerifiedTag ?? '—']))
}
lines.push('')
lines.push('## 4. fork 清单')
lines.push('')
lines.push(row(['id', 'target', 'reason']))
lines.push(row(['---', '---', '---']))
for (const f of [...(manifest.forks || [])].sort((a, b) => String(a.id).localeCompare(String(b.id)))) {
	lines.push(row([f.id, f.target, f.reason]))
}
lines.push('')
lines.push('## 5. transform 清单')
lines.push('')
lines.push(row(['id', 'targets', 'reason']))
lines.push(row(['---', '---', '---']))
for (const t of manifest.transforms || []) {
	lines.push(row([t.id, (t.targets || []).length, t.reason]))
}
lines.push('')
lines.push('## 6. DSH client overlay（L1，DSH 侧）')
lines.push('')
lines.push(`基线：\`${client.dshTag}\` / \`${client.dshCommit}\``)
lines.push('')
lines.push(row(['分类', '文件数']))
lines.push(row(['---', '---']))
for (const [k, v] of Object.entries(clientClasses).sort()) lines.push(row([k, v]))
lines.push(row(['**合计**', `**${clientPackages} 包 / ${clientFiles} 文件**`]))
lines.push('')
lines.push('DSH 侧长期目标：patch / fork 清零（DSH-IDE 是 DSH 的插件，只消费公开服务、slot、事件）。')
lines.push('')

const rendered = lines.join('\n')
if (check) {
	const current = fs.existsSync(OUT) ? fs.readFileSync(OUT, 'utf8') : null
	if (current !== rendered) {
		console.error('gen-upstream-registry: drift — docs/upstream-registry.md is stale. Run node scripts/gen-upstream-registry.mjs')
		process.exit(1)
	}
	console.log('gen-upstream-registry: OK registry matches the tree')
} else {
	fs.mkdirSync(path.dirname(OUT), { recursive: true })
	fs.writeFileSync(OUT, rendered, 'utf8')
	console.log(`gen-upstream-registry: wrote docs/upstream-registry.md (patches ${manifest.patches.length} / forks ${(manifest.forks || []).length} / transforms ${(manifest.transforms || []).length} / client ${clientPackages}pkgs ${clientFiles}files)`)
}
