/*---------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------*/

/**
 * Built-in DSH surface catalog (WB-Q22 / 21 §3.1).
 *
 * The machine contract validator lives in `scripts/workbench-surfaces/validate.mjs`;
 * this TypeScript copy is what the runtime assembly root consumes. The two are
 * compared by `scripts/probe-workbench-surface-assembly.test.mjs` so they cannot
 * drift silently.
 */

import type { IDshSurfaceDescriptor } from './surfaceManifest.js';

export const BUILTIN_CATALOG: readonly IDshSurfaceDescriptor[] = Object.freeze([
	Object.freeze({
		schema: 1,
		id: 'conversation',
		displayName: '\u4f1a\u8bdd',
		entry: './index',
		allowedSlots: Object.freeze(['auxiliaryBar', 'editorTab']) as readonly ('auxiliaryBar' | 'editorTab')[],
		defaultSlot: 'auxiliaryBar',
		requires: Object.freeze(['dshSurface', 'dshConnection']),
		surfaceDependencies: Object.freeze([]),
	}),
	Object.freeze({
		schema: 1,
		id: 'settings',
		displayName: 'DSH \u8bbe\u7f6e',
		entry: './index',
		allowedSlots: Object.freeze(['editorTab']) as readonly ('auxiliaryBar' | 'editorTab')[],
		defaultSlot: 'editorTab',
		requires: Object.freeze(['dshSurface']),
		surfaceDependencies: Object.freeze([]),
	}),
	Object.freeze({
		schema: 1,
		id: 'rightbar',
		displayName: '\u53f3\u4fa7\u5de5\u5177\u9762\u677f',
		entry: './index',
		allowedSlots: Object.freeze(['editorTab', 'auxiliaryBar']) as readonly ('auxiliaryBar' | 'editorTab')[],
		defaultSlot: 'editorTab',
		requires: Object.freeze(['dshSurface']),
		surfaceDependencies: Object.freeze([]),
	}),
	Object.freeze({
		schema: 1,
		id: 'plugin-manager',
		displayName: '\u63d2\u4ef6\u7ba1\u7406',
		entry: './index',
		allowedSlots: Object.freeze(['editorTab', 'auxiliaryBar']) as readonly ('auxiliaryBar' | 'editorTab')[],
		defaultSlot: 'editorTab',
		requires: Object.freeze(['dshSurface']),
		surfaceDependencies: Object.freeze([]),
	}),
]);

export const BUILTIN_DEFAULTS: Readonly<Record<string, { readonly installed: boolean; readonly enabled: boolean }>> = Object.freeze({
	conversation: Object.freeze({ installed: true, enabled: true }),
	settings: Object.freeze({ installed: true, enabled: true }),
	rightbar: Object.freeze({ installed: true, enabled: false }),
	'plugin-manager': Object.freeze({ installed: true, enabled: false }),
});
