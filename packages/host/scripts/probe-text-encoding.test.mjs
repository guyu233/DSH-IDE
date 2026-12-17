/**
 * DSH-authored text must be valid UTF-8 and free of replacement characters or
 * private-use code points.
 *
 * D-09 root cause: PowerShell `Get-Content` decoded UTF-8 markdown as GBK and a
 * surgical rewrite persisted irreversible mojibake. PUA characters are also
 * rejected in authored text because glyph-font placeholders can hide corruption.
 *
 * Usage:
 *   node packages/host/scripts/probe-text-encoding.test.mjs [path ...]
 *
 * With no arguments it scans tracked text files in DSH-owned roots:
 * docs/, scripts/, packages/host/, src/vs/platform/dsh/,
 * src/vs/workbench/contrib/dsh/, src/vs/workbench/services/dsh*.
 * Upstream VS Code encoding fixtures intentionally contain U+FFFD/PUA, and
 * generated dsh/client/** libs legitimately contain KaTeX private-use glyphs;
 * neither is a DSH edit defect. Pass explicit paths to scan any file with the
 * same detector (used for fixture acceptance).
 *
 * SKIPs when git is unavailable or the tree is not a checkout; explicit paths
 * still work there so the detector itself can be tested.
 */
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { extname, isAbsolute, join, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const { repoRoot: discoveredRoot } = await import(new URL('../../../scripts/_paths.mjs', import.meta.url).href)

const argv = process.argv.slice(2)
let repoRoot = discoveredRoot
const positional = []
for (let i = 0; i < argv.length; i += 1) {
	if (argv[i] === '--repo') {
		repoRoot = resolve(argv[++i] ?? '')
		continue
	}
	positional.push(argv[i])
}

const FORBIDDEN = [
	{ name: 'U+FFFD REPLACEMENT CHARACTER', test: cp => cp === 0xFFFD },
	{ name: 'BMP private use (U+E000-U+F8FF)', test: cp => cp >= 0xE000 && cp <= 0xF8FF },
	{ name: 'SMP private use (U+F0000-U+FFFFD)', test: cp => cp >= 0xF0000 && cp <= 0xFFFFD },
	{ name: 'SSP private use (U+100000-U+10FFFD)', test: cp => cp >= 0x100000 && cp <= 0x10FFFD },
]

/** Extension allowlist: binary blobs (images, archives, fonts, wasm…) never enter. */
const TEXT_EXTENSIONS = new Set([
	'', '.md', '.txt', '.json', '.jsonc', '.json5', '.yaml', '.yml', '.toml', '.ini', '.env',
	'.js', '.mjs', '.cjs', '.ts', '.tsx', '.mts', '.cts', '.jsx',
	'.css', '.scss', '.less', '.html', '.htm', '.xml', '.svg', '.graphql', '.gql',
	'.sh', '.bash', '.zsh', '.ps1', '.psm1', '.cmd', '.bat', '.sql', '.py', '.rs', '.go',
])
const IGNORED_DIRS = new Set(['node_modules', '.git', '.build', 'out', 'build', 'dist', 'coverage'])
const MAX_SIZE = 8 * 1024 * 1024
const MAX_REPORTED = 50
const DSH_ROOTS = ['docs', 'scripts', 'packages/host', 'packages/workbench/src/vs/platform/dsh', 'packages/workbench/src/vs/workbench/contrib/dsh']

function isDshOwned(rel) {
	if (DSH_ROOTS.some(root => rel === root || rel.startsWith(`${root}/`) || rel.startsWith(`${root}${sep}`))) return true
	return rel.startsWith('packages/workbench/src/vs/workbench/services/dsh')
}

function looksBinary(buffer) {
	const limit = Math.min(buffer.length, 4096)
	for (let i = 0; i < limit; i += 1) {
		if (buffer[i] === 0) return true
	}
	return false
}

/** Strict UTF-8 validation; Buffer.toString() alone silently truncates bad tails. */
function malformedAt(bytes) {
	for (let i = 0; i < bytes.length;) {
		const b0 = bytes[i]
		if (b0 < 0x80) {
			i += 1
			continue
		}
		let needed
		if (b0 >= 0xC2 && b0 <= 0xDF) needed = 1
		else if (b0 >= 0xE0 && b0 <= 0xEF) needed = 2
		else if (b0 >= 0xF0 && b0 <= 0xF4) needed = 3
		else return i
		if (i + needed >= bytes.length) return i
		for (let j = 1; j <= needed; j += 1) {
			if ((bytes[i + j] & 0xC0) !== 0x80) return i
		}
		if (needed === 2 && ((b0 === 0xE0 && bytes[i + 1] < 0xA0) || (b0 === 0xED && bytes[i + 1] >= 0xA0))) return i
		if (needed === 3 && ((b0 === 0xF0 && bytes[i + 1] < 0x90) || (b0 === 0xF4 && bytes[i + 1] >= 0x90))) return i
		i += needed + 1
	}
	return -1
}

function forbiddenName(cp) {
	for (const rule of FORBIDDEN) {
		if (rule.test(cp)) return rule.name
	}
	return undefined
}

/** Collect findings with line numbers and a short escaped context window. */
function inspect(filePath, bytes) {
	if (looksBinary(bytes)) return []
	const badOffset = malformedAt(bytes)
	if (badOffset >= 0) {
		const context = bytes.subarray(Math.max(0, badOffset - 16), badOffset + 17).toString('latin1')
		return [{ filePath, line: 1, column: 1, cp: null, name: 'invalid UTF-8 byte sequence', context }]
	}
	const findings = []
	const text = bytes.toString('utf8')
	let line = 1
	let column = 1
	let index = 0
	for (const ch of text) {
		const cp = ch.codePointAt(0)
		const name = forbiddenName(cp)
		if (name !== undefined) {
			const context = text.slice(Math.max(0, index - 30), index + ch.length + 30).replace(/\r?\n/g, '\\n')
			findings.push({ filePath, line, column, cp, name, context })
		}
		if (ch === '\n') {
			line += 1
			column = 1
		} else {
			column += ch.length
		}
		index += ch.length
	}
	return findings
}

function inspectFile(filePath) {
	if (!existsSync(filePath) || !statSync(filePath).isFile()) return []
	if (statSync(filePath).size > MAX_SIZE) return []
	if (!TEXT_EXTENSIONS.has(extname(filePath).toLowerCase())) return []
	return inspect(filePath, readFileSync(filePath))
}

function walk(dir, out) {
	for (const entry of readdirSync(dir, { withFileTypes: true })) {
		if (IGNORED_DIRS.has(entry.name)) continue
		const full = join(dir, entry.name)
		if (entry.isDirectory()) walk(full, out)
		else if (entry.isFile()) out.push(full)
	}
	return out
}

function git(args, cwd) {
	return execFileSync('git', args, { cwd, encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 })
}

function trackedTextFiles(root) {
	const raw = git(['ls-files', '-z'], root)
	return raw.split('\0').filter(Boolean).filter(rel =>
		TEXT_EXTENSIONS.has(extname(rel).toLowerCase())
		&& isDshOwned(rel)
		&& !rel.split(/[\\/]/).some(part => IGNORED_DIRS.has(part)),
	).map(rel => join(root, rel))
}

let candidates = []
const explicit = positional.length > 0
for (const input of positional) {
	const target = isAbsolute(input) ? input : resolve(process.cwd(), input)
	if (!existsSync(target)) {
		console.error(`SKIP path does not exist: ${target}`)
		continue
	}
	if (statSync(target).isDirectory()) walk(target, candidates)
	else candidates.push(target)
}

if (!explicit) {
	if (repoRoot === null || !existsSync(join(repoRoot, '.git'))) {
		console.log('SKIP text-encoding guard: no git checkout (tracked files cannot be determined)')
		process.exit(0)
	}
	try {
		candidates = trackedTextFiles(repoRoot)
	} catch (error) {
		const reason = error?.message?.split('\n')[0] ?? String(error)
		assert.match(reason, /not a git repository|ENOENT|not recognized/i)
		console.log(`SKIP text-encoding guard: ${reason}`)
		process.exit(0)
	}
}

let scanned = 0
const findings = []
for (const filePath of candidates) {
	scanned += 1
	findings.push(...inspectFile(filePath))
}

if (findings.length > 0) {
	for (const f of findings.slice(0, MAX_REPORTED)) {
		const cp = f.cp === null ? '' : ` U+${f.cp.toString(16).toUpperCase().padStart(4, '0')}`
		console.error(`${f.filePath}:${f.line}:${f.column} ${f.name}${cp} context=${JSON.stringify(f.context)}`)
	}
	if (findings.length > MAX_REPORTED) console.error(`... ${findings.length - MAX_REPORTED} more finding(s)`)
	console.error(`text-encoding guard FAILED: ${findings.length} finding(s) in ${scanned} file(s)`)
	process.exit(1)
}

console.log(`OK text-encoding guard: ${scanned} file(s) scanned, no malformed UTF-8, U+FFFD or private-use code point`)
