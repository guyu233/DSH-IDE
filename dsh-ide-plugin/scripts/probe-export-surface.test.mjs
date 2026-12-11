/**
 * Every exported runtime symbol must have an importer.
 *
 * The plugin's package.json exports map only exposes ".", "./client",
 * "./cordis.patch.yml", "./locale/*.json", "./icon" and "./package.json", so a
 * deep import of a layer module is not part of the public contract. An export
 * that no plugin file and no probe references is dead surface and must not
 * creep back.
 */
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { dirname, join, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')

const walk = (dir, acc = []) => {
	for (const entry of readdirSync(dir, { withFileTypes: true })) {
		const p = join(dir, entry.name)
		if (entry.isDirectory()) {
			// `app/` is the packaged IDE application (WI-042), shipped verbatim —
			// its exports belong to the IDE's own bundle, not to this plugin.
			if (['node_modules', 'dist', 'app'].includes(entry.name)) continue
			walk(p, acc)
		} else if (/\.(mjs|js)$/.test(entry.name)) {
			acc.push(p)
		}
	}
	return acc
}

const files = walk(root)
const text = new Map(files.map((f) => [f, readFileSync(f, 'utf8')]))

// Runtime modules only: scripts/ holds probes and build helpers.
const runtimeFiles = files.filter((f) => !f.includes(join(root, 'scripts') + sep))

const dead = []
for (const file of runtimeFiles) {
	const src = text.get(file)
	const names = [
		...src.matchAll(/export\s+(?:async\s+)?(?:function|const|let|class)\s+([A-Za-z0-9_$]+)/g),
	].map((m) => m[1])
	for (const name of names) {
		let used = 0
		for (const [other, otherSrc] of text) {
			if (other === file) continue
			if (new RegExp('\\b' + name + '\\b').test(otherSrc)) used += 1
		}
		if (used === 0) dead.push(`${file.replace(root + sep, '')} :: ${name}`)
	}
}

assert.deepEqual(dead, [], `dead export surface: ${dead.join(', ')}`)

console.log(`OK export surface: ${runtimeFiles.length} runtime modules, no unreferenced exports`)
