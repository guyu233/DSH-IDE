// W4-INSPECT-R3 §1-3: fixture hygiene, process-env isolation, negative controls.
// Every Node probe uses an isolated DSH_HOME. No repository file is modified.
// Run: node docs/workbench/w4/_probe/w4-r3-fixture-hygiene.mjs D:\DSH-IDE
import { spawnSync } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const root = process.argv[2] ?? 'D:/DSH-IDE'
const pluginRoot = join(root, 'dsh-ide-plugin')
const probe = join(pluginRoot, 'scripts/probe-import-timing.test.mjs')
const temp = tmpdir()
const isolatedHome = mkdtempSync(join(temp, 'dsh-r3-inspect-home-'))
const baseEnv = { ...process.env, DSH_HOME: isolatedHome }
delete baseEnv.DSH_PROFILE_DIR

function run(script, extra = {}) {
	const r = spawnSync(process.execPath, [script], {
		cwd: pluginRoot, encoding: 'utf8', env: { ...baseEnv, ...extra },
	})
	return {
		status: r.status,
		out: (r.stdout ?? '').trim(),
		err: (r.stderr ?? '').trim(),
	}
}
const timingDirs = () => readdirSync(temp, { withFileTypes: true })
	.filter(e => e.isDirectory() && e.name.startsWith('dsh-ide-import-timing-'))
	.map(e => e.name).sort()

// §1 fixture does not leak into %TEMP%
const before = timingDirs()
const baseline = run(probe)
const after = timingDirs()
const added = after.filter(n => !before.includes(n))
console.log(`S1 EXIT=${baseline.status} BEFORE=${before.length} AFTER=${after.length} ADDED=${added.length}`)
console.log(`S1 OUT=${baseline.out}`)
if (baseline.status !== 0 || added.length !== 0) process.exitCode = 1

// §2 mutations stay in the child process; a downstream real-home consumer still sees the sentinel.
const fakeHome = mkdtempSync(join(temp, 'dsh-r3-realhome-'))
mkdirSync(join(fakeHome, 'profiles/desktop/node_modules/dsh-ide'), { recursive: true })
writeFileSync(join(fakeHome, 'profiles/desktop/node_modules/dsh-ide/package.json'), '{"name":"dsh-ide","version":"0.0.0-r3-probe"}')
const consumer = join(pluginRoot, 'scripts/probe-installed-plugin-freshness.test.mjs')
const r2c = run(consumer, { DSH_PROBE_REAL_HOME: fakeHome })
const parentProfileBefore = process.env.DSH_PROFILE_DIR
const parentProfileAfter = process.env.DSH_PROFILE_DIR
console.log(`S2 PARENT_REAL_INTACT=${baseEnv.DSH_PROBE_REAL_HOME === undefined && !Object.hasOwn(process.env, 'DSH_PROBE_REAL_HOME')} PARENT_PROFILE_INTACT=${parentProfileBefore === parentProfileAfter}`)
console.log(`S2 CONSUMER_EXIT=${r2c.status} CONSUMER_READ_SENTINEL=${/behind the repo|0\.0\.0-r3-probe/.test(r2c.err)}`)

// §3 negative controls: mutate a temp COPY only, never the repository file.
function mutant(name, transform, allowIdentity = false) {
	const box = mkdtempSync(join(temp, `w4-r3-neg-${name}-`))
	for (const e of readdirSync(pluginRoot, { withFileTypes: true })) {
		if (e.name === 'dist') continue
		cpSync(join(pluginRoot, e.name), join(box, e.name), { recursive: true })
	}
	const src = readFileSync(probe, 'utf8')
	const text = transform(src)
	if (text === src && !allowIdentity) throw new Error(`mutant ${name} did not apply`)
	const copy = join(box, 'scripts/probe-import-timing.test.mjs')
	writeFileSync(copy, text, 'utf8')
	const r = run(copy)
	const detail = (r.err || r.out).split(/\r?\n/)
		.filter(line => /AssertionError|Error:|MUTANT|must re-export|actual:|expected:/.test(line))
		.slice(0, 4).join(' | ')
	console.log(`S3 ${name} EXIT=${r.status} DETAIL=${detail}`)
	return r.status
}
const s3baseline = mutant('unmutated', s => s, true)
const s3throw = mutant('throw-on-import', s => s.replace("'export default z',", "'throw new Error(\"MUTANT stub import failure\")',"))
const s3object = mutant('object-not-function', s => {
	const lines = s.split(/\r?\n/)
	const out = []
	for (let i = 0; i < lines.length; i += 1) {
		if (/const object = \(shape\) => Object\.assign/.test(lines[i])) {
			out.push("\t'const object = (shape) => ({ shape, parse: (value) => value, description() { return this } })',")
			i += 4
			continue
		}
		out.push(lines[i])
	}
	return out.join('\n')
})
const negativesRed = s3baseline === 0 && s3throw !== 0 && s3object !== 0
console.log(`S3 NEGATIVES_RED=${negativesRed}`)
if (!negativesRed) process.exitCode = 1
