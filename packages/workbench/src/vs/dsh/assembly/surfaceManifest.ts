/*---------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------*/

/**
 * User surface manifest parser + validator (21 §3.2/§3.3, schema v1).
 *
 * Pure module: no DOM, no services. `surfaceAssembly.ts` consumes its result.
 * The machine contract reference validator is `scripts/workbench-surfaces/validate.mjs`.
 */

import { parse as parseJson } from '../../base/common/json.js';
import { getParseErrorMessage } from '../../base/common/jsonErrorMessages.js';

export const DSH_SURFACE_SCHEMA_VERSION = 1;
export const DSH_SURFACE_SLOTS = ['auxiliaryBar', 'editorTab'] as const;
export type DshSurfaceSlot = typeof DSH_SURFACE_SLOTS[number];
export const DSH_SURFACE_REQUIRES = ['dshSurface', 'dshConnection', 'dshAccount', 'dshEditorAi'] as const;

export interface IDshSurfaceDescriptor {
	readonly schema: 1;
	readonly id: string;
	readonly displayName: string;
	readonly entry: string;
	readonly allowedSlots: readonly DshSurfaceSlot[];
	readonly defaultSlot: DshSurfaceSlot;
	readonly requires: readonly string[];
	readonly surfaceDependencies: readonly string[];
}

export interface IDshSurfaceOverride {
	readonly installed?: boolean;
	readonly enabled?: boolean;
	readonly slot?: DshSurfaceSlot;
}

export interface IDshSurfaceManifest {
	readonly schema: 1;
	readonly surfaces: Readonly<Record<string, IDshSurfaceOverride>>;
}

export interface IDshSurfaceError {
	readonly file: string;
	readonly entry: string;
	readonly reason: string;
}

export interface IDshManifestParseResult {
	readonly ok: boolean;
	readonly manifest?: IDshSurfaceManifest;
	readonly errors: readonly IDshSurfaceError[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return value !== null && typeof value === 'object' && !Array.isArray(value);
}

const MANIFEST_FIELDS = new Set(['schema', 'surfaces']);
const OVERRIDE_FIELDS = new Set(['installed', 'enabled', 'slot']);
const SLOT_SET = new Set<string>(DSH_SURFACE_SLOTS);

function lineColumn(text: string, offset: number): string {
	const safe = Math.max(0, Math.min(offset, text.length));
	const lines = text.slice(0, safe).split(/\r\n|\n|\r/);
	return `line ${lines.length} column ${lines[lines.length - 1].length + 1}`;
}

/** Parse + structurally validate a JSONC surface manifest. Missing/empty input is the caller's default case. */
export function parseSurfaceManifest(text: string, file: string): IDshManifestParseResult {
	const errors: IDshSurfaceError[] = [];
	const push = (entry: string, reason: string) => errors.push({ file, entry, reason });

	const parseErrors: { error: number; offset: number; length: number }[] = [];
	let value: unknown;
	try {
		value = parseJson(text, parseErrors, { disallowComments: false, allowTrailingComma: false, allowEmptyContent: false });
	} catch (error) {
		push('manifest', `invalid JSONC: ${error instanceof Error ? error.message : String(error)}`);
		return { ok: false, errors };
	}
	if (parseErrors.length > 0) {
		for (const error of parseErrors) {
			push('manifest', `invalid JSONC at ${lineColumn(text, error.offset)} (offset ${error.offset}): ${getParseErrorMessage(error.error as never) ?? `error ${error.error}`}`);
		}
		return { ok: false, errors };
	}
	if (!isRecord(value)) {
		push('manifest', 'manifest must be an object');
		return { ok: false, errors };
	}
	for (const field of Object.keys(value)) {
		if (!MANIFEST_FIELDS.has(field)) {
			push(field, `unknown manifest field "${field}"`);
		}
	}
	if (value.schema !== DSH_SURFACE_SCHEMA_VERSION) {
		push('schema', `schema must be exactly ${DSH_SURFACE_SCHEMA_VERSION}`);
	}
	const surfaces = value.surfaces;
	if (!isRecord(surfaces)) {
		push('surfaces', 'surfaces must be an object');
		return { ok: false, errors };
	}
	const normalized: Record<string, IDshSurfaceOverride> = {};
	for (const id of Object.keys(surfaces)) {
		const entry = `surfaces.${id}`;
		const raw = surfaces[id];
		if (!isRecord(raw)) {
			push(entry, 'override must be an object');
			continue;
		}
		for (const field of Object.keys(raw)) {
			if (!OVERRIDE_FIELDS.has(field)) {
				push(`${entry}.${field}`, `unknown override field "${field}"`);
			}
		}
		const item: { installed?: boolean; enabled?: boolean; slot?: DshSurfaceSlot } = {};
		if ('installed' in raw) {
			if (typeof raw.installed !== 'boolean') {
				push(`${entry}.installed`, 'installed must be a boolean');
			} else {
				item.installed = raw.installed;
			}
		}
		if ('enabled' in raw) {
			if (typeof raw.enabled !== 'boolean') {
				push(`${entry}.enabled`, 'enabled must be a boolean');
			} else {
				item.enabled = raw.enabled;
			}
		}
		if ('slot' in raw) {
			if (typeof raw.slot !== 'string') {
				push(`${entry}.slot`, 'slot must be a string');
			} else if (!SLOT_SET.has(raw.slot)) {
				push(`${entry}.slot`, `unknown slot ${JSON.stringify(raw.slot)}`);
			} else {
				item.slot = raw.slot as DshSurfaceSlot;
			}
		}
		normalized[id] = item;
	}
	if (errors.length > 0) {
		return { ok: false, errors };
	}
	return { ok: true, manifest: { schema: 1, surfaces: normalized }, errors: [] };
}

/** Canonical JSONC text for a brand-new user manifest (minimal override; never snapshots built-in defaults). */
export function createMinimalSurfaceManifestText(): string {
	return [
		'{',
		'\t// DSH-IDE surface \u6e05\u5355\uff08\u6309\u9700\u8986\u76d6\u5185\u7f6e\u9ed8\u8ba4\uff1b\u4fdd\u5b58\u540e\u91cd\u542f\u7a97\u53e3\u751f\u6548\uff09',
		'\t"schema": 1,',
		'\t"surfaces": {}',
		'}',
		'',
	].join('\n');
}
