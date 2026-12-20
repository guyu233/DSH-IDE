#!/usr/bin/env node
/**
 * Style consistency for the Host plugin runtime.
 *
 * `.editorconfig` declares `indent_style = tab` for every file in the repo; the
 * plugin's other 45 runtime modules follow it and omit statement semicolons.
 * `catalog/client.js` was the only outlier (space indent + trailing semicolons),
 * which makes the largest file in the plugin the odd one out and forces every
 * reviewer to context-switch.
 *
 * This probe enforces the house style mechanically:
 *   - leading indentation uses tabs (continuation alignment with spaces is fine,
 *     so only the *first* indentation character of an indented line is checked);
 *   - no trailing whitespace;
 *   - no statement-terminating semicolons at end of line;
 *   - the file ends with exactly one newline.
 *
 * Tab *width* is a renderer concern, so alignment inside a tab-indented block
 * may use spaces. Only the indent character is normative.
 */
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { dirname, join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')

function walk(dir, out = []) {
	for (const entry of readdirSync(dir, { withFileTypes: true })) {
		// `app/` is the packaged IDE application (WI-042): a third-party build
		// output shipped verbatim, not plugin source. Its formatting is owned by
		// the IDE's own bundler and must not be held to plugin style.
		// `native/` is the Rust crate + vendored windows-process-tree 0.8.0 prebuilt
		// assets (third-party, verbatim) — same class as app/: not plugin source.
		if (['node_modules', 'dist', '.git', 'app', 'src', 'native'].includes(entry.name)) continue
		const full = join(dir, entry.name)
		if (entry.isDirectory()) walk(full, out)
		else if (/\.(mjs|js)$/.test(entry.name)) out.push(full)
	}
	return out
}

// scripts/ are probes/build helpers: they may align with spaces, but the
// runtime files are the product and must stay uniform.
const runtime = walk(root).filter((file) => !relative(root, file).split(sep).join('/').startsWith('scripts/'))

const problems = []
for (const file of runtime) {
	const rel = relative(root, file).split(sep).join('/')
	const source = readFileSync(file, 'utf8')

	if (!source.endsWith('\n')) problems.push(`${rel}: missing final newline`)
	if (/[ \t]+\n/.test(source)) problems.push(`${rel}: trailing whitespace`)
	if (/\n\n\n/.test(source)) problems.push(`${rel}: more than one blank line`)

	const lines = source.split('\n')
	let inBlockComment = false
	let inTemplateLiteral = false
	for (let i = 0; i < lines.length; i += 1) {
		const line = lines[i]
		// Lines inside a multi-line template literal are payload text (shell,
		// PowerShell, HTML), not JavaScript indentation.
		const backticks = (line.match(/`/g) ?? []).length
		if (inTemplateLiteral) {
			if (backticks % 2 === 1) inTemplateLiteral = false
			continue
		}
		if (backticks % 2 === 1) {
			inTemplateLiteral = true
			continue
		}
		// Block-comment bodies conventionally start with ` * `; they are not code
		// indentation and must not be forced to tabs.
		if (/^\s*\/\*/.test(line)) inBlockComment = !/\*\//.test(line)
		else if (inBlockComment) {
			if (/\*\//.test(line)) inBlockComment = false
			continue
		}
		if (/^\s+\S/.test(line) && !/^\t/.test(line)) {
			problems.push(`${rel}:${i + 1}: indented line does not start with a tab`)
			break
		}
	}

	const statements = lines.filter((line) => {
		if (!/;\s*$/.test(line)) return false
		if (/^\s*(\/\/|\*|\/\*)/.test(line)) return false // comment / JSDoc
		return true
	})
	if (statements.length > 0) {
		problems.push(`${rel}: ${statements.length} line(s) end with a statement semicolon`)
	}
}

assert.deepEqual(problems, [], `style drift:\n${problems.join('\n')}`)
console.log(`OK runtime style: ${runtime.length} files use tab indent, no trailing semicolons`)
