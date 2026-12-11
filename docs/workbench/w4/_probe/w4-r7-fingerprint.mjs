// W4-INSPECT-R7 #7: region fingerprints + per-file mtime/size inventory.
// Same aggregation algorithm as the R6 measurement (w4-r6-fingerprint.mjs).
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative, sep } from 'node:path'

const root = process.argv[2] ?? 'D:/DSH-IDE'
const pluginRoot = join(root, 'dsh-ide-plugin')
const sha = (buf) => createHash('sha256').update(buf).digest('hex')
function walk(dir, out = []) {
	for (const e of readdirSync(dir, { withFileTypes: true })) {
		const p = join(dir, e.name)
		if (e.isDirectory()) walk(p, out)
		else if (e.isFile()) out.push(p)
	}
	return out
}
const fingerprint = (files) => sha(files.map((p) => {
	const rel = relative(pluginRoot, p).split(sep).join('/')
	return `${rel}\0${sha(readFileSync(p))}\n`
}).sort().join(''))

const R6 = {
	agent: '64a0c120',
	scripts: '7a0612fd',
	'root-files': '400a8448',
}
const areas = {
	agent: walk(join(pluginRoot, 'agent')),
	scripts: walk(join(pluginRoot, 'scripts')).filter((p) => !p.split(sep).includes('node_modules')),
	'root-files': readdirSync(pluginRoot, { withFileTypes: true }).filter((e) => e.isFile()).map((e) => join(pluginRoot, e.name)),
}
for (const [name, files] of Object.entries(areas)) {
	const hash = fingerprint(files)
	const mark = hash.startsWith(R6[name]) ? 'UNCHANGED' : 'CHANGED'
	console.log(`${name}\tfiles=${files.length}\t${hash.slice(0, 8)}\tfull=${hash}\tR6=${R6[name]}\t${mark}`)
}
console.log('--- per-file detail (agent + root-files) ---')
for (const name of ['agent', 'root-files']) {
	for (const p of areas[name].sort()) {
		const st = statSync(p)
		console.log(`DETAIL\t${name}\t${relative(pluginRoot, p).split(sep).join('/')}\t${st.size}\t${st.mtime.toISOString()}`)
	}
}
console.log('--- scripts: files whose mtime is on/after 2026-12-11T16:00 (post-R6) ---')
for (const p of areas.scripts.sort()) {
	const st = statSync(p)
	if (st.mtime >= new Date('2026-12-11T16:00:00+08:00')) {
		console.log(`DETAIL\tscripts\t${relative(pluginRoot, p).split(sep).join('/')}\t${st.size}\t${st.mtime.toISOString()}`)
	}
}
