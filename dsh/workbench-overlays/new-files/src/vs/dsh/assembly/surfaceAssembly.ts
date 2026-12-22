/*---------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------*/

/**
 * Pure surface assembly resolution (WB-Q22 / 21 \u00a73.1\u2013\u00a73.4).
 *
 * Input: built-in catalog + user manifest overrides. Output: effective state per
 * surface plus a fail-closed error list. No DOM, no services \u2014 unit-testable by
 * bundling this module directly (see scripts/probe-workbench-surface-assembly.test.mjs).
 */

import type { IDshSurfaceDescriptor, IDshSurfaceError, IDshSurfaceOverride, DshSurfaceSlot } from './surfaceManifest.js';

export interface IDshSurfaceResolution {
	readonly id: string;
	readonly installed: boolean;
	readonly enabled: boolean;
	readonly slot: DshSurfaceSlot;
}

export interface IDshSurfaceAssemblyResult {
	readonly ok: boolean;
	readonly errors: readonly IDshSurfaceError[];
	/** Effective state for every catalog surface, in catalog order (only meaningful when ok). */
	readonly effective: readonly IDshSurfaceResolution[];
	/** Ids of surfaces that are installed + enabled, in dependency order. */
	readonly active: readonly string[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function findCycles(descriptors: readonly IDshSurfaceDescriptor[]): string[][] {
	const byId = new Map(descriptors.map(d => [d.id, d]));
	const state = new Map<string, 1 | 2>(); // 1 = visiting, 2 = done
	const stack: string[] = [];
	const cycles: string[][] = [];
	const visit = (id: string): void => {
		state.set(id, 1);
		stack.push(id);
		for (const dep of byId.get(id)?.surfaceDependencies ?? []) {
			if (!byId.has(dep)) continue;
			if (state.get(dep) === 1) {
				const start = stack.indexOf(dep);
				if (start >= 0) cycles.push(stack.slice(start));
			} else if (!state.has(dep)) {
				visit(dep);
			}
		}
		stack.pop();
		state.set(id, 2);
	};
	for (const d of descriptors) if (!state.has(d.id)) visit(d.id);
	return cycles;
}

/** Topological order (dependencies first); ties broken by catalog order. */
function orderByDependencies(descriptors: readonly IDshSurfaceDescriptor[]): string[] {
	const byId = new Map(descriptors.map(d => [d.id, d]));
	const order: string[] = [];
	const seen = new Set<string>();
	const visit = (id: string): void => {
		if (seen.has(id)) return;
		seen.add(id);
		for (const dep of byId.get(id)?.surfaceDependencies ?? []) {
			if (byId.has(dep)) visit(dep);
		}
		order.push(id);
	};
	for (const d of descriptors) visit(d.id);
	return order;
}

export function resolveSurfaceAssembly(
	catalog: readonly IDshSurfaceDescriptor[],
	overrides: Readonly<Record<string, IDshSurfaceOverride>>,
	defaults: Readonly<Record<string, { readonly installed: boolean; readonly enabled: boolean }>>,
	manifestFile: string,
): IDshSurfaceAssemblyResult {
	const errors: IDshSurfaceError[] = [];
	const push = (entry: string, reason: string) => errors.push({ file: manifestFile, entry, reason });
	const byId = new Map(catalog.map(d => [d.id, d]));

	if (!isRecord(overrides)) {
		push('surfaces', 'surfaces must be an object');
		return { ok: false, errors, effective: [], active: [] };
	}

	for (const id of Object.keys(overrides)) {
		if (!byId.has(id)) {
			push(`surfaces.${id}`, `unknown surface id "${id}"`);
		}
	}

	const effective: IDshSurfaceResolution[] = [];
	for (const descriptor of catalog) {
		const override = overrides[descriptor.id] ?? {};
		const fallback = defaults[descriptor.id] ?? { installed: true, enabled: false };
		const installed = typeof override.installed === 'boolean' ? override.installed : fallback.installed;
		const enabled = typeof override.enabled === 'boolean' ? override.enabled : fallback.enabled;
		const slot = (typeof override.slot === 'string' ? override.slot : descriptor.defaultSlot) as DshSurfaceSlot;
		if (override.slot !== undefined && !descriptor.allowedSlots.includes(override.slot)) {
			push(`surfaces.${descriptor.id}.slot`, `slot "${override.slot}" is not allowed for surface "${descriptor.id}"`);
		}
		if (enabled && !installed) {
			push(`surfaces.${descriptor.id}`, `surface "${descriptor.id}" cannot be enabled while installed is false`);
		}
		effective.push({ id: descriptor.id, installed, enabled, slot });
	}

	const stateById = new Map(effective.map(s => [s.id, s]));
	for (const descriptor of catalog) {
		for (const dep of descriptor.surfaceDependencies) {
			const depState = stateById.get(dep);
			if (!depState) {
				push(`surfaces.${descriptor.id}.surfaceDependencies`, `surface "${descriptor.id}" depends on unknown surface "${dep}"`);
			} else if (!depState.installed) {
				push(`surfaces.${descriptor.id}.surfaceDependencies`, `surface "${descriptor.id}" depends on surface "${dep}" which is not installed`);
			} else if (!depState.enabled) {
				push(`surfaces.${descriptor.id}.surfaceDependencies`, `surface "${descriptor.id}" depends on surface "${dep}" which is disabled`);
			}
		}
	}

	for (const cycle of findCycles(catalog)) {
		push('catalog.surfaceDependencies', `surface dependency cycle among ids: ${cycle.join(', ')}`);
	}

	const auxConflicts = effective.filter(s => s.enabled && s.slot === 'auxiliaryBar').map(s => s.id);
	if (auxConflicts.length > 1) {
		push('surfaces', `auxiliaryBar can have at most one enabled surface; conflicts: ${auxConflicts.join(', ')}`);
	}

	const ok = errors.length === 0;
	const active = ok
		? orderByDependencies(catalog).filter(id => {
			const s = stateById.get(id);
			return !!s && s.installed && s.enabled;
		})
		: [];

	return { ok, errors, effective: ok ? effective : [], active };
}

/** Message helper shared by the dialog and probes. */
export function formatSurfaceErrors(errors: readonly IDshSurfaceError[]): string {
	return errors.map(e => `${e.file}\n  ${e.entry}: ${e.reason}`).join('\n');
}
