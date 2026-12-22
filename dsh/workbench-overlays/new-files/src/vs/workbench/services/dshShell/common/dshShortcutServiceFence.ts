/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import {
	captureDshShortcutsRegistry,
	DSH_SHORTCUTS_CORE_MODULE_ID,
	fenceDshShortcutDispatch,
	type IDshShortcutsRegistryHandle,
} from './dshShortcutInvoke.js';

interface IDshModuleRegistration {
	readonly id?: unknown;
	readonly factory?: unknown;
	readonly [key: string]: unknown;
}

/**
 * Wrap the Host ShortcutsService module factory so that after construction we:
 * 1) capture `registry` for `invoke('settings.open')`
 * 2) force `dispatch` → `{ status: 'pass' }` (no dual keyboard ownership)
 */
export function wrapDshShortcutsCoreRegistration(registration: unknown): unknown {
	if (registration === null || typeof registration !== 'object') {
		return registration;
	}
	const record = registration as IDshModuleRegistration;
	if (record.id !== DSH_SHORTCUTS_CORE_MODULE_ID || typeof record.factory !== 'function') {
		return registration;
	}
	if ((record.factory as { __dshIdeShortcutsFenceWrapped?: boolean }).__dshIdeShortcutsFenceWrapped) {
		return registration;
	}

	const originalFactory = record.factory as (require: (id: string) => unknown) => unknown;
	const wrappedFactory = function (this: unknown, require: (id: string) => unknown): unknown {
		const exportsValue = originalFactory.call(this, require);
		return wrapShortcutsExports(exportsValue);
	};
	(wrappedFactory as { __dshIdeShortcutsFenceWrapped?: boolean }).__dshIdeShortcutsFenceWrapped = true;

	return { ...record, factory: wrappedFactory };
}

function wrapShortcutsExports(exportsValue: unknown): unknown {
	if (exportsValue === null) {
		return exportsValue;
	}

	const bag = typeof exportsValue === 'object' ? exportsValue as { default?: unknown;[key: string]: unknown } : undefined;
	const ServiceCtor = typeof bag?.default === 'function' ? bag.default : (typeof exportsValue === 'function' ? exportsValue : undefined);
	if (typeof ServiceCtor !== 'function') {
		return exportsValue;
	}

	class FencedShortcutsService extends (ServiceCtor as new (...args: unknown[]) => object) {
		constructor(...args: unknown[]) {
			super(...args);
			const registry = (this as { registry?: IDshShortcutsRegistryHandle }).registry;
			captureDshShortcutsRegistry(registry);
			fenceDshShortcutDispatch(registry);
		}
	}

	copyStaticProperties(ServiceCtor, FencedShortcutsService);

	if (bag !== undefined && typeof bag.default === 'function') {
		return { ...bag, default: FencedShortcutsService };
	}
	return FencedShortcutsService;
}

function copyStaticProperties(source: Function, target: Function): void {
	for (const key of Reflect.ownKeys(source)) {
		if (key === 'prototype' || key === 'name' || key === 'length') {
			continue;
		}
		const descriptor = Object.getOwnPropertyDescriptor(source, key);
		if (descriptor) {
			Object.defineProperty(target, key, descriptor);
		}
	}
}
