#!/usr/bin/env node
/**
 * H21=A — DSH-style verify-typed-errors mechanical gate.
 *
 * Product source must not construct a bare built-in Error: use the code-carrying
 * DshIdeError class, or add a local plain-error exception comment directly before
 * the site (same pattern as deepseek-harness scripts/verify-typed-errors.ts).
 *
 * AST scan over packages/host/src TypeScript files (TypeScript compiler API).
 *
 * Usage: node scripts/verify-typed-errors.mjs
 */
import { readFileSync, readdirSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..')
const srcRoot = join(repoRoot, 'packages', 'host', 'src')
const BUILTINS = new Set(['Error', 'AggregateError', 'EvalError', 'RangeError', 'ReferenceError', 'SyntaxError', 'TypeError', 'URIError'])

function walk(dir, acc = []) {
	for (const e of readdirSync(dir, { withFileTypes: true })) {
		const p = join(dir, e.name)
		if (e.isDirectory()) walk(p, acc)
		else if (e.name.endsWith('.ts')) acc.push(p)
	}
	return acc
}

function unparenthesize(expr) {
	while (ts.isParenthesizedExpression(expr)) expr = expr.expression
	return expr
}

function isBuiltinError(expr) {
	const t = unparenthesize(expr)
	if (ts.isIdentifier(t)) return BUILTINS.has(t.text)
	if (ts.isPropertyAccessExpression(t)) return ts.isIdentifier(t.expression) && t.expression.text === 'globalThis' && BUILTINS.has(t.name.text)
	return false
}

function hasException(site, source) {
	const text = source.text
	const pos = site.getFullStart()
	const start = site.getStart(source)
	const ranges = [ts.getLeadingCommentRanges(text, pos)?.at(-1), ts.getTrailingCommentRanges(text, pos)?.at(-1)].filter(Boolean)
	for (const comment of ranges) {
		if (comment.kind !== ts.SyntaxKind.MultiLineCommentTrivia) continue
		if (!/^[ \t]*$/u.test(text.slice(comment.end, start))) continue
		if (/^\/\* plain-error:[ \t]+\S[^\r\n]*\*\/$/u.test(text.slice(comment.pos, comment.end))) return true
	}
	return false
}

const findings = []
for (const file of walk(srcRoot)) {
	const text = readFileSync(file, 'utf8')
	const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true)
	const visit = (node) => {
		let site
		if (ts.isNewExpression(node) && isBuiltinError(node.expression)) site = node
		else if (ts.isClassDeclaration(node) || ts.isClassExpression(node)) {
			const base = node.heritageClauses?.find((c) => c.token === ts.SyntaxKind.ExtendsKeyword)?.types[0]?.expression
			if (base && isBuiltinError(base)) site = base
		}
		if (site && !hasException(site, sf)) {
			const line = sf.getLineAndCharacterOfPosition(site.getStart(sf)).line + 1
			findings.push(relative(repoRoot, file).split('\\').join('/') + ':' + line)
		}
		ts.forEachChild(node, visit)
	}
	visit(sf)
}

if (findings.length > 0) {
	console.error('verify-typed-errors: bare new Error sites without a code or plain-error exception:')
	for (const f of findings) console.error('  ' + f)
	console.error('verify-typed-errors: ' + findings.length + ' finding(s)')
	process.exit(1)
}
console.log('verify-typed-errors: OK — no bare built-in Error sites (typed error or documented exception)')
