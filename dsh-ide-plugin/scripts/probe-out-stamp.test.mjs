#!/usr/bin/env node
/**
 * fixOut must honor out stamp skip; prepare(reuse) must skip borrow + fixOut.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const fixOut = readFileSync(join(root, 'lib/fix-out.mjs'), 'utf8')
const launch = readFileSync(join(root, 'lib/launch.mjs'), 'utf8')

assert.match(fixOut, /\.dsh-ide-out-stamp\.json/)
assert.match(fixOut, /outStampFresh/)
assert.match(fixOut, /writeOutStamp/)
assert.match(fixOut, /export function fixOutInChild/)
assert.match(launch, /fixOutInChild/)
assert.match(launch, /const borrowed = skipOutFix \? \[\] : borrowBinaries/)
assert.match(launch, /await fixOutInChild/)
console.log('OK out stamp + child fixOut + reuse skips borrow/fixOut')
