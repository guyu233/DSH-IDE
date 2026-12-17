#!/usr/bin/env node
/**
 * W4.1 P3 — kernel fake-adapter substitution (createKernel with two different
 * fake RuntimePort suites).
 *
 * Drives the same createKernel() with a success suite and a failure suite:
 *  - kernel reaches the outside only through ports (fake call counters)
 *  - success suite → getState().phase === 'launched'; teardown snapshot done
 *  - failure suite → phase:'install-failed' + the original error
 *  - kernel's static module closure contains no adapters/** / electron / @deepseek-ai/*
 *  - swapping the fake only swaps the RuntimePort object (no kernel file change)
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'

const here = dirname(fileURLToPath(import.meta.url))
const srcRoot = join(here, '..', 'src')
const kernelEntry = join(srcRoot, 'kernel', 'create.ts')

const { createKernel } = await import('../src/kernel/create.ts')

const clock = { now: () => 1_800_000_000_000 }
const trace = () => {}

function makeRuntime(suite) {
	const counts = { install: 0, launch: 0, stateWrite: 0, sampler: 0, isAlive: 0 }
	const state = { target: null, lastSurface: null, path: '/fake/startup-window.json' }
	const runtime = {
		process: {
			isAlive: () => { counts.isAlive += 1; return true },
			gracefulTerminate: () => true,
			forceKillTree: () => true,
			waitForExit: async () => true,
			createHandle: () => ({ terminate: () => {}, waitForExit: async () => true }),
			installHostExitHooks: () => () => {},
		},
		install: {
			installPrepare: async () => {
				counts.install += 1
				if (suite === 'failure') return { ok: false, error: 'fake install exploded' }
				return { ok: true, stamp: { appDir: '/fake/app', runtimeDir: '/fake/rt', electronVersion: '1.0.0', cliJs: '/fake/app/out/cli.js' } }
			},
			assertReadyStamp: () => ({ ok: true, stamp: { appDir: '/fake/app', runtimeDir: '/fake/rt', electronVersion: '1.0.0', cliJs: '/fake/app/out/cli.js' } }),
			ensureHostPeers: () => ({ ok: true, linked: [] }),
		},
		launch: {
			resolveLiveIdePid: () => null,
			launch: async () => { counts.launch += 1; return { pid: 5150, reused: false, kind: 'cold', userDataDir: '/fake/userdata', borrow: { runtimeDir: '/fake/rt' } } },
		},
		appDir: { resolve: () => '/fake/app' },
		state: {
			readStartupState: () => ({ ...state }),
			writeStartupState: (patch) => { counts.stateWrite += 1; Object.assign(state, patch); return { ok: true, target: state.target, lastSurface: state.lastSurface } },
			readBorrowManifest: () => null,
			userDataDir: () => '/fake/userdata',
			borrowManifestPath: () => '/fake/borrow-manifest.json',
		},
		sampler: { snapshot: async () => { counts.sampler += 1; return { diff: { ok: true, anomalies: [] }, samples: [], sampledAt: 1, watermarks: {} } } },
	}
	return { runtime, counts, state }
}

// ---- success suite -----------------------------------------------------
{
	const { runtime, counts } = makeRuntime('success')
	const kernel = createKernel({ runtime, clock, trace })
	assert.equal(typeof kernel.install, 'function')
	assert.ok(kernel.broker && typeof kernel.broker.ask === 'function', 'kernel.broker is the M4 inbox')

	const installed = await kernel.install('probe')
	assert.equal(installed.ok, true, 'success suite install ok')
	const started = await kernel.start('probe')
	assert.equal(started.ok, true, 'success suite start ok')
	assert.equal(kernel.getState().phase, 'launched', "success suite getState().phase === 'launched'")

	kernel.noteIdeSurfaceClosed()
	const snapshot = await kernel.snapshotResourceLedger()
	assert.ok(snapshot, 'sampler snapshot returned')
	await kernel.teardown('probe')

	assert.deepEqual(
		{ install: counts.install, launch: counts.launch, stateWrite: counts.stateWrite, sampler: counts.sampler },
		{ install: 1, launch: 1, stateWrite: 2, sampler: 1 },
		'fake RuntimePort counters: install 1, launch 1, state write 2, sampler 1',
	)
	assert.equal(kernel.getShutdown().done, true, 'success suite teardown snapshot done')
}

// ---- failure suite -----------------------------------------------------
{
	const { runtime, counts } = makeRuntime('failure')
	const kernel = createKernel({ runtime, clock, trace })
	const outcome = await kernel.install('probe')
	assert.equal(outcome.ok, false, 'failure suite install not ok')
	assert.equal(kernel.getState().phase, 'install-failed', "failure suite phase 'install-failed'")
	assert.equal(kernel.getState().error, 'fake install exploded', 'failure suite carries the original error')
	assert.equal(counts.install, 1, 'failure suite install port called once')
}

// ---- kernel static module closure: no adapters / electron / dsh --------
{
	const seen = new Set([kernelEntry])
	const processed = new Set()
	const stack = [kernelEntry]
	const violations = []
	const walkNode = (node, file) => {
		if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier) {
			const spec = node.moduleSpecifier.text
			if (spec.startsWith('.')) {
				let t = resolve(dirname(file), spec)
				if (!t.endsWith('.ts')) t += '.ts'
				if (!seen.has(t)) { seen.add(t); stack.push(t) }
			} else if (spec === 'electron' || spec.startsWith('@deepseek-ai/')) {
				violations.push(file + ': ' + spec)
			} else if (spec.startsWith('node:') && spec !== 'node:crypto') {
				violations.push(file + ': ' + spec)
			}
		}
		if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword && node.arguments[0] && ts.isStringLiteral(node.arguments[0])) {
			const spec = node.arguments[0].text
			if (spec.includes('adapters/')) violations.push(file + ': dynamic ' + spec)
		}
		ts.forEachChild(node, (c) => walkNode(c, file))
	}
	while (stack.length) {
		const file = stack.pop()
		if (processed.has(file)) continue
		processed.add(file)
		const sf = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true)
		walkNode(sf, file)
	}
	assert.deepEqual(violations, [], 'kernel closure must not import adapters/electron/dsh: ' + violations.join(', '))
	const closure = [...seen]
	assert.ok(closure.length > 5, 'kernel closure walked: ' + closure.length + ' files')
	for (const f of closure) {
		assert.equal(f.includes(join('src', 'adapters')), false, 'kernel closure has an adapters file: ' + f)
	}
	console.log('OK kernel fake adapters: both suites through the same createKernel, ' + closure.length + ' kernel files in closure')
}
