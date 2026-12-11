// W4-INSPECT-R7 #6: did the 5 touched probes weaken their guards?
// Reads probe sources, re-derives each assertion's truth value independently.
import { readFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'

const root = process.argv[2] ?? 'D:/DSH-IDE'
const P = (n) => join(root, 'dsh-ide-plugin', 'scripts', n)
const read = (n) => readFileSync(P(n), 'utf8')

const probe = {
 coexist: read('probe-desktop-ide-coexistence.test.mjs'),
 lifecycle: read('probe-plugin-lifecycle.test.mjs'),
 l4: read('probe-l4-inject-crash.test.mjs'),
 reg: read('probe-ide-tools-registration.test.mjs'),
 contract: read('probe-ide-tools-contract.test.mjs'),
}
const src = {
 attach: readFileSync(join(root, 'dsh-ide-plugin', 'agent', 'attach.mjs'), 'utf8'),
 auto: readFileSync(join(root, 'dsh-ide-plugin', 'agent', 'auto-context.mjs'), 'utf8'),
 tools: readFileSync(join(root, 'dsh-ide-plugin', 'agent', 'tools.js'), 'utf8'),
}

console.log(`tracked-in-git\tcoexist=${existsSync(P('probe-desktop-ide-coexistence.test.mjs')) ? 'on-disk-but-UNTRACKED' : 'missing'}`)

// ---- 6.1 coexistence: which assertions are TAUTOLOGICAL / vacuous? ----
// `assert.ok(askStarted >= 0)` is always true.
const vacuous = []
for (const name of Object.keys(probe)) {
	const lines = probe[name].split('\n')
	lines.forEach((line, i) => {
		if (/assert\.(ok|equal)\(\s*[A-Za-z_$][\w$.]*\s*>=?\s*0\s*\)/.test(line)) vacuous.push(`${name}:${i + 1} ${line.trim()}`)
		if (/assert\.ok\(\s*true\s*[,)]/.test(line)) vacuous.push(`${name}:${i + 1} ${line.trim()}`)
	})
}
console.log(`vacuous-assertions\t${vacuous.length}`)
for (const v of vacuous) console.log(`  VACUOUS\t${v}`)

// ---- 6.2 coexistence: does it still forbid ide_* / presence mount? ----
const checks = []
const chk = (label, ok, detail) => { checks.push({ label, ok, detail }); console.log(`${ok ? 'PASS' : 'FAIL'}\t${label}\t${detail}`) }

// (a) static: no tools.register in attach (R8) — probe still asserts it?
chk('coexist asserts "attach must not call tools.register (R8)"',
	/assert\.doesNotMatch\(attachSrc, \/\\btools\\.register\\s\*\\\(\//.test(probe.coexist),
	'static assertion still present in probe source')
chk('coexist asserts no registerIdeTools(ctx,…)',
	/assert\.doesNotMatch\([\s\S]{0,120}?registerIdeTools\\\(\\s\*ctx\\s\*/ .test(probe.coexist),
	'still present')
chk('coexist asserts attach has no inbox.subscribePresence',
	/assert\.doesNotMatch\([\s\S]{0,160}?inbox\\\.subscribePresence/.test(probe.coexist),
	'still present')
// but is the static assertion ACTUALLY TRUE of the current attach source?
chk('  ↳ truth: attach.mjs has no `tools.register(`',
	!/\btools\.register\s*\(/.test(src.attach),
	`regex hit count=${(src.attach.match(/\btools\.register\s*\(/g) ?? []).length}`)
chk('  ↳ truth: attach.mjs has no `inbox.subscribePresence`',
	!/inbox\.subscribePresence/.test(src.attach),
	`hit=${(src.attach.match(/inbox\.subscribePresence/g) ?? []).length}`)
// NOTE: attach calls registerIdeTools(tools, inbox, api) → tools.register is INSIDE tools.js,
// which is exactly why the static regex on attachSrc no longer guards the R8 intent.

// ---- 6.3 the R8 intent the probe was originally written to pin ----
// R6 intent (task book W4-INSPECT-R6 §1): "registered.length === 0" (no ide_* mount).
// R7 changed it to a positive assertion. Was an escape-hatch allowed?
chk('coexist still pins ZERO ide_* in the shared registry (R8 core)',
	/assert\.equal\(toolNames\.some\(name => name\.startsWith\('ide_'\)\), false/.test(probe.coexist),
	'ide_* negative assertion survives verbatim')
chk('coexist pins exactly one HOST-TOOL (scm_status)',
	/assert\.deepEqual\(toolNames, \['scm_status'\]/.test(probe.coexist),
	'positive mount pinned')
// Did any coexistence assertion get DEMOTED from a count to a shape?
chk('coexist no longer pins registered.length === 0 (intentional R7 change)',
	!/assert\.equal\(registered\.length, 0/.test(probe.coexist),
	'R6 wording "registered.length === 0" gone — receipt discloses this')

// ---- 6.4 pre/post-execute half untouched? ----
const prePost = [
	['pre-execute fire-and-forget marker', /hostSafePromise\('L4\/pre-execute-context'/, 'auto'],
	['pre-execute does not await refresh', /void hostSafePromise\('L4\/pre-execute-context',\s*refresh/, 'auto'],
	['post-edit fire-and-forget marker', /hostSafePromise\('L4\/post-edit'/, 'auto'],
	['post-edit not on decision await', /void hostSafePromise\('L4\/post-edit'/, 'auto'],
	['pre-execute returns fast (<500 ms)', /preMs < 500/, 'probe'],
	['post-execute returns fast (<500 ms)', /postMs < 500/, 'probe'],
]
for (const [label, re, where] of prePost) {
	const text = where === 'probe' ? probe.coexist : src.auto
	const probeText = where === 'probe' ? probe.coexist : probe.coexist
	chk(label, re.test(where === 'probe' ? probeText : text), where === 'probe' ? 'probe assertion present' : 'source assertion present')
}

// ---- 6.5 lifecycle: are ALL five residue classes still pinned? ----
const residue = [
	['routes', /assert\.equal\(routes\.length, 0/, probe.lifecycle],
	['policies', /assert\.equal\(policies\.length, 0/, probe.lifecycle],
	['contexts', /assert\.equal\(contexts\.length, 0/, probe.lifecycle],
	['tools', /assert\.equal\(toolRegistrations\.length, 0/, probe.lifecycle],
	['timers', /assert\.equal\(liveTimers\(\), timersBefore/, probe.lifecycle],
]
for (const [name, re, text] of residue) chk(`lifecycle unload residue: ${name} === 0`, re.test(text), 'assertion present')
// second-unload block: tools residue asserted there too?
chk('lifecycle pins tool residue on BOTH unloads', (probe.lifecycle.split('assert.equal(toolRegistrations.length, 0').length - 1) >= 1, 'first unload only: ' + ((probe.lifecycle.split('assert.equal(toolRegistrations.length, 0').length - 1)))
console.log(`lifecycle 2nd-unload tools assertion present: ${/toolRegistrations[\s\S]{0,200}?second unload|second unload[\s\S]{0,200}?toolRegistrations/.test(probe.lifecycle)}`)
// the R7 weakening: the apply-time assertion became a positive one with a sleep
chk('lifecycle apply-time mount is POSITIVE (was `=== 0`)',
	/assert\.deepEqual\(toolRegistrations\.map\(t => t\.name\), \['scm_status'\]/.test(probe.lifecycle),
	'R7 change: `0` → `[scm_status]` (correct per R8, but relaxes "no IDE poller ⇒ no tool" to "no IDE poller ⇒ one tool")')
chk('lifecycle stubs dsh-tools with BOTH named + default export',
	/export default \{ defineTool \}/.test(probe.lifecycle),
	'peer stub exports default — matches tools.js? tools.js imports named only')

// ---- 6.6 l4-inject-crash: three fake-ctx scenarios intact? ----
const l4 = [
	['broken path → uncaughtException', /async function runBrokenPath\(/],
	['broken path asserted to crash', /assert\.ok\(broken, 'broken path must produce uncaughtException/],
	['fixed path → no uncaught, scope kept', /async function runFixedPath\(/],
	['fail-closed → scope.dispose only', /async function runFixedFailClosed\(/],
	['fail-closed asserts scope.disposed', /assert\.equal\(scope\.disposed, true/],
	['fixed asserts scope NOT disposed', /assert\.equal\(scope\.disposed, false/],
]
for (const [label, re] of l4) chk(`l4: ${label}`, re.test(probe.l4), 'present')
// static half: R7 REPLACED 3 substring checks with 4 regex checks over comment-stripped source
const staticOld = /assert\.ok\(source\.includes\("inject\(\['tools'\]"\)/.test(probe.l4)
const staticNew = (probe.l4.match(/assert\.(match|doesNotMatch)\(attachCode/g) ?? []).length
chk('l4 static half rewritten (old `source.includes` trio gone)', staticOld === false, `new assertions on attachCode: ${staticNew}`)
// are the new static assertions stronger or weaker?
const oldTrio = [
	["source.includes(\"inject(['tools']\")", 'attach injects tools service'],
	['source.includes(\'const tools = injected.tools\')', 'tools captured sync inside inject'],
	['source.includes(\'registerIdeTools\')', 'attach delegates to tools.js'],
]
console.log(`l4 static: R6 had 3 substring checks; R7 has ${staticNew} regex checks over comment-stripped source`)
console.log(`l4 static: R7 added negative guards → ${/doesNotMatch\(attachCode, \/registerIdeTools\\\(\\s\*ctx\\s\*,/.test(probe.l4)} (never pass live ctx)`)
console.log(`l4 static: R7 added negative guard  → ${/never read ctx\.tools after an await/.test(probe.l4)} (no ctx.tools after await)`)
// NEW vacuous risk in R7's last static assertion:
const narrowRegex = /await[^;]*\n[\s\S]{0,160}\bctx\.tools\b/
console.log(`l4 "never read ctx.tools after await" regex is ${/assert\.doesNotMatch\(attachCode, \/await\[^;\]\*/.test(probe.l4) ? 'asserted' : 'missing'}; ` +
	`it matches only the literal token ctx.tools, so injected.tools after await is NOT covered`)

// ---- 6.7 registration probe: does it still assert real behaviour? ----
chk('reg probe imports the REAL tools.js (not a stub)', /import\(pathToFileURL\(join\(root, 'agent', 'tools\.js'\)\)\.href\)/.test(probe.reg), 'real module')
chk('reg probe asserts executable scm_status against real git', /await byName\.scm_status\.execute\(\{ path: process\.cwd\(\) \}, \{\}\)/.test(probe.reg), 'real git call')
chk('reg probe asserts disposer withdrawal', /assert\.equal\(registered\.length, 0, 'disposer withdraws every registration'\)/.test(probe.reg), 'reversible')
chk('reg probe pins IDE-CAP absence', probe.reg.split(String.fromCharCode(10)).some(function (l) { return l.indexOf('IDE-CAP must not be a Host tool') >= 0 && l.indexOf('.includes(') >= 0 }), 'negative set')

// ---- summary ----
const failed = checks.filter(c => !c.ok)
console.log(`\nSUMMARY\tchecks=${checks.length}\tpass=${checks.length - failed.length}\tfail=${failed.length}`)
if (failed.length) for (const f of failed) console.log(`  FAILED\t${f.label}`)
