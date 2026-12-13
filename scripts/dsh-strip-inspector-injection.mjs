#!/usr/bin/env node
/**
 * Strip `__DSH_INSPECTOR__` from packaged mainImpl injection allowlist.
 *
 * Source of truth is dshBootHtml.ts (no longer forwards the global). Minified
 * gulp apps still need this until the next full vscode-* package rebuild.
 *
 *   node scripts/dsh-strip-inspector-injection.mjs --into dsh-ide-plugin/app
 */
import { copyFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..')
const args = process.argv.slice(2)
let into = join(repoRoot, 'dsh-ide-plugin', 'app')
for (let i = 0; i < args.length; i++) {
	if (args[i] === '--into' && args[i + 1]) into = resolve(args[++i])
}

const mainImpl = join(into, 'out', 'mainImpl.js')
if (!existsSync(mainImpl)) {
	console.error(`missing ${mainImpl}`)
	process.exit(1)
}

const beforeDq = 'new Set(["__DSH_REMOTE_ACCESS__","__DSH_INSPECTOR__","__DSH_CONTACT_CONFIG__"])'
const afterDq = 'new Set(["__DSH_REMOTE_ACCESS__","__DSH_CONTACT_CONFIG__"])'
const beforeSq = "new Set(['__DSH_REMOTE_ACCESS__','__DSH_INSPECTOR__','__DSH_CONTACT_CONFIG__'])"
const afterSq = "new Set(['__DSH_REMOTE_ACCESS__','__DSH_CONTACT_CONFIG__'])"

let s = readFileSync(mainImpl, 'utf8')
const had = s.includes('__DSH_INSPECTOR__')
if (!had) {
	console.log(`already clean: ${mainImpl}`)
	process.exit(0)
}

const bak = `${mainImpl}.bak-before-inspector-strip`
copyFileSync(mainImpl, bak)
if (s.includes(beforeDq)) s = s.replaceAll(beforeDq, afterDq)
else if (s.includes(beforeSq)) s = s.replaceAll(beforeSq, afterSq)
else {
	console.error('__DSH_INSPECTOR__ present but allowlist form unrecognized')
	process.exit(1)
}

// Boot remove-list: also drop session-inspector when only inspector is listed.
const removeBefore = '["@deepseek-ai/dsh-client-ui-shortcuts","dsh-better-sidebar","@deepseek-ai/dsh-experimental-inspector"]'
const removeAfter = '["@deepseek-ai/dsh-client-ui-shortcuts","dsh-better-sidebar","@deepseek-ai/dsh-experimental-inspector","@deepseek-ai/dsh-experimental-session-inspector"]'
if (s.includes(removeBefore) && !s.includes('"@deepseek-ai/dsh-experimental-session-inspector"')) {
	s = s.replace(removeBefore, removeAfter)
}

writeFileSync(mainImpl, s)
if (s.includes('__DSH_INSPECTOR__')) {
	console.error('strip incomplete — __DSH_INSPECTOR__ still present')
	process.exit(1)
}
console.log(`stripped __DSH_INSPECTOR__ from ${mainImpl}`)
console.log(`backup ${bak}`)
