import assert from 'node:assert/strict'
import test from 'node:test'
import { mkdirSync, rmSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'
import { chromium } from 'playwright-core'

const testsDir = dirname(fileURLToPath(import.meta.url))
const artifactDir = join(testsDir, '.playwright-tmp')

const wait = ms => new Promise(resolve => setTimeout(resolve, ms))

async function bundleComposeShell() {
	const result = await build({
		stdin: {
			contents: [
				"import * as React from 'react'",
				"import * as ReactDOMClient from 'react-dom/client'",
				"import { ComposeShell } from '../src/client/ComposeShell.tsx'",
				'globalThis.DSHRegression = { React, ReactDOMClient, ComposeShell }',
			].join('\n'),
			resolveDir: testsDir,
			sourcefile: join(testsDir, 'compose-shell-regression-entry.tsx'),
			loader: 'tsx',
		},
		bundle: true,
		format: 'iife',
		platform: 'browser',
		target: 'es2022',
		jsx: 'automatic',
		define: { 'process.env.NODE_ENV': '"development"' },
		write: false,
		logLevel: 'silent',
	})
	const output = result.outputFiles?.[0]
	assert.ok(output, 'esbuild did not emit a JavaScript bundle')
	return output.text
}

async function mountShell(page) {
	await page.setContent(`
		<!doctype html>
		<html><body style="margin:0">
			<div id="sidebar-host" style="position:relative;width:280px;height:320px;overflow:hidden">
				<div data-dsh-canvas="sidebar" style="position:relative;width:100%;height:100%;overflow:hidden"></div>
			</div>
			<div id="main-host" style="position:absolute;left:280px;top:0;width:900px;height:320px;overflow:hidden">
				<div data-dsh-canvas="main" style="position:relative;width:100%;height:100%;overflow:hidden"></div>
			</div>
			<div id="root"></div>
		</body></html>
	`)

	await page.addScriptTag({ content: await bundleComposeShell() })

	await page.evaluate(() => {
		const { React, ReactDOMClient, ComposeShell } = globalThis.DSHRegression
		const listeners = new Set()
		globalThis.__DSH_IDE_CANVAS__ = {
			sidebar: document.querySelector('[data-dsh-canvas="sidebar"]'),
			main: document.querySelector('[data-dsh-canvas="main"]'),
			subscribe(listener) {
				listeners.add(listener)
				return () => { listeners.delete(listener) }
			},
		}
		const renderSlot = name => React.createElement('div', { 'data-test-slot': name }, name)
		const usePanelInfo = selector => selector({ activePanelId: 'conversation' })
		const actions = { setSidebar() {}, setViewportWidth() {} }
		ReactDOMClient.createRoot(document.getElementById('root')).render(
			React.createElement(ComposeShell, { renderSlot, usePanelInfo, actions }),
		)
	})

	await page.waitForFunction(() => !!document.querySelector('[data-dsh-canvas-slot="main"]'))
	await page.waitForFunction(() => !!document.querySelector('[data-dsh-canvas-slot="sidebar"]'))
	// Portal wrappers must expose official data-slot so ViewPane getBlock() clears skeletons.
	await page.waitForFunction(() => {
		const mainCanvas = document.querySelector('[data-dsh-canvas="main"]')
		const sideCanvas = document.querySelector('[data-dsh-canvas="sidebar"]')
		return !!mainCanvas?.querySelector('[data-slot="main"]')
			&& !!sideCanvas?.querySelector('[data-slot="sidebar"]')
			&& !document.querySelector('[data-dsh-compose-park] [data-slot="main"]')
	})
	await wait(250)
}

async function readGeometry(page) {
	return page.evaluate(() => {
		const slot = name => document.querySelector(`[data-dsh-canvas-slot="${name}"]`)
		const canvas = name => document.querySelector(`[data-dsh-canvas="${name}"]`)
		const host = name => document.getElementById(`${name}-host`)
		const info = name => {
			const element = slot(name)
			const target = canvas(name)
			const rect = element?.getBoundingClientRect()
			return {
				slotWidthStyle: element?.style.width ?? null,
				slotRectWidth: rect ? Math.round(rect.width) : null,
				canvasClientWidth: target?.clientWidth ?? null,
				hostClientWidth: host(name)?.clientWidth ?? null,
				canvasCssWidth: target ? getComputedStyle(target).width : null,
				canvasPosition: target?.style.position ?? null,
				canvasWidthStyle: target?.style.width ?? null,
				canvasTransform: target?.style.transform ?? null,
			}
		}
		return {
			main: info('main'),
			sidebar: info('sidebar'),
			activeSash: !!document.querySelector('.monaco-sash.active'),
		}
	})
}

function checkGeometry(state, phase, failures) {
	for (const name of ['main', 'sidebar']) {
		const actual = state[name]
		if (actual.slotWidthStyle !== '100%') {
			failures.push(`${phase}: ${name} slot width style is ${JSON.stringify(actual.slotWidthStyle)}, expected '100%'`)
		}
		if (actual.canvasPosition === 'absolute') {
			failures.push(`${phase}: ${name} canvas is frozen with position:absolute`)
		}
		if (/scaleX\(/.test(actual.canvasTransform ?? '')) {
			failures.push(`${phase}: ${name} canvas is frozen with transform ${JSON.stringify(actual.canvasTransform)}`)
		}
		if (actual.slotRectWidth !== null && actual.hostClientWidth !== null && Math.abs(actual.slotRectWidth - actual.hostClientWidth) > 1) {
			failures.push(`${phase}: ${name} slot renders ${actual.slotRectWidth}px but its canvas host is ${actual.hostClientWidth}px`)
		}
	}
}

test('compose-shell slots fill canvases through an active sash resize', async t => {
	mkdirSync(artifactDir, { recursive: true })
	if (!process.env.TEMP) process.env.TEMP = artifactDir
	if (!process.env.TMP) process.env.TMP = artifactDir
	const launchOptions = { channel: 'chrome', headless: true }
	if (process.platform === 'win32' && !process.env.ProgramFiles) {
		launchOptions.executablePath = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
	}
	let browser
	try {
		browser = await chromium.launch(launchOptions)
	} catch (error) {
		t.skip(`no Chromium available: ${String(error.message).split('\n')[0]}`)
		return
	}
	try {
		const page = await browser.newPage()
		await mountShell(page)

		const failures = []
		const settled = await readGeometry(page)
		checkGeometry(settled, 'settled', failures)

		await page.evaluate(() => {
			document.getElementById('main-host').style.width = '620px'
			document.getElementById('sidebar-host').style.width = '220px'
			const sash = document.createElement('div')
			sash.className = 'monaco-sash active'
			document.body.appendChild(sash)
		})
		await wait(50)
		const dragging = await readGeometry(page)
		if (!dragging.activeSash) failures.push('dragging: active sash fixture was not present')
		checkGeometry(dragging, 'dragging', failures)

		await page.evaluate(() => document.querySelector('.monaco-sash')?.classList.remove('active'))
		await wait(150)
		const released = await readGeometry(page)
		checkGeometry(released, 'released', failures)

		assert.deepEqual(failures, [], [
			'Expected both compose-shell slots to remain 100% width and never freeze the observed canvas.',
			`settled=${JSON.stringify(settled)}`,
			`dragging=${JSON.stringify(dragging)}`,
			`released=${JSON.stringify(released)}`,
			...failures,
		].join('\n'))
	} finally {
		await browser.close()
		rmSync(artifactDir, { recursive: true, force: true })
	}
})