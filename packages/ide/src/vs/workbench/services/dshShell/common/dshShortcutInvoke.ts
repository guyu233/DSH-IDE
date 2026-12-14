/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { Emitter, Event } from '../../../../base/common/event.js';
import { timeout } from '../../../../base/common/async.js';

/**
 * Host shortcuts bridge (inject + invoke only).
 *
 * - Core `@deepseek-ai/dsh-client-shortcuts` loads for Cordis inject / command catalog.
 * - `registry.dispatch` is fenced to `{ status: 'pass' }` — VS Code owns keys.
 * - Product code waits for {@link onDidChangeDshShortcutBridgeReady} then `invoke`.
 */

export const DSH_SHORTCUTS_CORE_MODULE_ID = '@deepseek-ai/dsh-client-shortcuts';
export const DSH_SETTINGS_OPEN_COMMAND_ID = 'settings.open';

export interface IDshShortcutInvokeContext {
	readonly region: 'page' | 'editable' | 'terminal';
	readonly modal: string | null;
	readonly target: Element | null;
	readonly source?: 'keyboard' | 'menu' | 'iframe' | 'webview';
}

export interface IDshShortcutsRegistryHandle {
	dispatch?: (gesture: unknown, context: unknown, consume: () => void) => unknown;
	invoke?: (id: string, context: IDshShortcutInvokeContext) => void;
}

let capturedShortcutsRegistry: IDshShortcutsRegistryHandle | undefined;

const _onDidChangeReady = new Emitter<boolean>();
export const onDidChangeDshShortcutBridgeReady: Event<boolean> = _onDidChangeReady.event;

export function isDshShortcutBridgeReady(): boolean {
	return !!capturedShortcutsRegistry && typeof capturedShortcutsRegistry.invoke === 'function';
}

/** Called when Host ShortcutsService constructs (from the module-load fence). */
export function captureDshShortcutsRegistry(registry: IDshShortcutsRegistryHandle | undefined): void {
	const wasReady = isDshShortcutBridgeReady();
	capturedShortcutsRegistry = registry;
	const ready = isDshShortcutBridgeReady();
	if (wasReady !== ready) {
		_onDidChangeReady.fire(ready);
	} else if (ready) {
		_onDidChangeReady.fire(true);
	}
}

export function getCapturedDshShortcutsRegistry(): IDshShortcutsRegistryHandle | undefined {
	return capturedShortcutsRegistry;
}

/** Clear on surface dispose / reboot so Settings does not call a dead registry. */
export function clearDshShortcutsRegistry(): void {
	if (!capturedShortcutsRegistry) {
		return;
	}
	capturedShortcutsRegistry = undefined;
	_onDidChangeReady.fire(false);
}

/**
 * Neuter Host keyboard dispatch so VS Code owns keys. `invoke` stays intact.
 */
export function fenceDshShortcutDispatch(registry: IDshShortcutsRegistryHandle | undefined): void {
	if (!registry) {
		return;
	}
	registry.dispatch = () => ({ status: 'pass' });
}

/**
 * Invoke a Host shortcut command by id (e.g. `settings.open`).
 * Unaffected by the keyboard dispatch fence.
 */
export function invokeDshShortcutCommand(id: string, context?: Partial<IDshShortcutInvokeContext>): boolean {
	const registry = capturedShortcutsRegistry;
	if (registry === undefined || typeof registry.invoke !== 'function') {
		return false;
	}
	registry.invoke(id, {
		region: context?.region ?? 'page',
		modal: context?.modal ?? null,
		target: context?.target ?? null,
		source: context?.source ?? 'menu',
	});
	return true;
}

/** Wait until the Host shortcuts registry is captured (or timeout). */
export async function waitForDshShortcutBridge(maxWaitMs = 15000): Promise<boolean> {
	if (isDshShortcutBridgeReady()) {
		return true;
	}
	return new Promise<boolean>(resolve => {
		const listener = onDidChangeDshShortcutBridgeReady(ready => {
			if (ready) {
				listener.dispose();
				clearTimeout(timer);
				resolve(true);
			}
		});
		const timer = setTimeout(() => {
			listener.dispose();
			resolve(isDshShortcutBridgeReady());
		}, maxWaitMs);
	});
}

/** Convenience: wait then invoke. */
export async function invokeDshShortcutCommandWhenReady(
	id: string,
	context?: Partial<IDshShortcutInvokeContext>,
	maxWaitMs = 15000,
): Promise<boolean> {
	if (!await waitForDshShortcutBridge(maxWaitMs)) {
		return false;
	}
	// settings.open may register slightly after ShortcutsService constructs
	for (let attempt = 0; attempt < 10; attempt++) {
		if (invokeDshShortcutCommand(id, context)) {
			return true;
		}
		await timeout(100);
	}
	return false;
}
