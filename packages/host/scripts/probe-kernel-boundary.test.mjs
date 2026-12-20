#!/usr/bin/env node
/**
 * W4.1 P1 — kernel boundary probe (dependency-direction gate).
 *
 * Single source of the §3.1 allow/deny matrix. Scans every .ts under src with the
 * TypeScript AST: static import / export-from / side-effect import /
 * dynamic import() literal / require(). Every edge is classified by path
 * prefix and checked against the layer matrix.
 *
 * A missing layer dir (or zero files scanned) is a hard failure — never a
 * silent pass. This probe is permanent: it must stay green at every later gate.
 */
import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'

const here = dirname(fileURLToPath(import.meta.url))
const srcRoot = join(here, '..', 'src')

/**
 * W4.1 transitional state (B3–B4 only): files still living in the pre-move
 * legacy trees are exempt from layer classification until their batch moves
 * them. B4 empties PENDING_TREES; B5 deletes the compat shell. Final state
 * must leave these arrays empty.
 */
const PENDING_TREES = []
const PENDING_KERNEL_SUBDIRS = []

const KERNEL_DIRS = ['lifecycle', 'process', 'config', 'capability', 'bridge']
const KERNEL_BUILTIN_WHITELIST = new Set(['node:crypto'])
const KERNEL_S_WHITELIST = new Set(['shared/trace.ts', 'shared/host-safe.ts'])
const AC_TO_AB_EDGE = { from: 'adapters/dsh-channel/session.ts', to: 'adapters/bridge/command-bus.ts' }
const AB_S_WHITELIST = new Set(['shared/host-package.ts', 'shared/trace.ts'])

const KERNEL_KEYWORDS = [
	'importHostPackage',
	'createPeer',
	'authentication.register',
	'webServer',
	'child_process',
	'spawnSync',
	'execFile',
	'process.kill',
	'taskkill',
	'ctx.inject',
	'ctx.effect',
	'process.once',
]

function walk(dir, acc = []) {
	for (const entry of readdirSync(dir)) {
		const path = join(dir, entry)
		if (statSync(path).isDirectory()) walk(path, acc)
		else if (entry.endsWith('.ts')) acc.push(path)
	}
	return acc
}

const files = walk(srcRoot)
if (files.length === 0) throw new Error('kernel boundary probe: scanned 0 files — refusing to pass')
const relOf = (abs) => relative(srcRoot, abs).split(sep).join('/')

function layerOf(rel) {
	if (PENDING_TREES.some((p) => rel.startsWith(p))) return 'PENDING'
	if (rel.startsWith('kernel/')) return 'K'
	if (rel.startsWith('adapters/runtime/')) return 'AR'
	if (rel.startsWith('adapters/native/')) return 'AN'
	if (rel.startsWith('adapters/dsh-channel/')) return 'AC'
	if (rel.startsWith('adapters/bridge/')) return 'AB'
	if (rel.startsWith('shared/')) return 'S'
	if (rel === 'index.ts') return 'C'
	if (rel === 'config.ts') return 'CFG'
	return null
}

const violations = []
const unresolved = []
const edges = []

function addViolation(rel, line, detail) {
	violations.push(rel + ':' + line + ': ' + detail)
}

function stripComments(text) {
	return text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"\\])\/\/.*$/gm, '$1')
}

function specText(node) {
	if (node && (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node))) return node.text
	return null
}

for (const abs of files) {
	const rel = relOf(abs)
	const text = readFileSync(abs, 'utf8')
	const sf = ts.createSourceFile(abs, text, ts.ScriptTarget.Latest, true)
	const fileLayer = layerOf(rel)
	if (fileLayer === null) addViolation(rel, 1, 'unclassified .ts under src (no layer)')
	const fileFound = []

	function addSpec(spec, line) {
		fileFound.push(spec)
		if (spec.startsWith('.')) {
			const targetAbs = resolve(dirname(abs), spec)
			const candidate = existsSync(targetAbs) ? targetAbs : null
			if (!candidate) { unresolved.push(rel + ':' + line + ': ' + spec); return }
			const targetRel = relOf(candidate)
			const toLayer = layerOf(targetRel)
			edges.push({ from: rel, to: targetRel })
			if (toLayer === null) return // reported when that file is walked
			if (fileLayer === null || fileLayer === 'PENDING' || toLayer === 'PENDING') return
			checkEdge(rel, line, fileLayer, toLayer, targetRel)
			return
		}
		// non-relative (builtin / bare package)
		if (fileLayer === 'K') {
			if (!KERNEL_BUILTIN_WHITELIST.has(spec)) addViolation(rel, line, 'kernel import outside whitelist: ' + spec)
		}
		if (spec === 'electron' || spec.startsWith('electron/')) addViolation(rel, line, 'electron import: ' + spec)
		if (spec.endsWith('.node')) addViolation(rel, line, '.node import: ' + spec)
		if (fileLayer === 'K' && spec.startsWith('@deepseek-ai/')) addViolation(rel, line, 'dsh import in kernel: ' + spec)
	}

	function checkEdge(fromRel, line, fromLayer, toLayer, toRel) {
		if (fromLayer === toLayer) return
		const ok = (() => {
			if (fromLayer === 'K') {
				if (toLayer === 'S') return KERNEL_S_WHITELIST.has(toRel)
				return false
			}
			if (fromLayer === 'AR') return toLayer === 'K' || toLayer === 'S' || toLayer === 'AN'
			if (fromLayer === 'AN') return toLayer === 'K' || toLayer === 'S'
			if (fromLayer === 'AC') {
				if (toLayer === 'K' || toLayer === 'S') return true
				if (toLayer === 'AB') return fromRel === AC_TO_AB_EDGE.from && toRel === AC_TO_AB_EDGE.to
				return false
			}
			if (fromLayer === 'AB') {
				if (toLayer === 'K') return true
				if (toLayer === 'S') return AB_S_WHITELIST.has(toRel)
				return false
			}
			if (fromLayer === 'S') return false
			if (fromLayer === 'C') return true
			if (fromLayer === 'CFG') return toRel === 'shared/host-package.ts'
			return false
		})()
		if (!ok) addViolation(fromRel, line, 'cross-layer ' + fromLayer + ' -> ' + toLayer + ': ' + toRel)
	}

	function visit(node) {
		if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) {
			if (node.moduleSpecifier) {
				const s = specText(node.moduleSpecifier)
				if (s !== null) addSpec(s, sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1)
			}
			return
		}
		if (ts.isImportEqualsDeclaration(node) && ts.isExternalModuleReference(node.moduleReference)) {
			const s = specText(node.moduleReference.expression)
			if (s !== null) addSpec(s, sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1)
		}
		if (ts.isCallExpression(node)) {
			if (node.expression.kind === ts.SyntaxKind.ImportKeyword && node.arguments.length >= 1) {
				const s = specText(node.arguments[0])
				if (s !== null) addSpec(s, sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1)
			}
			if (ts.isIdentifier(node.expression) && node.expression.text === 'require' && node.arguments.length >= 1) {
				const s = specText(node.arguments[0])
				if (s !== null) addSpec(s, sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1)
			}
		}
		ts.forEachChild(node, visit)
	}
	visit(sf)

	// kernel-only textual gates (comments stripped to avoid prose false positives)
	if (fileLayer === 'K') {
		const code = stripComments(text)
		for (const word of KERNEL_KEYWORDS) {
			if (code.includes(word)) addViolation(rel, 1, 'kernel banned API token: ' + word)
		}
	}
}

// ---- five kernel module dirs exist and non-empty -----------------
for (const dir of KERNEL_DIRS) {
	const abs = join(srcRoot, 'kernel', dir)
	// B3–B4 transition only: the capability/bridge dirs are populated by B4.
	if (PENDING_KERNEL_SUBDIRS.includes(dir) && (!existsSync(abs) || walk(abs).length === 0)) continue
	assert.ok(existsSync(abs), 'kernel dir missing: kernel/' + dir)
	assert.ok(walk(abs).length > 0, 'kernel dir is empty: kernel/' + dir)
}

// ---- whole-graph cycle check (Tarjan SCC) --------------------
const graph = new Map()
const addNode = (id) => { if (!graph.has(id)) graph.set(id, []) }
for (const abs of files) addNode(relOf(abs))
for (const e of edges) { if (!graph.has(e.from)) addNode(e.from); graph.get(e.from).push(e.to) }
let index = 0; const idx = new Map(); const low = new Map(); const onStack = new Set(); const stack = []; const cycles = []
function strong(v) {
	idx.set(v, index); low.set(v, index); index += 1; stack.push(v); onStack.add(v)
	for (const w of graph.get(v) || []) {
		if (!idx.has(w)) { strong(w); low.set(v, Math.min(low.get(v), low.get(w))) }
		else if (onStack.has(w)) low.set(v, Math.min(low.get(v), idx.get(w)))
	}
	if (low.get(v) === idx.get(v)) {
		const comp = []
		for (;;) { const w = stack.pop(); onStack.delete(w); comp.push(w); if (w === v) break }
		if (comp.length > 1) cycles.push(comp)
		else if ((graph.get(comp[0]) || []).includes(comp[0])) cycles.push(comp)
	}
}
for (const v of graph.keys()) if (!idx.has(v)) strong(v)

assert.equal(cycles.length, 0, 'relative import graph has cycles: ' + cycles.map((c) => c.join(' > ')).join(' | '))
assert.equal(unresolved.length, 0, 'unresolved relative imports:\n' + unresolved.join('\n'))
assert.equal(violations.length, 0, 'kernel boundary violations (' + violations.length + '):\n' + violations.join('\n'))

console.log('OK kernel boundary: ' + files.length + ' files scanned, ' + edges.length + ' relative edges, 0 violations, 0 cycles')
