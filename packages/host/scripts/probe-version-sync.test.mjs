/**
 * Product version must stay in sync between package.json and product.json.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const pluginRoot = join(dirname(fileURLToPath(import.meta.url)), '..')
const { repoRoot } = await import(new URL('../../../scripts/_paths.mjs', import.meta.url).href)

const pkg = JSON.parse(readFileSync(join(repoRoot, 'package.json'), 'utf8'))
const product = JSON.parse(readFileSync(join(repoRoot, 'packages', 'workbench', 'product.json'), 'utf8'))

assert.equal(typeof pkg.version, 'string')
assert.equal(typeof product.version, 'string')
assert.equal(
	pkg.version,
	product.version,
	`package.json version (${pkg.version}) must equal product.json version (${product.version})`,
)

console.log(`OK version sync package=product=${pkg.version}`)
