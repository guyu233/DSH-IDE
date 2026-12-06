/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

/**
 * Drop modules listed in {@link DSH_BOOT_MODULES_TO_REMOVE} if another DSH graph
 * tries to register them after the boot HTML filter.
 *
 * Also wraps `@deepseek-ai/dsh-client-shortcuts` so construction captures the
 * registry and neuters keyboard `dispatch` (Cursor-style: VS Code owns keys).
 */

import { DSH_BOOT_MODULES_TO_REMOVE } from '../../../../platform/dsh/common/dshBootManifest.js';
import { wrapDshShortcutsCoreRegistration } from '../common/dshShortcutServiceFence.js';
import { wrapDshGeneralSettingsRegistration } from './dshGeneralSettingsStyles.js';
import { wrapDshShellStylesheetRegistration } from './dshShellStylesheetWrap.js';

const DSH_REMOVED_MODULE_IDS = new Set<string>(DSH_BOOT_MODULES_TO_REMOVE);

interface IDshModuleRegistration {
	readonly id?: unknown;
	readonly [key: string]: unknown;
}

interface IDshModuleCreateOptions {
	readonly staticModules?: readonly unknown[];
	readonly [key: string]: unknown;
}

interface IDshModuleLoaderFacade {
	mode?: string;
	pendingQueue?: unknown[];
	create?: (options: IDshModuleCreateOptions) => unknown;
	load?: (registration: unknown) => unknown;
	[key: string]: unknown;
}

/**
 * Patch the bootstrap facade before or after DSH creates its module system.
 */
export function patchDshBootModuleDrop(facade: unknown): void {
	if (facade === null || typeof facade !== 'object') {
		return;
	}

	const loader = facade as IDshModuleLoaderFacade;

	if (Array.isArray(loader.pendingQueue)) {
		for (let index = loader.pendingQueue.length - 1; index >= 0; index--) {
			const registration = loader.pendingQueue[index];
			if (isRemovedRegistration(registration)) {
				loader.pendingQueue.splice(index, 1);
				continue;
			}
			loader.pendingQueue[index] = wrapRegistration(registration);
		}
	}

	if (typeof loader.create === 'function' && !hasFlag(loader.create, '__dshIdeBootModuleDropCreateWrapped')) {
		const originalCreate = loader.create;
		const wrappedCreate = function (this: IDshModuleLoaderFacade, options: IDshModuleCreateOptions): unknown {
			const createOptions = options ?? {};
			const staticModules = Array.isArray(createOptions.staticModules)
				? createOptions.staticModules
					.filter(module => !isRemovedRegistration(module))
					.map(wrapRegistration)
				: createOptions.staticModules;
			const result = originalCreate.call(loader, { ...createOptions, staticModules });
			wrapLoad(loader);
			return result;
		};
		setFlag(wrappedCreate, '__dshIdeBootModuleDropCreateWrapped');
		loader.create = wrappedCreate;
	}

	if (typeof loader.load === 'function' && !hasFlag(loader.load, '__dshIdeBootModuleDropLoadWrapped')) {
		wrapLoad(loader);
	}
}

function wrapLoad(loader: IDshModuleLoaderFacade): void {
	if (typeof loader.load !== 'function' || hasFlag(loader.load, '__dshIdeBootModuleDropLoadWrapped')) {
		return;
	}
	const originalLoad = loader.load;
	const wrappedLoad = function (this: IDshModuleLoaderFacade, registration: unknown): unknown {
		if (isRemovedRegistration(registration)) {
			return undefined;
		}
		return originalLoad.call(loader, wrapRegistration(registration));
	};
	setFlag(wrappedLoad, '__dshIdeBootModuleDropLoadWrapped');
	loader.load = wrappedLoad;
}

function wrapRegistration(registration: unknown): unknown {
	return wrapDshGeneralSettingsRegistration(
		wrapDshShellStylesheetRegistration(
			wrapDshShortcutsCoreRegistration(registration),
		),
	);
}

function isRemovedRegistration(registration: unknown): boolean {
	if (registration === null || typeof registration !== 'object') {
		return false;
	}
	const id = (registration as IDshModuleRegistration).id;
	return typeof id === 'string' && DSH_REMOVED_MODULE_IDS.has(id);
}

function hasFlag(value: unknown, flag: string): boolean {
	return ((typeof value === 'object' && value !== null) || typeof value === 'function')
		&& (value as Record<string, unknown>)[flag] === true;
}

function setFlag(value: unknown, flag: string): void {
	if ((typeof value === 'object' && value !== null) || typeof value === 'function') {
		(value as Record<string, unknown>)[flag] = true;
	}
}
