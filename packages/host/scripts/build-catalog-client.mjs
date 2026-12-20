#!/usr/bin/env node
/**
 * H16=B / H26=A — build catalog/client.js from the TS sources with esbuild 0.27.2.
 *
 * DSH's plugin loader takes ONE path from exports["./client"], reads the whole
 * file and injects it as a combo script. So the output stays a single-file IIFE
 * (not an ES module). catalog/src/*.ts are concatenated in fixed order, then
 * esbuild transforms them to a single IIFE.
 *
 * client.js is a generated artifact (not in git): run this before validating or
 * packing (dsh:quality / build-plugin do).
 *
 * Usage: node packages/host/scripts/build-catalog-client.mjs [--check]
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const pluginRoot = join(here, '..')
const catalogDir = join(pluginRoot, 'catalog')
const srcDir = join(catalogDir, 'src')
const target = join(catalogDir, 'client.js')
const require = createRequire(join(pluginRoot, '..', '..', 'package.json'))
const esbuild = require('esbuild')

// Fixed concatenation order (was the seam table).
const PARTS = ['00-prelude.ts', '10-i18n.ts', '20-workspace-launch.ts', '30-catalog-ui.ts', '40-composer.ts', '50-face-dnd.ts', '60-bridge-apply.ts']

// Wave 3 (M5): pure browser helpers now have ONE canonical home in the
// Workbench surfaces. The Desktop catalog is a single-file IIFE, so the same
// TypeScript sources are embedded here at build time (module syntax stripped;
// they live inside the outer IIFE of 00-prelude/60-bridge-apply). No runtime
// import crosses the Host <-> Workbench boundary; C1-C4 are untouched.
const EMBEDS = {
	'30-catalog-ui.ts': [
		'packages/workbench/src/vs/dsh/surfaces/settings/browser/settingsSectionUi.ts',
	],
	'40-composer.ts': [
		'packages/workbench/src/vs/dsh/surfaces/conversation/browser/composerDom.ts',
	],
	'50-face-dnd.ts': [
		'packages/workbench/src/vs/dsh/surfaces/conversation/browser/ideMimeDnd.ts',
	],
}

function stripModuleSyntax(source) {
	return source
		.split('\n')
		.filter((line) => !/^declare\s/.test(line))
		.join('\n')
		.replace(/^export\s+(?=(?:async\s+)?function\b|const\b|let\b|class\b|interface\b|type\b)/gm, '')
}

const pluginRepoRoot = join(pluginRoot, '..', '..')

// Wave 3 (WB-Q16): build-time route reconciliation. The runtime C1 table stays
// `packages/workbench/src/vs/platform/dsh/common/dshProtocol.ts`; the Desktop
// catalog bundle carries four string literals. Verify them here (fail-closed)
// so the build-time copy can never drift from the C1 table. No runtime import
// crosses the boundary.
function readCatalogRouteExpectations() {
	const protocolPath = join(pluginRepoRoot, 'packages', 'workbench', 'src', 'vs', 'platform', 'dsh', 'common', 'dshProtocol.ts')
	const protocol = readFileSync(protocolPath, 'utf8')
	const rootMatch = protocol.match(/export const DSH_SESSION_ROOT = '([^']+)';/)
	if (!rootMatch) {
		console.error('build-catalog-client: dshProtocol.ts is missing DSH_SESSION_ROOT')
		process.exit(1)
	}
	const root = rootMatch[1]
	const routes = {}
	for (const [key, entry] of Object.entries({ launch: 'launch', startup: 'startup', editorAi: 'editorAi', bus: 'bus' })) {
		const match = protocol.match(new RegExp('\\b' + entry + ':\\s*`\\$\\{DSH_SESSION_ROOT\\}/([^`]+)`'))
		if (!match) {
			console.error('build-catalog-client: dshProtocol.ts DSH_SESSION.' + entry + ' is missing')
			process.exit(1)
		}
		routes[key] = `${root}/${match[1]}`
	}
	return routes
}

function verifyCatalogRoutes() {
	const routes = readCatalogRouteExpectations()
	const expected = [
		{ file: '00-prelude.ts', constant: 'LAUNCH_ROUTE', route: 'launch' },
		{ file: '00-prelude.ts', constant: 'STARTUP_ROUTE', route: 'startup' },
		{ file: '00-prelude.ts', constant: 'EDITOR_AI_ROUTE', route: 'editorAi' },
		{ file: '50-face-dnd.ts', constant: 'DSH_IDE_BUS_ROUTE', route: 'bus' },
	]
	for (const row of expected) {
		const text = readFileSync(join(srcDir, row.file), 'utf8')
		const literal = text.match(new RegExp('const ' + row.constant + " = '([^']+)'"))
		if (!literal) {
			console.error('build-catalog-client: catalog route constant missing: ' + row.constant + ' in ' + row.file)
			process.exit(1)
		}
		if (literal[1] !== routes[row.route]) {
			console.error('build-catalog-client: catalog route drift: ' + row.constant + ' = ' + literal[1] + ' but DSH_SESSION.' + row.route + ' = ' + routes[row.route])
			process.exit(1)
		}
	}
}

function readPart(part) {
	const own = readFileSync(join(srcDir, part), 'utf8')
	const embedded = (EMBEDS[part] ?? [])
		.map((rel) => {
			const abs = join(pluginRepoRoot, rel)
			if (!existsSync(abs)) {
				console.error('build-catalog-client: missing embedded Workbench source ' + rel)
				process.exit(1)
			}
			return '\n// ---- embedded from Workbench: ' + rel + ' ----\n' + stripModuleSyntax(readFileSync(abs, 'utf8')) + '\n// ---- end embedded ----\n'
		})
		.join('')
	return own + embedded
}

for (const part of PARTS) {
	if (!existsSync(join(srcDir, part))) {
		console.error('build-catalog-client: missing source part ' + part)
		process.exit(1)
	}
}

const source = PARTS.map(readPart).join('\n')
verifyCatalogRoutes()
const out = await esbuild.transform(source, { loader: 'ts', format: 'iife', platform: 'browser', target: 'es2020', legalComments: 'inline', charset: 'utf8' })
// House style (probe-runtime-style): tab indent + no statement-terminating semicolons.
// esbuild formats with 2-space indent; re-indent the generated text without changing JS.
const built = out.code
	.split('\n')
	.map((line) => {
		let outLine = line.replace(/^( +)/, (m) => '\t'.repeat(Math.floor(m.length / 2)) + (m.length % 2 ? ' ' : ''))
		if (/;\s*$/.test(outLine) && !/^\s*(\/\/|\*|\/\*)/.test(outLine)) outLine = outLine.replace(/;\s*$/, '')
		return outLine
	})
	.join('\n')


if (process.argv.includes('--check')) {
	if (!existsSync(target) || readFileSync(target, 'utf8') !== built) {
		console.error('build-catalog-client: catalog/client.js is stale — run node packages/host/scripts/build-catalog-client.mjs')
		process.exit(1)
	}
	console.log('build-catalog-client: catalog/client.js up to date (' + Buffer.byteLength(built) + ' B)')
	process.exit(0)
}

writeFileSync(target, built, 'utf8')
console.log('build-catalog-client: wrote catalog/client.js from ' + PARTS.length + ' TS parts (' + Buffer.byteLength(built) + ' B)')
