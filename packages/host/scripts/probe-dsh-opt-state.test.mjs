#!/usr/bin/env node
/**
 * AO-17 P2 batch 39 — S1–S6 state-aware whole-stack sampling entry (plan 33 §9.1 / §12.4).
 *
 * Offline, deterministic checks for the pieces scripts/dsh-opt-env.mjs gained:
 *  1. WHOLE_STACK_STATES defines the six states; the idle-CPU budget applies to S1/S2/S4/S6 only.
 *  2. normaliseWholeStackState / classifyWholeStackState: every state, plus null on undecidable input.
 *  3. wholeStackStateExpectation: cross-checks a sample against the state it was labelled with
 *     (S4 with LSH sessions is an S5 contradiction; idle states over the 0.8% CPU budget fail).
 *  4. wholeStackStateSample: real S1 capture on this machine (no idePid → zero IDE processes), the
 *     additive stackPids pid set, lshSessions derived from the pool stats, and the S5 accounting.
 *  5. CLI usage line + static wiring (stackPids in wholeStackMetrics, --whole-stack-state flag).
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const envPath = join(here, '..', '..', '..', 'scripts', 'dsh-opt-env.mjs')
const mod = await import(new URL('../../../scripts/dsh-opt-env.mjs', import.meta.url).href)
const src = readFileSync(envPath, 'utf8')

// 1. definitions
const states = mod.WHOLE_STACK_STATES
assert.deepEqual(Object.keys(states), ['S1', 'S2', 'S3', 'S4', 'S5', 'S6'])
for (const st of ['S1', 'S2', 'S4', 'S6']) assert.equal(states[st].countInIdleBudget, true, st + ' is an idle-budget state')
for (const st of ['S3', 'S5']) assert.equal(states[st].countInIdleBudget, false, st + ' is accounted separately')
assert.equal(states.S4.budget, 's4')
assert.equal(states.S5.budget, 's5')
assert.match(states.S4.label, /windowless core idle/i)
console.log('OK ao17-p2 batch39 states: S1–S6 defined; idle-CPU budget on S1/S2/S4/S6 only; S4/S5 have their own budget class')

// 2. normalise + classify
assert.equal(mod.normaliseWholeStackState(' s4 '), 'S4')
assert.equal(mod.normaliseWholeStackState('S6'), 'S6')
assert.equal(mod.normaliseWholeStackState('S7'), null)
assert.equal(mod.normaliseWholeStackState(undefined), null)
assert.equal(mod.classifyWholeStackState({ windowCount: 2, ideAlive: true }), 'S3')
assert.equal(mod.classifyWholeStackState({ windowCount: 3, ideAlive: true }), 'S3')
assert.equal(mod.classifyWholeStackState({ windowCount: 1, ideAlive: true }), 'S2')
assert.equal(mod.classifyWholeStackState({ windowCount: 1, ideAlive: false }), null)
assert.equal(mod.classifyWholeStackState({ windowCount: 0, ideAlive: true, lshSessions: 2 }), 'S5')
assert.equal(mod.classifyWholeStackState({ windowCount: 0, ideAlive: true, lshSessions: 0 }), 'S4')
assert.equal(mod.classifyWholeStackState({ windowCount: 0, ideAlive: true }), null)
assert.equal(mod.classifyWholeStackState({ windowCount: 0, ideAlive: false, hasRunBefore: false }), 'S1')
assert.equal(mod.classifyWholeStackState({ windowCount: 0, ideAlive: false, hasRunBefore: true }), 'S6')
assert.equal(mod.classifyWholeStackState({ windowCount: 0, ideAlive: false }), null)
assert.equal(mod.classifyWholeStackState({}), null)
assert.equal(mod.classifyWholeStackState(undefined), null)
console.log('OK ao17-p2 batch39 classify: S1–S6 from windowCount/ideAlive/lshSessions/hasRunBefore; undecidable → null (never guessed)')

// 3. expectation cross-check
const okS1 = mod.wholeStackStateExpectation('S1', { ideProcesses: 0, lshSessions: 0, idleCpuPercentOfOneCore: 0.1 })
assert.equal(okS1.ok, true); assert.deepEqual(okS1.reasons, [])
const badS4 = mod.wholeStackStateExpectation('S4', { ideProcesses: 1, lshSessions: 2, idleCpuPercentOfOneCore: 0.2 })
assert.equal(badS4.ok, false); assert.match(badS4.reasons.join(' '), /expects LSH\/language servers to be gone.*observed 2 session/)
const badCpu = mod.wholeStackStateExpectation('S2', { ideProcesses: 3, lshSessions: 0, idleCpuPercentOfOneCore: 1.2 })
assert.equal(badCpu.ok, false); assert.match(badCpu.reasons.join(' '), /exceeds the 0.8% idle budget/)
const s5Cpu = mod.wholeStackStateExpectation('S5', { ideProcesses: 2, lshSessions: 1, idleCpuPercentOfOneCore: 12 })
assert.equal(s5Cpu.ok, true, 'S5 is accounted separately: the idle CPU budget does not apply')
const s3Cpu = mod.wholeStackStateExpectation('S3', { ideProcesses: 8, lshSessions: 0, idleCpuPercentOfOneCore: 1.2 })
assert.equal(s3Cpu.ok, true, 'S3 is a per-window increment state: the idle CPU budget does not apply')
const badS5 = mod.wholeStackStateExpectation('S5', { ideProcesses: 2, lshSessions: 0 })
assert.equal(badS5.ok, false); assert.match(badS5.reasons.join(' '), /expects at least one active LSH/)
const unknown = mod.wholeStackStateExpectation('S9', {})
assert.equal(unknown.ok, false); assert.match(unknown.reasons[0], /unknown whole-stack state/)
const s1Zero = mod.wholeStackStateExpectation('S1', { ideProcesses: 2, lshSessions: 0 })
assert.equal(s1Zero.ok, false, 'S1/S6 with IDE processes is a contradiction')
console.log('OK ao17-p2 batch39 expectation: S4+LSH→S5 contradiction; idle-state CPU>0.8% fails; S3/S5 exempt; unknown state fails')

// 4. state-aware sampler (real S1 capture on this machine; idePid omitted → zero IDE processes)
await assert.rejects(() => mod.wholeStackStateSample({ state: 'S9' }), /state must be one of S1\.\.S6/)
const s1 = await mod.wholeStackStateSample({ state: 'S1', lshStats: { sessions: 0, tsSessions: 0 } })
assert.equal(s1.state, 'S1')
assert.equal(s1.budgetClass, 'idle'); assert.equal(s1.countInIdleBudget, true)
assert.equal(s1.ide.processCount, 0)
assert.equal(s1.lshSessions, 0)
assert.ok(Array.isArray(s1.stackPids), 'wholeStackMetrics exposes the deduped stack pid set')
assert.equal(s1.expectation.ok, true, JSON.stringify(s1.expectation.reasons))
assert.ok(typeof s1.sampledAt === 'string')
const s5 = await mod.wholeStackStateSample({ state: 'S5', lshStats: { sessions: 1, tsSessions: 1 } })
assert.equal(s5.lshSessions, 2, 'lshSessions = LSP sessions + tsSessions')
assert.equal(s5.budgetClass, 's5'); assert.equal(s5.countInIdleBudget, false)
assert.equal(s5.expectation.ok, true, JSON.stringify(s5.expectation.reasons))
assert.equal(s5.lshStats.sessions, 1)
const s1NoStats = await mod.wholeStackStateSample({ state: 'S1' })
assert.equal(s1NoStats.lshSessions, null)
assert.equal(s1NoStats.expectation.ok, false, 'no LSH observation → the zero-LSH claim is not verified')
assert.match(s1NoStats.expectation.reasons.join(' '), /lshSessions not observed/)
console.log('OK ao17-p2 batch39 sampler: S1 real capture → state/label/budget, stackPids, lshSessions from pool stats, expectation ok; missing LSH stats → not verified')

// 5. static wiring
assert.match(src, /stackPids: \[\.\.\.new Set\(\[\.\.\.ideRows, \.\.\.hostRows, \.\.\.desktopRows\]\.map\(\(r\) => Number\(r\.Id\)\)\)\],/)
assert.match(src, /export function classifyWholeStackState\(signals\)/)
assert.match(src, /export async function wholeStackStateSample\(/)
assert.match(src, /--whole-stack-state S1\.\.S6/)
assert.match(src, /wholeStackStateSample\(\{ state: arg\('--whole-stack-state'\)/)
console.log('OK ao17-p2 batch39 static: stackPids wiring, exported classifier/sampler and CLI flag present')
