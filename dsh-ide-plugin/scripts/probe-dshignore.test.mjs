/**
 * Sanity-check the .dshignore glob subset used by IDE capabilities.
 * Mirrors workbench `dshIgnore.ts` compile rules (keep in sync manually).
 */
import assert from 'node:assert/strict'

function globToRegExp(glob, matchFromStart) {
	let source = ''
	for (let i = 0; i < glob.length; i++) {
		const ch = glob[i]
		if (ch === '*' && glob[i + 1] === '*') {
			source += '.*'
			i++
			if (glob[i + 1] === '/') i++
			continue
		}
		if (ch === '*') {
			source += '[^/]*'
			continue
		}
		if (ch === '?') {
			source += '[^/]'
			continue
		}
		if ('+|(){}^$.[]\\'.includes(ch)) {
			source += '\\' + ch
			continue
		}
		source += ch
	}
	const body = matchFromStart ? `^${source}(?:/.*)?$` : `(^|/)${source}(?:/.*)?$`
	return new RegExp(body)
}

function compile(line) {
	let pattern = line.trim()
	let negate = false
	if (pattern.startsWith('!')) {
		negate = true
		pattern = pattern.slice(1)
	}
	if (!pattern || pattern.startsWith('#')) return undefined
	const directoryOnly = pattern.endsWith('/')
	if (directoryOnly) pattern = pattern.slice(0, -1)
	const anchored = pattern.startsWith('/')
	if (anchored) pattern = pattern.slice(1)
	return { negate, regex: globToRegExp(pattern, anchored || pattern.includes('/')) }
}

function ignored(path, lines) {
	let hit = false
	for (const line of lines) {
		const rule = compile(line)
		if (!rule) continue
		if (rule.regex.test(path) || rule.regex.test(path + '/')) {
			hit = !rule.negate
		}
	}
	return hit
}

assert.equal(ignored('secrets/token.env', ['.env', 'secrets/']), true)
assert.equal(ignored('src/app.ts', ['.env', 'secrets/']), false)
assert.equal(ignored('dist/index.js', ['dist/']), true)
assert.equal(ignored('keep.env', ['.env', '!keep.env']), false)
assert.equal(ignored('nested/foo.env', ['**/*.env']), true)

console.log('OK dshignore glob subset')
