#!/usr/bin/env node
/**
 * Wave 1 probe: runtime surface assembly (pure modules under vs/dsh/assembly).
 *
 * Bundles the TypeScript modules with esbuild (devDependency) into a temp dir and
 * executes the real resolver/parser. Also checks the runtime built-in catalog
 * equals the frozen contract catalog in scripts/workbench-surfaces/validate.mjs.
 *
 * Usage: node scripts/probe-workbench-surface-assembly.test.mjs
 */
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { repoRoot } from './_paths.mjs';
import { BUILTIN_SURFACES, BUILTIN_DEFAULTS } from './workbench-surfaces/validate.mjs';

const dir = mkdtempSync(join(tmpdir(), 'dsh-surface-assembly-'));
try {
	const barrel = join(dir, 'barrel.ts');
	writeFileSync(barrel, [
		`export * from ${JSON.stringify(join(repoRoot, 'packages/workbench/src/vs/dsh/assembly/surfaceManifest.ts'))};`,
		`export * from ${JSON.stringify(join(repoRoot, 'packages/workbench/src/vs/dsh/assembly/surfaceAssembly.ts'))};`,
		`export * from ${JSON.stringify(join(repoRoot, 'packages/workbench/src/vs/dsh/assembly/surfaceCatalog.ts'))};`,
	].join('\n'));
	const out = join(dir, 'bundle.mjs');
	await build({ entryPoints: [barrel], bundle: true, format: 'esm', platform: 'neutral', outfile: out, logLevel: 'silent' });
	const m = await import(pathToFileURL(out).href);
	const cat = m.BUILTIN_CATALOG;
	const defs = m.BUILTIN_DEFAULTS;

	// 1) runtime catalog must equal the frozen contract catalog
	assert.deepEqual(JSON.parse(JSON.stringify(cat)), JSON.parse(JSON.stringify(BUILTIN_SURFACES)), 'runtime BUILTIN_CATALOG drifted from scripts/workbench-surfaces BUILTIN_SURFACES');
	assert.deepEqual(JSON.parse(JSON.stringify(defs)), JSON.parse(JSON.stringify(BUILTIN_DEFAULTS)), 'runtime BUILTIN_DEFAULTS drifted');
	assert.equal(cat.length, 4);

	const resolve = (overrides) => m.resolveSurfaceAssembly(cat, overrides, defs, 'surfaces.json');

	// 2) defaults: conversation + settings + rightbar active, plugin-manager catalog-only
	let r = resolve({});
	assert.equal(r.ok, true, JSON.stringify(r.errors));
	assert.deepEqual([...r.active], ['conversation', 'settings', 'rightbar']);
	const state = id => r.effective.find(s => s.id === id);
	assert.equal(state('conversation').slot, 'auxiliaryBar');
	assert.equal(state('settings').slot, 'editorTab');
	assert.equal(state('rightbar').enabled, true);
	assert.equal(state('rightbar').slot, 'editorTab');
	assert.equal(state('plugin-manager').enabled, false);

	// 3) installed:false -> not active
	r = resolve({ conversation: { installed: false, enabled: false }, settings: { enabled: false }, rightbar: { enabled: false } });
	assert.equal(r.ok, true);
	assert.equal(r.active.length, 0, 'installed:false surfaces must not be active');

	// 4) installed:true enabled:false -> catalog only
	r = resolve({ conversation: { enabled: false }, settings: { enabled: false }, rightbar: { enabled: false } });
	assert.equal(r.ok, true);
	assert.equal(r.active.length, 0, 'zero enabled surfaces must produce empty active list');

	// 5) enabled:true + installed:false rejected
	r = resolve({ conversation: { installed: false, enabled: true } });
	assert.equal(r.ok, false);
	assert.ok(r.errors.some(e => e.entry.includes('conversation') && /installed/.test(e.reason)));

	// 6) auxiliaryBar exclusive: second enabled aux surface fails closed naming both ids
	r = resolve({ rightbar: { enabled: true, slot: 'auxiliaryBar' } });
	assert.equal(r.ok, false);
	assert.ok(r.errors.some(e => /auxiliaryBar/.test(e.reason) && /conversation/.test(e.reason) && /rightbar/.test(e.reason)), JSON.stringify(r.errors));

	// 7) editorTab allows multiple
	r = resolve({ rightbar: { enabled: true }, 'plugin-manager': { enabled: true } });
	assert.equal(r.ok, true, JSON.stringify(r.errors));
	assert.deepEqual([...r.active].sort(), ['conversation', 'plugin-manager', 'rightbar', 'settings']);

	// 8) slot not allowed for the surface
	r = resolve({ settings: { slot: 'auxiliaryBar' } });
	assert.equal(r.ok, false);
	assert.ok(r.errors.some(e => e.entry.includes('settings') && /not allowed/.test(e.reason)));

	// 9) unknown id / unknown slot
	r = resolve({ nope: { enabled: true } });
	assert.equal(r.ok, false);
	assert.ok(r.errors.some(e => /unknown surface id/.test(e.reason)));

	// 10) manifest parsing: JSONC valid, unknown field, wrong schema, malformed, minimal template
	let p = m.parseSurfaceManifest('{\n // note\n "schema": 1, "surfaces": { "rightbar": { "enabled": true, "slot": "editorTab" } }\n}', 'C:/u/dsh-ide/surfaces.json');
	assert.equal(p.ok, true, JSON.stringify(p.errors));
	assert.equal(p.manifest.surfaces.rightbar.enabled, true);
	p = m.parseSurfaceManifest('{ "schema": 2, "surfaces": {} }', 'f');
	assert.equal(p.ok, false);
	assert.ok(p.errors.some(e => e.entry === 'schema' && e.file === 'f'));
	p = m.parseSurfaceManifest('{ "schema": 1, "surfaces": { "conversation": { "bogus": true } } }', 'f');
	assert.equal(p.ok, false);
	assert.ok(p.errors.some(e => e.entry.includes('bogus')));
	p = m.parseSurfaceManifest('{ "schema": 1, "surfaces": {}', 'f');
	assert.equal(p.ok, false);
	assert.ok(p.errors.length > 0 && p.errors[0].file === 'f' && p.errors[0].entry === 'manifest');
	p = m.parseSurfaceManifest(m.createMinimalSurfaceManifestText(), 'f');
	assert.equal(p.ok, true, JSON.stringify(p.errors));
	assert.equal(Object.keys(p.manifest.surfaces).length, 0, 'minimal manifest must not snapshot built-in defaults');

	console.log('OK workbench surface assembly: 4 builtins, three-state, aux exclusivity, editorTab multi, invalid fail-closed, minimal manifest');
} finally {
	rmSync(dir, { recursive: true, force: true });
}
