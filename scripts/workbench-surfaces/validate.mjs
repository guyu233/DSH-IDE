#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse as parseJsonc, printParseErrorCode } from 'jsonc-parser';

export const SURFACE_SCHEMA_VERSION = 1;
export const SUPPORTED_SLOTS = Object.freeze(['auxiliaryBar', 'editorTab']);
export const KNOWN_REQUIRES = Object.freeze([
	'dshSurface',
	'dshConnection',
	'dshAccount',
	'dshEditorAi',
]);

const ID_PATTERN = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;
const DESCRIPTOR_FIELDS = new Set([
	'schema',
	'id',
	'displayName',
	'entry',
	'allowedSlots',
	'defaultSlot',
	'requires',
	'surfaceDependencies',
]);
const OVERRIDE_FIELDS = new Set(['installed', 'enabled', 'slot']);
const MANIFEST_FIELDS = new Set(['schema', 'surfaces']);
const SLOT_SET = new Set(SUPPORTED_SLOTS);
const REQUIRE_SET = new Set(KNOWN_REQUIRES);

function freezeBuiltin(descriptor) {
	return Object.freeze({
		...descriptor,
		allowedSlots: Object.freeze([...descriptor.allowedSlots]),
		requires: Object.freeze([...descriptor.requires]),
		surfaceDependencies: Object.freeze([...descriptor.surfaceDependencies]),
	});
}

export const BUILTIN_SURFACES = Object.freeze([
	freezeBuiltin({
		schema: 1,
		id: 'conversation',
		displayName: '会话',
		entry: './index',
		allowedSlots: ['auxiliaryBar', 'editorTab'],
		defaultSlot: 'auxiliaryBar',
		requires: ['dshSurface', 'dshConnection'],
		surfaceDependencies: [],
	}),
	freezeBuiltin({
		schema: 1,
		id: 'settings',
		displayName: 'DSH 设置',
		entry: './index',
		allowedSlots: ['editorTab'],
		defaultSlot: 'editorTab',
		requires: ['dshSurface'],
		surfaceDependencies: [],
	}),
	freezeBuiltin({
		schema: 1,
		id: 'rightbar',
		displayName: '右侧工具面板',
		entry: './index',
		allowedSlots: ['editorTab', 'auxiliaryBar'],
		defaultSlot: 'editorTab',
		requires: ['dshSurface'],
		surfaceDependencies: [],
	}),
	freezeBuiltin({
		schema: 1,
		id: 'plugin-manager',
		displayName: '插件管理',
		entry: './index',
		allowedSlots: ['editorTab', 'auxiliaryBar'],
		defaultSlot: 'editorTab',
		requires: ['dshSurface'],
		surfaceDependencies: [],
	}),
]);

export const BUILTIN_DEFAULTS = Object.freeze({
	conversation: Object.freeze({ installed: true, enabled: true }),
	settings: Object.freeze({ installed: true, enabled: true }),
	rightbar: Object.freeze({ installed: true, enabled: false }),
	'plugin-manager': Object.freeze({ installed: true, enabled: false }),
});

function isRecord(value) {
	return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function asFile(file, fallback) {
	return typeof file === 'string' && file.length > 0 ? file : fallback;
}

function pushError(errors, file, entry, reason) {
	errors.push({ file, entry, reason });
}

function locationOf(text, offset) {
	const safeOffset = Math.max(0, Math.min(offset ?? 0, text.length));
	const lines = text.slice(0, safeOffset).split(/\r\n|\n|\r/);
	return `line ${lines.length} column ${lines[lines.length - 1].length + 1}`;
}

function parseJsoncText(text, file, entry = 'manifest') {
	const errors = [];
	let value;
	try {
		value = parseJsonc(text, errors, {
			allowTrailingComma: false,
			disallowComments: false,
		});
	} catch (error) {
		return {
			ok: false,
			value: undefined,
			errors: [{
				file,
				entry,
				reason: `invalid JSONC: ${error instanceof Error ? error.message : String(error)}`,
			}],
		};
	}
	if (errors.length > 0) {
		return {
			ok: false,
			value: undefined,
			errors: errors.map((error) => ({
				file,
				entry,
				reason: `invalid JSONC at ${locationOf(text, error.offset)} (offset ${error.offset}): ${printParseErrorCode(error.error) ?? `error ${error.error}`}`,
			})),
		};
	}
	return { ok: true, value, errors: [] };
}

function validEntry(value) {
	if (typeof value !== 'string' || !value.startsWith('./') || value.includes('\\') || value.includes('\0')) {
		return false;
	}
	const segments = value.slice(2).split('/');
	return segments.every((segment) => segment.length > 0 && segment !== '.' && segment !== '..');
}

function cloneDescriptor(descriptor) {
	return {
		...descriptor,
		allowedSlots: Array.isArray(descriptor.allowedSlots) ? [...descriptor.allowedSlots] : descriptor.allowedSlots,
		requires: Array.isArray(descriptor.requires) ? [...descriptor.requires] : descriptor.requires,
		surfaceDependencies: Array.isArray(descriptor.surfaceDependencies)
			? [...descriptor.surfaceDependencies]
			: descriptor.surfaceDependencies,
	};
}

export function validateSurfaceDescriptor(descriptor, { file = '<descriptor>' } = {}) {
	const errors = [];
	const source = asFile(file, '<descriptor>');
	const fail = (entry, reason) => pushError(errors, source, entry, reason);

	if (!isRecord(descriptor)) {
		fail('surface.json', 'descriptor must be an object');
		return { ok: false, errors };
	}

	for (const field of Object.keys(descriptor)) {
		if (!DESCRIPTOR_FIELDS.has(field)) {
			fail(field, `unknown descriptor field "${field}"`);
		}
	}

	if (descriptor.schema !== SURFACE_SCHEMA_VERSION) {
		fail('schema', `schema must be exactly ${SURFACE_SCHEMA_VERSION}`);
	}

	const id = descriptor.id;
	if (typeof id !== 'string' || !ID_PATTERN.test(id)) {
		fail('id', 'id must be a lowercase kebab-case string');
	}

	if (typeof descriptor.displayName !== 'string' || descriptor.displayName.trim().length === 0) {
		fail('displayName', 'displayName must be a non-empty string');
	}

	if (!validEntry(descriptor.entry)) {
		fail('entry', 'entry must be a relative path inside the surface directory starting with "./"');
	}

	let allowedSlotsValid = false;
	if (!Array.isArray(descriptor.allowedSlots)) {
		fail('allowedSlots', 'allowedSlots must be an array');
	} else if (descriptor.allowedSlots.length === 0) {
		fail('allowedSlots', 'allowedSlots must not be empty');
	} else {
		allowedSlotsValid = true;
		const seen = new Set();
		descriptor.allowedSlots.forEach((slot, index) => {
			if (typeof slot !== 'string' || !SLOT_SET.has(slot)) {
				fail(`allowedSlots[${index}]`, `unknown slot ${JSON.stringify(slot)}`);
				allowedSlotsValid = false;
				return;
			}
			if (seen.has(slot)) {
				fail(`allowedSlots[${index}]`, `duplicate slot "${slot}"`);
				allowedSlotsValid = false;
			}
			seen.add(slot);
		});
	}

	if (typeof descriptor.defaultSlot !== 'string' || !SLOT_SET.has(descriptor.defaultSlot)) {
		fail('defaultSlot', `defaultSlot must be one of: ${SUPPORTED_SLOTS.join(', ')}`);
	} else if (
		allowedSlotsValid
		&& Array.isArray(descriptor.allowedSlots)
		&& !descriptor.allowedSlots.includes(descriptor.defaultSlot)
	) {
		fail('defaultSlot', `defaultSlot "${descriptor.defaultSlot}" must be listed in allowedSlots`);
	}

	if (!Array.isArray(descriptor.requires)) {
		fail('requires', 'requires must be an array');
	} else {
		descriptor.requires.forEach((service, index) => {
			if (typeof service !== 'string' || !REQUIRE_SET.has(service)) {
				fail(`requires[${index}]`, `unknown required service ${JSON.stringify(service)}`);
			}
		});
	}

	if (!Array.isArray(descriptor.surfaceDependencies)) {
		fail('surfaceDependencies', 'surfaceDependencies must be an array');
	} else {
		const seen = new Set();
		descriptor.surfaceDependencies.forEach((dependency, index) => {
			if (typeof dependency !== 'string' || dependency.length === 0) {
				fail(`surfaceDependencies[${index}]`, 'dependency must be a non-empty string');
				return;
			}
			if (typeof id === 'string' && dependency === id) {
				fail(`surfaceDependencies[${index}]`, `surface cannot depend on itself ("${dependency}")`);
			}
			if (seen.has(dependency)) {
				fail(`surfaceDependencies[${index}]`, `duplicate dependency "${dependency}"`);
			}
			seen.add(dependency);
		});
	}

	return { ok: errors.length === 0, errors };
}

function looksLikeDescriptor(value) {
	return isRecord(value)
		&& ('schema' in value || 'id' in value || 'allowedSlots' in value || 'surfaceDependencies' in value);
}

function normalizeCatalog(catalog, file) {
	const errors = [];
	const items = [];
	const source = asFile(file, '<catalog>');

	const addRaw = (raw, fallbackDir, sourceFile) => {
		if (isRecord(raw) && isRecord(raw.descriptor)) {
			items.push({
				descriptor: raw.descriptor,
				dir: raw.dir ?? fallbackDir,
				file: asFile(raw.file, asFile(sourceFile, source)),
			});
			return;
		}
		if (isRecord(raw)) {
			items.push({
				descriptor: raw,
				dir: fallbackDir ?? raw.id,
				file: asFile(sourceFile, source),
			});
			return;
		}
		pushError(errors, asFile(sourceFile, source), 'catalog', 'catalog entry must be an object');
	};

	if (Array.isArray(catalog)) {
		catalog.forEach((raw, index) => addRaw(raw, undefined, asFile(source, `<catalog>[${index}]`)));
	} else if (catalog instanceof Map) {
		for (const [key, raw] of catalog.entries()) {
			addRaw(raw, String(key), source);
		}
	} else if (isRecord(catalog)) {
		if (Array.isArray(catalog.surfaces)) {
			catalog.surfaces.forEach((raw, index) => addRaw(raw, undefined, asFile(source, `<catalog>.surfaces[${index}]`)));
		} else if (isRecord(catalog.surfaces)) {
			for (const [dir, raw] of Object.entries(catalog.surfaces)) {
				addRaw(raw, dir, source);
			}
		} else if (Array.isArray(catalog.descriptors)) {
			catalog.descriptors.forEach((raw, index) => addRaw(raw, undefined, asFile(source, `<catalog>.descriptors[${index}]`)));
		} else if (looksLikeDescriptor(catalog)) {
			addRaw(catalog, catalog.id, source);
		} else {
			for (const [dir, raw] of Object.entries(catalog)) {
				if (isRecord(raw)) {
					addRaw(raw, dir, source);
				} else {
					pushError(errors, source, `catalog.${dir}`, 'catalog entry must be an object');
				}
			}
		}
	} else {
		pushError(errors, source, 'catalog', 'catalog must be an array, map, or object');
	}

	return { items, errors };
}

function findDependencyCycles(descriptors) {
	const order = [];
	const graph = new Map();
	for (const descriptor of descriptors) {
		const id = descriptor.id;
		if (typeof id !== 'string' || graph.has(id)) {
			continue;
		}
		order.push(id);
		graph.set(id, []);
	}
	for (const descriptor of descriptors) {
		const id = descriptor.id;
		if (!graph.has(id) || !Array.isArray(descriptor.surfaceDependencies)) {
			continue;
		}
		const deps = new Set();
		for (const dependency of descriptor.surfaceDependencies) {
			if (typeof dependency === 'string' && graph.has(dependency) && dependency !== id) {
				deps.add(dependency);
			}
		}
		graph.set(id, [...deps]);
	}

	const index = new Map();
	const low = new Map();
	const onStack = new Set();
	const stack = [];
	const cycles = [];
	let counter = 0;

	const visit = (node) => {
		index.set(node, counter);
		low.set(node, counter);
		counter += 1;
		stack.push(node);
		onStack.add(node);

		for (const next of graph.get(node) ?? []) {
			if (!index.has(next)) {
				visit(next);
				low.set(node, Math.min(low.get(node), low.get(next)));
			} else if (onStack.has(next)) {
				low.set(node, Math.min(low.get(node), index.get(next)));
			}
		}

		if (low.get(node) === index.get(node)) {
			const component = [];
			let current;
			do {
				current = stack.pop();
				onStack.delete(current);
				component.push(current);
			} while (current !== node);
			if (component.length > 1) {
				component.sort((a, b) => order.indexOf(a) - order.indexOf(b));
				cycles.push(component);
			}
		}
	};

	for (const id of order) {
		if (!index.has(id)) {
			visit(id);
		}
	}
	cycles.sort((a, b) => order.indexOf(a[0]) - order.indexOf(b[0]));
	return cycles;
}

export function validateCatalog(catalog, { file = '<catalog>' } = {}) {
	const normalized = normalizeCatalog(catalog, file);
	const errors = [...normalized.errors];
	const descriptors = [];
	const byId = new Map();
	const byDir = new Map();

	for (const item of normalized.items) {
		const result = validateSurfaceDescriptor(item.descriptor, { file: item.file });
		if (!result.ok) {
			errors.push(...result.errors);
			continue;
		}

		const descriptor = cloneDescriptor(item.descriptor);
		descriptors.push(descriptor);

		if (typeof item.dir === 'string' && item.dir.length > 0 && item.dir !== descriptor.id) {
			pushError(errors, item.file, 'catalog.dir', `directory "${item.dir}" does not match id "${descriptor.id}"`);
		}

		if (byId.has(descriptor.id)) {
			const previous = byId.get(descriptor.id);
			pushError(errors, item.file, `catalog.${descriptor.id}`, `duplicate surface id "${descriptor.id}" (also in "${previous.dir ?? previous.file}")`);
		} else {
			byId.set(descriptor.id, { dir: item.dir, file: item.file });
		}

		if (typeof item.dir === 'string' && item.dir.length > 0) {
			if (byDir.has(item.dir)) {
				const previous = byDir.get(item.dir);
				pushError(errors, item.file, `catalog.${item.dir}`, `duplicate surface directory "${item.dir}" (also id "${previous}")`);
			} else {
				byDir.set(item.dir, descriptor.id);
			}
		}
	}

	const uniqueDescriptors = [...new Map(descriptors.map((descriptor) => [descriptor.id, descriptor])).values()];
	for (const cycle of findDependencyCycles(uniqueDescriptors)) {
		pushError(errors, asFile(file, '<catalog>'), 'catalog.surfaceDependencies', `surface dependency cycle among ids: ${cycle.join(', ')}`);
	}

	return { ok: errors.length === 0, errors, descriptors: uniqueDescriptors };
}

function validateOverrideMap(surfaces, { file, descriptors }) {
	const errors = [];
	const overrides = {};
	const source = asFile(file, '<manifest>');
	const byId = new Map(descriptors.map((descriptor) => [descriptor.id, descriptor]));

	if (!isRecord(surfaces)) {
		pushError(errors, source, 'surfaces', 'surfaces must be an object');
		return { ok: false, errors, overrides };
	}

	for (const id of Object.keys(surfaces)) {
		const entry = `surfaces.${id}`;
		const descriptor = byId.get(id);
		if (!descriptor) {
			pushError(errors, source, entry, `unknown surface id "${id}"`);
			continue;
		}

		const value = surfaces[id];
		if (!isRecord(value)) {
			pushError(errors, source, entry, 'override must be an object');
			continue;
		}

		for (const field of Object.keys(value)) {
			if (!OVERRIDE_FIELDS.has(field)) {
				pushError(errors, source, `${entry}.${field}`, `unknown override field "${field}"`);
			}
		}

		const normalized = {};
		if ('installed' in value) {
			if (typeof value.installed !== 'boolean') {
				pushError(errors, source, `${entry}.installed`, 'installed must be a boolean');
			} else {
				normalized.installed = value.installed;
			}
		}
		if ('enabled' in value) {
			if (typeof value.enabled !== 'boolean') {
				pushError(errors, source, `${entry}.enabled`, 'enabled must be a boolean');
			} else {
				normalized.enabled = value.enabled;
			}
		}
		if ('slot' in value) {
			if (typeof value.slot !== 'string') {
				pushError(errors, source, `${entry}.slot`, 'slot must be a string');
			} else if (!SLOT_SET.has(value.slot)) {
				pushError(errors, source, `${entry}.slot`, `unknown slot ${JSON.stringify(value.slot)}`);
			} else if (!descriptor.allowedSlots.includes(value.slot)) {
				pushError(errors, source, `${entry}.slot`, `slot "${value.slot}" is not allowed for surface "${id}"`);
			} else {
				normalized.slot = value.slot;
			}
		}
		overrides[id] = normalized;
	}

	return { ok: errors.length === 0, errors, overrides };
}

export function validateUserManifest(textOrObject, { file = '<manifest>', catalog = BUILTIN_SURFACES } = {}) {
	const source = asFile(file, '<manifest>');
	const errors = [];
	const { items } = normalizeCatalog(catalog, '<catalog>');
	const descriptors = items.map((item) => item.descriptor).filter(isRecord);

	let manifest = textOrObject;
	if (typeof textOrObject === 'string') {
		const parsed = parseJsoncText(textOrObject, source, 'manifest');
		if (!parsed.ok) {
			return { ok: false, errors: parsed.errors, overrides: {}, manifest: undefined };
		}
		manifest = parsed.value;
	}

	if (!isRecord(manifest)) {
		pushError(errors, source, 'manifest', 'manifest must be an object');
		return { ok: false, errors, overrides: {}, manifest };
	}

	for (const field of Object.keys(manifest)) {
		if (!MANIFEST_FIELDS.has(field)) {
			pushError(errors, source, field, `unknown manifest field "${field}"`);
		}
	}
	if (manifest.schema !== SURFACE_SCHEMA_VERSION) {
		pushError(errors, source, 'schema', `schema must be exactly ${SURFACE_SCHEMA_VERSION}`);
	}

	const overrideResult = validateOverrideMap(manifest.surfaces, { file: source, descriptors });
	errors.push(...overrideResult.errors);

	return {
		ok: errors.length === 0,
		errors,
		overrides: overrideResult.overrides,
		manifest,
	};
}

function getCatalogDefaults(catalog) {
	if (isRecord(catalog) && isRecord(catalog.defaults)) {
		return catalog.defaults;
	}
	return {};
}

function defaultStateFor(catalog, descriptor) {
	const explicit = getCatalogDefaults(catalog)[descriptor.id];
	const builtin = BUILTIN_DEFAULTS[descriptor.id] ?? { installed: true, enabled: false };
	return {
		installed: typeof explicit?.installed === 'boolean' ? explicit.installed : builtin.installed,
		enabled: typeof explicit?.enabled === 'boolean' ? explicit.enabled : builtin.enabled,
		slot: descriptor.defaultSlot,
	};
}

function unwrapOverrides(overrides, file, errors) {
	if (overrides === undefined || overrides === null) {
		return {};
	}
	if (isRecord(overrides)
		&& Object.hasOwn(overrides, 'schema')
		&& Object.hasOwn(overrides, 'surfaces')) {
		return overrides.surfaces;
	}
	if (isRecord(overrides)) {
		return overrides;
	}
	pushError(errors, asFile(file, '<assembly>'), 'overrides', 'overrides must be an object');
	return {};
}

export function validateAssembly({ catalog = BUILTIN_SURFACES, overrides = {}, file = '<assembly>' } = {}) {
	const source = asFile(file, '<assembly>');
	const errors = [];
	const catalogResult = validateCatalog(catalog, { file: source });
	errors.push(...catalogResult.errors);

	const descriptors = catalogResult.descriptors;
	const byId = new Map(descriptors.map((descriptor) => [descriptor.id, descriptor]));
	const overrideInput = unwrapOverrides(overrides, source, errors);
	const overrideResult = validateOverrideMap(overrideInput, { file: source, descriptors });
	errors.push(...overrideResult.errors);

	const effective = [];
	const stateById = new Map();
	for (const descriptor of descriptors) {
		const base = defaultStateFor(catalog, descriptor);
		const override = overrideResult.overrides[descriptor.id] ?? {};
		const state = {
			id: descriptor.id,
			installed: typeof override.installed === 'boolean' ? override.installed : base.installed,
			enabled: typeof override.enabled === 'boolean' ? override.enabled : base.enabled,
			slot: typeof override.slot === 'string' ? override.slot : base.slot,
		};
		stateById.set(state.id, state);
		effective.push(state);
	}

	for (const state of effective) {
		const descriptor = byId.get(state.id);
		if (state.enabled === true && state.installed === false) {
			pushError(errors, source, `surfaces.${state.id}`, `surface "${state.id}" cannot be enabled while installed is false`);
		}
		if (typeof state.slot !== 'string' || !SLOT_SET.has(state.slot)) {
			pushError(errors, source, `surfaces.${state.id}.slot`, `surface "${state.id}" has unknown slot ${JSON.stringify(state.slot)}`);
		} else if (descriptor && !descriptor.allowedSlots.includes(state.slot)) {
			pushError(errors, source, `surfaces.${state.id}.slot`, `surface "${state.id}" slot "${state.slot}" is not allowed`);
		}
	}

	for (const descriptor of descriptors) {
		for (const dependency of descriptor.surfaceDependencies) {
			const dependencyState = stateById.get(dependency);
			if (!byId.has(dependency)) {
				pushError(errors, source, `surfaces.${descriptor.id}.surfaceDependencies`, `surface "${descriptor.id}" depends on unknown surface "${dependency}"`);
				continue;
			}
			if (!dependencyState.installed) {
				pushError(errors, source, `surfaces.${descriptor.id}.surfaceDependencies`, `surface "${descriptor.id}" depends on surface "${dependency}" which is not installed`);
			} else if (!dependencyState.enabled) {
				pushError(errors, source, `surfaces.${descriptor.id}.surfaceDependencies`, `surface "${descriptor.id}" depends on surface "${dependency}" which is disabled`);
			}
		}
	}

	const auxiliaryConflicts = effective
		.filter((state) => state.enabled === true && state.slot === 'auxiliaryBar')
		.map((state) => state.id);
	if (auxiliaryConflicts.length > 1) {
		pushError(errors, source, 'surfaces', `auxiliaryBar can have at most one enabled surface; conflicts: ${auxiliaryConflicts.join(', ')}`);
	}

	return { ok: errors.length === 0, errors, effective };
}

export function loadManifestFile(filePath, { catalog = BUILTIN_SURFACES } = {}) {
	const file = String(filePath);
	let text;
	try {
		const stat = fs.statSync(file);
		if (stat.isDirectory()) {
			return {
				ok: false,
				source: 'file',
				merged: [],
				errors: [{ file, entry: 'manifest', reason: 'manifest path is a directory' }],
				overrides: {},
				file,
			};
		}
		text = fs.readFileSync(file, 'utf8');
	} catch (error) {
		if (error && error.code === 'ENOENT') {
			const assembly = validateAssembly({ catalog, overrides: {}, file });
			return {
				ok: assembly.ok,
				source: 'defaults',
				merged: assembly.effective,
				errors: assembly.errors,
				overrides: {},
				file,
			};
		}
		return {
			ok: false,
			source: 'file',
			merged: [],
			errors: [{ file, entry: 'manifest', reason: `cannot read manifest: ${error instanceof Error ? error.message : String(error)}` }],
			overrides: {},
			file,
		};
	}

	const manifestResult = validateUserManifest(text, { file, catalog });
	if (!manifestResult.ok) {
		return {
			ok: false,
			source: 'file',
			merged: [],
			errors: manifestResult.errors,
			overrides: manifestResult.overrides,
			file,
		};
	}

	const assembly = validateAssembly({ catalog, overrides: manifestResult.overrides, file });
	return {
		ok: assembly.ok,
		source: 'file',
		merged: assembly.ok ? assembly.effective : [],
		errors: assembly.errors,
		overrides: manifestResult.overrides,
		effective: assembly.effective,
		file,
	};
}

function loadCatalogDirectory(catalogDir) {
	const errors = [];
	const items = [];
	let entries;
	try {
		entries = fs.readdirSync(catalogDir, { withFileTypes: true });
	} catch (error) {
		return {
			items,
			errors: [{ file: catalogDir, entry: 'catalog', reason: `cannot read catalog directory: ${error instanceof Error ? error.message : String(error)}` }],
		};
	}

	for (const entry of entries.filter((candidate) => candidate.isDirectory()).sort((a, b) => a.name.localeCompare(b.name))) {
		const surfaceFile = path.join(catalogDir, entry.name, 'surface.json');
		if (!fs.existsSync(surfaceFile)) {
			pushError(errors, surfaceFile, entry.name, 'missing surface.json');
			continue;
		}
		let text;
		try {
			text = fs.readFileSync(surfaceFile, 'utf8');
		} catch (error) {
			pushError(errors, surfaceFile, 'surface.json', `cannot read surface.json: ${error instanceof Error ? error.message : String(error)}`);
			continue;
		}
		const parsed = parseJsoncText(text, surfaceFile, 'surface.json');
		if (!parsed.ok) {
			errors.push(...parsed.errors);
			continue;
		}
		items.push({ descriptor: parsed.value, dir: entry.name, file: surfaceFile });
	}

	return { items, errors };
}

function parseCliArguments(argv) {
	let catalogDir;
	let manifestPath;
	let defaults = false;
	const errors = [];

	for (let index = 0; index < argv.length; index += 1) {
		const arg = argv[index];
		if (arg === '--defaults') {
			defaults = true;
			continue;
		}
		if (arg === '--catalog' || arg.startsWith('--catalog=')) {
			catalogDir = arg === '--catalog' ? argv[index + 1] : arg.slice('--catalog='.length);
			index += arg === '--catalog' ? 1 : 0;
			continue;
		}
		if (arg === '--manifest' || arg.startsWith('--manifest=')) {
			manifestPath = arg === '--manifest' ? argv[index + 1] : arg.slice('--manifest='.length);
			index += arg === '--manifest' ? 1 : 0;
			continue;
		}
		errors.push(`unknown argument "${arg}"`);
	}

	if (!defaults && !catalogDir) {
		errors.push('--catalog <dir> is required unless --defaults is used');
	}
	if (catalogDir === '' || manifestPath === '') {
		errors.push('path arguments must not be empty');
	}
	return { catalogDir, manifestPath, defaults, errors };
}

function runCli(argv) {
	const args = parseCliArguments(argv);
	if (args.errors.length > 0) {
		for (const reason of args.errors) {
			console.error(reason);
		}
		return 2;
	}

	let result;
	if (args.defaults) {
		const assembly = validateAssembly({ catalog: BUILTIN_SURFACES, overrides: {}, file: '<defaults>' });
		result = {
			ok: assembly.ok,
			source: 'defaults',
			catalog: 'builtin',
			merged: assembly.effective,
			errors: assembly.errors,
		};
	} else {
		const catalog = loadCatalogDirectory(path.resolve(args.catalogDir));
		if (args.manifestPath) {
			const loaded = loadManifestFile(path.resolve(args.manifestPath), { catalog: catalog.items });
			result = {
				...loaded,
				errors: [...catalog.errors, ...loaded.errors],
				ok: catalog.errors.length === 0 && loaded.ok,
			};
		} else {
			const assembly = validateAssembly({ catalog: catalog.items, overrides: {}, file: '<defaults>' });
			result = {
				ok: catalog.errors.length === 0 && assembly.ok,
				source: 'defaults',
				merged: assembly.effective,
				errors: [...catalog.errors, ...assembly.errors],
			};
		}
	}

	console.log(JSON.stringify(result, null, 2));
	return result.ok ? 0 : 1;
}

const invokedPath = process.argv[1] ? path.resolve(process.argv[1]) : '';
const modulePath = fileURLToPath(import.meta.url);
if (invokedPath.toLowerCase() === modulePath.toLowerCase()) {
	process.exitCode = runCli(process.argv.slice(2));
}

export default {
	SURFACE_SCHEMA_VERSION,
	SUPPORTED_SLOTS,
	KNOWN_REQUIRES,
	BUILTIN_SURFACES,
	BUILTIN_DEFAULTS,
	validateSurfaceDescriptor,
	validateCatalog,
	validateUserManifest,
	validateAssembly,
	loadManifestFile,
};
