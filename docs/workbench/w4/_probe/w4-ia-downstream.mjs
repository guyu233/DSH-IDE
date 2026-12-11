#!/usr/bin/env node
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { performance } from 'node:perf_hooks'
import { createInbox } from '../../../../dsh-ide-plugin/agent/inbox.mjs'
import { resolveAppDir } from '../../../../dsh-ide-plugin/launch/app-dir.mjs'

const results = []
const now = () => Number(performance.now().toFixed(3))
async function run(name, expected, fn) {
	const t0 = now()
	try {
		const actual = await fn()
		results.push({ case: name, expected, actual, verdict: '符合契约', ms: now() - t0 })
	} catch (error) {
		results.push({ case: name, expected, actual: `${error.name}: ${error.message}`, verdict: '违反契约', ms: now() - t0 })
	}
}
const appDir = process.cwd()
const fakePluginRoot = join(appDir, 'dsh-ide-plugin')
const env = { DSH_IDE_APP_DIR: '' }
const fixtured = resolveAppDir({ configured: '', pluginRoot: fakePluginRoot, env })
const valid = resolveAppDir({ configured: appDir, pluginRoot: fakePluginRoot, env })

await run('IA-50 appDir="" 下游 resolveAppDir', '配置层接受空串；下游 falsy 回退到 env/pluginRoot/checkout 发现，不产生空路径启动', async () => {
	assert.equal(fixtured, appDir)
	assert.equal(valid, appDir)
	return `configuredEmpty=>${fixtured}; configuredValid=>${valid}`
})

await run('IA-51 appDir 10k 下游 isAppDir', '超长字符串被 resolveAppDir 尝试后安全回退，不抛 fs 名称过长异常', async () => {
	const long = 'a'.repeat(10_000)
	const actual = resolveAppDir({ configured: long, pluginRoot: fakePluginRoot, env })
	assert.equal(actual, appDir)
	return `resolved=${actual}`
})

await run('IA-52 appDir 含 NUL 下游 resolveAppDir', 'NUL 配置不应直接以非法路径传给 fs/launch；记录是否抛 ERR_INVALID_ARG_VALUE', async () => {
	const value = 'D:/app\u0000evil'
	let outcome
	try {
		outcome = resolveAppDir({ configured: value, pluginRoot: fakePluginRoot, env })
	} catch (error) {
		outcome = `THREW:${error.code}:${error.message}`
	}
	return `outcome=${outcome}`
})

await run('IA-53 ask disposed 后调用', '已 dispose 的 inbox.ask 立即 reject，错误含 disposed', async () => {
	const inbox = createInbox({ askTimeoutMs: 5000 })
	inbox.dispose()
	let result
	try {
		await inbox.ask('ide.context', {}, { timeoutMs: 5000 })
		result = 'resolved'
	} catch (error) {
		result = `rejected:${error.message}`
	}
	assert.match(result, /disposed/)
	return result
})

await new Promise(resolve => setImmediate(resolve))
console.log(JSON.stringify(results, null, 2))
