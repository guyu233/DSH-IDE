#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import {
	BUILTIN_SURFACES,
	validateAssembly,
	validateCatalog,
	validateSurfaceDescriptor,
	validateUserManifest,
	loadManifestFile,
} from './workbench-surfaces/validate.mjs';

let cases = 0;

function check(name, body) {
	body();
	cases += 1;
	console.log(`OK ${name}`);
}

function errorText(result) {
	return result.errors.map((error) => `${error.file}|${error.entry}|${error.reason}`).join('\n');
}

function assertErrorContains(result, needle, label = 'expected validation error') {
	assert.equal(result.ok, false, `${label}: expected ok=false, got ${JSON.stringify(result)}`);
	assert.ok(
		errorText(result).includes(needle),
		`${label}: expected error containing ${JSON.stringify(needle)}, got ${errorText(result)}`,
	);
}

function descriptor(id, surfaceDependencies = [], extra = {}) {
	return {
		schema: 1,
		id,
		displayName: id,
		entry: './index',
		allowedSlots: ['editorTab'],
		defaultSlot: 'editorTab',
		requires: ['dshSurface'],
		surfaceDependencies,
		...extra,
	};
}

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-surfaces-'));

try {
	check('legal descriptor and minimal manifest', () => {
		assert.equal(validateSurfaceDescriptor(descriptor('basic'), { file: 'surface.json' }).ok, true);
		const manifest = validateUserManifest(
			'{ /* minimal */ "schema": 1, "surfaces": {} }',
			{ file: 'surfaces.json', catalog: BUILTIN_SURFACES },
		);
		assert.equal(manifest.ok, true, errorText(manifest));
		const assembly = validateAssembly({ catalog: BUILTIN_SURFACES, overrides: manifest.overrides });
		assert.equal(assembly.ok, true, errorText(assembly));
	});

	check('missing manifest file uses defaults', () => {
		const missing = path.join(tempDir, 'missing-surfaces.json');
		const result = loadManifestFile(missing, { catalog: BUILTIN_SURFACES });
		assert.equal(result.ok, true, errorText(result));
		assert.equal(result.source, 'defaults');
		assert.deepEqual(result.errors, []);
		assert.deepEqual(result.merged, [
			{ id: 'conversation', installed: true, enabled: true, slot: 'auxiliaryBar' },
			{ id: 'settings', installed: true, enabled: true, slot: 'editorTab' },
			{ id: 'rightbar', installed: true, enabled: false, slot: 'editorTab' },
			{ id: 'plugin-manager', installed: true, enabled: false, slot: 'editorTab' },
		]);
	});

	check('legal empty override uses defaults', () => {
		const file = path.join(tempDir, 'empty-surfaces.json');
		fs.writeFileSync(file, '{\n  // no overrides\n  "schema": 1,\n  "surfaces": {}\n}\n', 'utf8');
		const result = loadManifestFile(file, { catalog: BUILTIN_SURFACES });
		assert.equal(result.ok, true, errorText(result));
		assert.equal(result.source, 'file');
		assert.equal(result.merged[0].slot, 'auxiliaryBar');
		assert.equal(result.merged[0].enabled, true);
	});

	check('illegal JSONC is rejected with position', () => {
		const file = path.join(tempDir, 'broken-surfaces.json');
		fs.writeFileSync(file, '{ "schema": 1, "surfaces": { "conversation": { "enabled": } } }', 'utf8');
		const result = loadManifestFile(file, { catalog: BUILTIN_SURFACES });
		assertErrorContains(result, 'invalid JSONC at line', 'illegal JSONC');
		assert.ok(errorText(result).includes(file));
	});

	check('unknown surface id is rejected', () => {
		const result = validateUserManifest({ schema: 1, surfaces: { mystery: { enabled: true } } }, { file: 'surfaces.json' });
		assertErrorContains(result, 'mystery', 'unknown id');
	});

	check('unknown slot is rejected', () => {
		const result = validateUserManifest(
			{ schema: 1, surfaces: { conversation: { slot: 'panel.bottom' } } },
			{ file: 'surfaces.json' },
		);
		assertErrorContains(result, 'unknown slot', 'unknown slot');
	});

	check('slot outside allowedSlots is rejected', () => {
		const result = validateUserManifest(
			{ schema: 1, surfaces: { settings: { slot: 'auxiliaryBar' } } },
			{ file: 'surfaces.json' },
		);
		assertErrorContains(result, 'not allowed for surface "settings"', 'slot outside allowedSlots');
	});

	check('enabled true with installed false is rejected', () => {
		const result = validateAssembly({
			catalog: BUILTIN_SURFACES,
			overrides: { conversation: { installed: false, enabled: true } },
			file: 'surfaces.json',
		});
		assertErrorContains(result, 'conversation', 'enabled/installed conflict');
	});

	check('missing dependency surface is rejected', () => {
		const result = validateAssembly({
			catalog: [descriptor('dependent', ['missing'])],
			overrides: { dependent: { enabled: true } },
			file: 'surfaces.json',
		});
		assertErrorContains(result, 'missing', 'missing dependency');
	});

	check('dependency installed false is rejected', () => {
		const catalog = [descriptor('provider'), descriptor('dependent', ['provider'])];
		const result = validateAssembly({
			catalog,
			overrides: { dependent: { enabled: true }, provider: { installed: false } },
			file: 'surfaces.json',
		});
		assertErrorContains(result, 'not installed', 'dependency not installed');
	});

	check('dependency enabled false is rejected', () => {
		const catalog = [descriptor('provider'), descriptor('dependent', ['provider'])];
		const result = validateAssembly({
			catalog,
			overrides: { dependent: { enabled: true } },
			file: 'surfaces.json',
		});
		assertErrorContains(result, 'disabled', 'dependency disabled');
	});

	check('dependency cycle is rejected', () => {
		const catalog = [descriptor('alpha', ['beta']), descriptor('beta', ['alpha'])];
		const result = validateAssembly({
			catalog,
			overrides: { alpha: { enabled: true }, beta: { enabled: true } },
			file: 'surfaces.json',
		});
		assertErrorContains(result, 'cycle', 'dependency cycle');
		assert.ok(errorText(result).includes('alpha'));
		assert.ok(errorText(result).includes('beta'));
	});

	check('schema version mismatch is rejected', () => {
		const manifest = validateUserManifest({ schema: 2, surfaces: {} }, { file: 'surfaces.json' });
		assertErrorContains(manifest, 'schema must be exactly 1', 'manifest schema mismatch');
		const surface = validateSurfaceDescriptor(descriptor('basic', [], { schema: 2 }), { file: 'surface.json' });
		assertErrorContains(surface, 'schema must be exactly 1', 'descriptor schema mismatch');
	});

	check('two enabled auxiliaryBar surfaces are rejected', () => {
		const result = validateAssembly({
			catalog: BUILTIN_SURFACES,
			overrides: { rightbar: { enabled: true, slot: 'auxiliaryBar' } },
			file: 'surfaces.json',
		});
		assertErrorContains(result, 'auxiliaryBar can have at most one', 'auxiliaryBar conflict');
		assert.ok(errorText(result).includes('conversation'));
		assert.ok(errorText(result).includes('rightbar'));
	});

	check('multiple enabled editorTab surfaces are allowed', () => {
		const result = validateAssembly({
			catalog: BUILTIN_SURFACES,
			overrides: {
				rightbar: { enabled: true, slot: 'editorTab' },
				'plugin-manager': { enabled: true, slot: 'editorTab' },
			},
			file: 'surfaces.json',
		});
		assert.equal(result.ok, true, errorText(result));
	});

	check('zero enabled surfaces are allowed', () => {
		const result = validateAssembly({
			catalog: BUILTIN_SURFACES,
			overrides: {
				conversation: { enabled: false },
				settings: { enabled: false },
			},
			file: 'surfaces.json',
		});
		assert.equal(result.ok, true, errorText(result));
	});

	check('unknown top-level manifest field is rejected', () => {
		const result = validateUserManifest(
			{ schema: 1, surfaces: {}, extra: true },
			{ file: 'surfaces.json' },
		);
		assertErrorContains(result, 'unknown manifest field "extra"', 'top-level unknown field');
	});

	check('unknown override field is rejected', () => {
		const result = validateUserManifest(
			{ schema: 1, surfaces: { conversation: { openOnStartup: true } } },
			{ file: 'surfaces.json' },
		);
		assertErrorContains(result, 'unknown override field "openOnStartup"', 'override unknown field');
	});

	check('unknown descriptor field is rejected', () => {
		const result = validateSurfaceDescriptor(
			descriptor('basic', [], { mysterious: true }),
			{ file: 'surface.json' },
		);
		assertErrorContains(result, 'unknown descriptor field "mysterious"', 'descriptor unknown field');
	});

	check('unknown requires service is rejected', () => {
		const result = validateSurfaceDescriptor(
			descriptor('basic', [], { requires: ['dshSurface', 'dshMagic'] }),
			{ file: 'surface.json' },
		);
		assertErrorContains(result, 'dshMagic', 'unknown requires service');
	});

	check('catalog duplicate id and directory mismatch are rejected', () => {
		const duplicate = validateCatalog([
			{ descriptor: descriptor('same'), dir: 'one' },
			{ descriptor: descriptor('same'), dir: 'two' },
		]);
		assertErrorContains(duplicate, 'duplicate surface id', 'duplicate catalog id');
		const mismatch = validateCatalog([{ descriptor: descriptor('actual'), dir: 'other' }]);
		assertErrorContains(mismatch, 'does not match id', 'catalog dir mismatch');
	});
} finally {
	fs.rmSync(tempDir, { recursive: true, force: true });
}

console.log(`OK surface manifest validation: ${cases} cases`);
