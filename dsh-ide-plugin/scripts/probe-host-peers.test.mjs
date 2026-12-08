#!/usr/bin/env node
/**
 * Host peer wiring: relative candidates, connect into plugin node_modules,
 * no hardcoded Desktop path literals.
 */
import assert from 'node:assert/strict'
import {
	existsSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
	asarReexportSpecifier,
	connectPeerPackage,
	ensureHostPeers,
	isInsideAsar,
	peerAlreadyResolvable,
	peerLocallyWired,
	peerLinkPath,
	peerRelativeCandidates,
	resolvePeerCandidate,
	writeAsarReexportShim,
} from '../launch/host-peers.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const src = readFileSync(join(root, 'launch/host-peers.mjs'), 'utf8')
const index = readFileSync(join(root, 'index.js'), 'utf8')
const attach = readFileSync(join(root, 'agent/attach.mjs'), 'utf8')
const install = readFileSync(join(root, 'launch/install-prepare.mjs'), 'utf8')
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))

assert.ok(pkg.peerDependencies?.['@deepseek-ai/dsh-tools'], 'dsh-tools must stay a peerDependency')
assert.match(index, /ensureHostPeers/)
assert.match(index, /host peers required before apply/, 'missing peers must fail closed on apply')
assert.match(install, /ensureHostPeers/)
assert.match(attach, /import\(['"]\.\/tools\.js['"]\)/, 'tools.js must load lazily after peers')
assert.doesNotMatch(attach, /from ['"]\.\/tools\.js['"]/, 'no static tools.js import in attach')
assert.match(attach, /const tools = injected\.tools/, 'tools captured sync inside inject')
assert.match(attach, /scope\.dispose/, 'tools load failure disposes plugin scope')
assert.doesNotMatch(attach, /\bqueueMicrotask\s*\(/, 'no Host-fatal queueMicrotask call')
assert.doesNotMatch(src, /Programs\\DeepSeek|LOCALAPPDATA\\Programs/, 'no hardcoded Desktop path')

const rels = peerRelativeCandidates(['@deepseek-ai', 'dsh-tools'])
assert.ok(rels.some((row) => row.join('/') === 'resources/app.asar/dsh/node_modules/@deepseek-ai/dsh-tools'))
assert.ok(rels.some((row) => row.join('/') === 'resources/app.asar.unpacked/dsh/node_modules/@deepseek-ai/dsh-tools'))
assert.ok(isInsideAsar(join('C:', 'x', 'resources', 'app.asar', 'dsh', 'node_modules', '@deepseek-ai', 'dsh-tools')))
assert.equal(isInsideAsar(join('C:', 'x', 'resources', 'app.asar.unpacked', 'dsh', 'node_modules', 'foo')), false)

const fixture = mkdtempSync(join(tmpdir(), 'dsh-ide-host-peers-'))
try {
	const desktop = join(fixture, 'DesktopRoot')
	const peerPkg = join(desktop, 'resources', 'app.asar.unpacked', 'dsh', 'node_modules', '@deepseek-ai', 'dsh-tools')
	mkdirSync(peerPkg, { recursive: true })
	writeFileSync(join(peerPkg, 'package.json'), JSON.stringify({
		name: '@deepseek-ai/dsh-tools',
		version: '0.2.3-alpha.4',
		type: 'module',
		main: './index.js',
	}), 'utf8')
	writeFileSync(join(peerPkg, 'index.js'), 'export function defineTool(x) { return x }\n', 'utf8')

	assert.equal(
		resolvePeerCandidate({
			root: desktop,
			rel: ['resources', 'app.asar.unpacked', 'dsh', 'node_modules', '@deepseek-ai', 'dsh-tools'],
		}),
		peerPkg,
	)

	const pluginRoot = join(fixture, 'plugin')
	mkdirSync(pluginRoot, { recursive: true })
	writeFileSync(join(pluginRoot, 'package.json'), JSON.stringify({
		name: 'dsh-ide-fixture',
		type: 'module',
		peerDependencies: { '@deepseek-ai/dsh-tools': '^0.2.3-alpha.4' },
	}), 'utf8')

	assert.equal(peerAlreadyResolvable(pluginRoot, '@deepseek-ai/dsh-tools'), false)
	assert.equal(peerLocallyWired(pluginRoot, '@deepseek-ai/dsh-tools'), false)
	const dest = peerLinkPath(pluginRoot, '@deepseek-ai/dsh-tools')
	const action = connectPeerPackage(peerPkg, dest)
	assert.ok(['symlink-rel', 'junction', 'copy', 'asar-reexport'].includes(action), `unexpected action ${action}`)
	assert.ok(existsSync(join(dest, 'package.json')))
	assert.equal(peerLocallyWired(pluginRoot, '@deepseek-ai/dsh-tools'), true)
	assert.equal(peerAlreadyResolvable(pluginRoot, '@deepseek-ai/dsh-tools'), true)
	// Host-resolvable alone must not skip materialize — wipe local wire and re-ensure.
	rmSync(dest, { recursive: true, force: true })
	assert.equal(peerLocallyWired(pluginRoot, '@deepseek-ai/dsh-tools'), false)

	// asar-style: write re-export shim with relative import text (no absolute path)
	const asarish = join(fixture, 'asar-root', 'resources', 'app.asar', 'dsh', 'node_modules', '@deepseek-ai', 'dsh-tools')
	mkdirSync(asarish, { recursive: true })
	writeFileSync(join(asarish, 'package.json'), JSON.stringify({
		name: '@deepseek-ai/dsh-tools',
		version: '0.2.3-alpha.4',
		type: 'module',
		main: './lib/index.js',
	}), 'utf8')
	mkdirSync(join(asarish, 'lib'), { recursive: true })
	writeFileSync(join(asarish, 'lib', 'index.js'), 'export function defineTool(x) { return x }\n', 'utf8')
	assert.equal(isInsideAsar(join(asarish, 'lib', 'index.js')), true)
	const shimDest = join(fixture, 'shim-plugin', 'node_modules', '@deepseek-ai', 'dsh-tools')
	const shimAction = writeAsarReexportShim(asarish, shimDest)
	assert.equal(shimAction, 'asar-reexport')
	const shimBody = readFileSync(join(shimDest, 'index.js'), 'utf8')
	assert.match(shimBody, /export \{ default \} from "/, 'asar shim must re-export default')
	assert.match(shimBody, /export \* from "/, 'asar shim must re-export named')
	// Same-volume fixture without spaces → relative specifier
	assert.doesNotMatch(shimBody, /file:\/\//, 'same-volume shim should stay relative')
	assert.doesNotMatch(shimBody, /[A-Za-z]:\\/, 'shim must not embed a drive-absolute path')

	// Desktop install path with spaces must use file:// (not a broken relative path)
	const spaced = asarReexportSpecifier(
		join(fixture, 'spaced-plugin', 'node_modules', '@deepseek-ai', 'dsh-tools'),
		join(fixture, 'DeepSeek Harness', 'resources', 'app.asar', 'dsh', 'node_modules', '@deepseek-ai', 'dsh-tools', 'lib', 'index.js'),
	)
	assert.match(spaced, /^file:\/\//, 'spaced Desktop path must be file://')
	assert.doesNotMatch(spaced, /DeepSeek Harness/, 'file URL must percent-encode spaces')

	const ensured = ensureHostPeers({
		pluginRoot,
		env: { ...process.env, DSH_DESKTOP_DSH_DIR: desktop },
		peers: { '@deepseek-ai/dsh-tools': '^0.2.3-alpha.4' },
	})
	assert.equal(ensured.ok, true, ensured.error)
	assert.ok(ensured.linked.some((row) => row.name === '@deepseek-ai/dsh-tools'))
	assert.ok(peerLocallyWired(pluginRoot, '@deepseek-ai/dsh-tools'), 'ensureHostPeers must materialize under plugin node_modules')
	assert.ok(
		!ensured.linked.some((row) => row.action === 'resolvable'),
		'must not skip with action=resolvable when no local wire exists',
	)
	const again = ensureHostPeers({
		pluginRoot,
		env: { ...process.env, DSH_DESKTOP_DSH_DIR: desktop },
		peers: { '@deepseek-ai/dsh-tools': '^0.2.3-alpha.4' },
	})
	assert.equal(again.ok, true, again.error)
	assert.ok(again.linked.some((row) =>
		row.name === '@deepseek-ai/dsh-tools' && ['present', 'symlink-rel', 'junction', 'copy', 'asar-reexport'].includes(row.action),
	))
} finally {
	rmSync(fixture, { recursive: true, force: true })
}

console.log('OK host peers: relative probe + connect into plugin node_modules')
