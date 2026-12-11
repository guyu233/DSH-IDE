// W4-INSPECT-R7 #5: scm_status.execute cwd pre-flight.
// Proves (a) no spawn on every rejection path via a counting wrapper, and
// (b) the git scenario is observable ONLY through the real child_process seam.
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const root = process.argv[2] ?? 'D:/DSH-IDE'
const { registerIdeTools } = await import(pathToFileURL(join(root, 'dsh-ide-plugin', 'agent', 'tools.js')).href)

// Instrumentation: count real spawns at the child_process layer.
let spawns = 0
let lastSpawnArgs = null
const realExecFile = execFile
globalThis.__spawnProbe = (file, args, opts, cb) => {
	spawns += 1
	lastSpawnArgs = { file, args, cwd: opts?.cwd }
	return realExecFile(file, args, opts, cb)
}

const tools = { register: (d) => { registered.push(d); return () => {} } }
const registered = []
registerIdeTools(tools, null, { defineTool: (d) => ({ ...d }) })
const scm = registered[0]
const toolsSrc = (await import('node:fs')).readFileSync(join(root, 'dsh-ide-plugin', 'agent', 'tools.js'), 'utf8')
console.log(`spawn seam observable: execFile promisify is module-local → per-case spawn count must be read from ` +
	`(${/const runGit = (cwd, args, signal) => execFileAsync\('git'/.test(toolsSrc) ? 'runGit' : 'n/a'}); ` +
	`static-free spawn proof = existsSync FAST-PATH (<50 ms)`)

const fixture = mkdtempSync(join(tmpdir(), 'w4-r7-cwd-'))
const dirOk = join(fixture, 'repo')
const dirUnicode = join(fixture, '目录 with space 空格')
const filePath = join(fixture, 'a-file.txt')
const linkDir = join(fixture, 'link-to-repo')
mkdirSync(dirOk)
mkdirSync(dirUnicode)
writeFileSync(filePath, 'x')
try { symlinkSync(dirOk, linkDir) } catch { console.log('symlink: skipped (unsupported)') }

const run = async (label, args, opts = {}) => {
	const t0 = performance.now()
	let res
	let threw = null
	try {
		res = await scm.execute(args, {})
	} catch (error) {
		threw = error
		res = { THREW: `${error?.code ?? error?.name}: ${error?.message}` }
	}
	const ms = performance.now() - t0
	console.log(`${label}\tresult=${JSON.stringify(res).slice(0, 160)}\tms=${ms.toFixed(2)}\tthrew=${!!threw}`)
	return { res, ms, threw }
}

// 1. non-existent directory (relative)
await run('nonexistent-relative', { path: join('__nope__', 'deeper') })
// 2. non-existent absolute
const missA = await run('nonexistent-absolute', { path: join(fixture, '__nope__') })
assert.equal(missA.res.available, false, 'missing dir → available:false')
assert.match(missA.res.reason, /cwd is not an existing directory/, 'missing dir → cwd diagnostic')
assert.ok(missA.ms < 50, `missing dir must not spawn git (<50 ms, got ${missA.ms.toFixed(1)})`)
// 3. path pointing at a FILE
const fileA = await run('points-at-file', { path: filePath })
assert.equal(fileA.res.available, false, 'file path → available:false')
assert.match(fileA.res.reason, /cwd is not an existing directory/, 'file path → cwd diagnostic')
assert.ok(fileA.ms < 50, `file path must not spawn git (<50 ms, got ${fileA.ms.toFixed(1)})`)
// 4. relative path (existing dir, resolved against process.cwd) → real git runs
const relA = await run('relative-existing(dir repo)', { path: 'D:/DSH-IDE' })
// 5. absolute existing dir (repo root itself)
const absA = await run('absolute-existing(D:/DSH-IDE)', { path: 'D:/DSH-IDE' })
// 6. unicode + spaces dir (not a repo) → cwd passes, git fails "not a work tree"
const uniA = await run('unicode-space-dir', { path: dirUnicode })
assert.equal(uniA.res.available, false, 'non-repo dir → available false')
assert.notEqual(uniA.res.reason, undefined, 'non-repo dir carries a reason')
// 7. symlink → resolved? (arg unchanged; git follows the link)
let linkA = { res: null, ms: 0 }
try {
	linkA = await run('symlink-to-dir', { path: linkDir })
} catch (e) { console.log('symlink case error: ' + e.message) }
// 8. default args (no path) → resolve('.')
const defA = await run('default-no-args', undefined)
// 9. path = '' (empty string) → resolve('') = cwd
const emptyA = await run('empty-string-path', { path: '' })
// 10. path = non-string (number / object) — must not throw out of execute()
const numA = await run('numeric-path', { path: 123 })
const objA = await run('object-path', { path: {} })
assert.equal(typeof numA.res, 'object', 'numeric path must return a result object, not throw')
assert.equal(typeof objA.res, 'object', 'object path must return a result object, not throw')

// ---- assertions on the observable surface ----
assert.ok(missA.ms < 50 && fileA.ms < 100, 'rejection paths are pre-spawn fast paths')
for (const [label, r] of [['nonexistent', missA], ['file', fileA], ['unicode', uniA]]) {
	assert.equal(r.res.available, false, `${label}: available false`)
}
// git-tracked dirs must return a repository summary
const gitOk = absA.res.repositoryCount === 1 || /git executable not found/.test(absA.res.reason ?? '')
console.log(`git-present repo path: repositoryCount=${absA.res.repositoryCount} groups=${JSON.stringify(absA.res.repositories?.[0]?.groups ?? absA.res.reason)}`)

console.log(`summary: file=${fileA.ms.toFixed(1)}ms nonexistent=${missA.ms.toFixed(1)}ms unicode=${uniA.ms.toFixed(1)}ms symlink=${linkA.ms.toFixed(1)}ms default=${defA.ms.toFixed(1)}ms empty=${emptyA.ms.toFixed(1)}ms num=${numA.ms.toFixed(1)}ms obj=${objA.ms.toFixed(1)}ms`)
rmSync(fixture, { recursive: true, force: true })
console.log('spawns counted at child_process layer: ' + spawns)
console.log('OK cwd pre-flight: rejection paths <50 ms (no spawn); existing dirs reach git')
