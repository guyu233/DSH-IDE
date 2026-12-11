// W4-REV C1: subprocess exit observation for an unanswered ask followed by dispose.
// A hung timer would keep the child alive past the wall-clock timeout.
// Run with an isolated DSH_HOME exported by the caller.
import { spawn } from 'node:child_process'

const child = spawn(process.execPath, ['--input-type=module', '-e', `
import { createInbox } from 'file:///D:/DSH-IDE/dsh-ide-plugin/agent/inbox.mjs'
const inbox = createInbox({ noTakerGraceMs: 30000, askTimeoutMs: 30000 })
const ask = inbox.ask('ide.context', {})
ask.then(() => {}, () => {})
inbox.dispose()
console.log('ASK_DISPOSED')
`], { env: { ...process.env }, stdio: ['ignore', 'pipe', 'pipe'] })

let stdout = ''
let stderr = ''
child.stdout.on('data', (chunk) => { stdout += chunk.toString() })
child.stderr.on('data', (chunk) => { stderr += chunk.toString() })
const started = Date.now()
const timer = setTimeout(() => {
	console.log(`C1.SUBPROCESS HANG after ${Date.now() - started}ms; killing`)
	child.kill('SIGKILL')
}, 25_000)
const code = await new Promise((resolve) => child.on('close', resolve))
clearTimeout(timer)
const elapsed = Date.now() - started
console.log(`C1.SUBPROCESS code=${code} elapsedMs=${elapsed} stdout=${JSON.stringify(stdout.trim())} stderr=${JSON.stringify(stderr.trim())}`)
if (code !== 0 || elapsed >= 25_000 || !stdout.includes('ASK_DISPOSED')) process.exitCode = 1
else console.log('C1 PASS natural process exit with no orphan timer')
