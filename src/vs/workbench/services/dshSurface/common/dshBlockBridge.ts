/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

/**
 * ComposeShell publishes official `[data-slot]` names here after portal layout.
 * Shell chrome / Surface subscribe — no MutationObserver discovery.
 */

export const DSH_BLOCKS_GLOBAL = '__DSH_IDE_BLOCKS__';

export interface IDshBlockBridge {
	readonly names: readonly string[];
	subscribe(listener: () => void): () => void;
	setNames(names: readonly string[]): void;
}

export function createDshBlockBridge(): IDshBlockBridge {
	let names: readonly string[] = [];
	const listeners = new Set<() => void>();

	const notify = (): void => {
		for (const listener of [...listeners]) {
			listener();
		}
	};

	return {
		get names() {
			return names;
		},
		subscribe(listener) {
			listeners.add(listener);
			return () => { listeners.delete(listener); };
		},
		setNames(next) {
			const sorted = [...next].sort();
			if (sorted.length === names.length && sorted.every((name, i) => name === names[i])) {
				return;
			}
			names = sorted;
			notify();
		},
	};
}

export function installDshBlockBridge(bridge: IDshBlockBridge): void {
	(globalThis as Record<string, unknown>)[DSH_BLOCKS_GLOBAL] = bridge;
}

export function getDshBlockBridge(): IDshBlockBridge | undefined {
	const value = (globalThis as Record<string, unknown>)[DSH_BLOCKS_GLOBAL];
	if (value && typeof value === 'object' && Object.hasOwn(value, 'subscribe') && Object.hasOwn(value, 'setNames')) {
		return value as IDshBlockBridge;
	}
	return undefined;
}

/** Publish from ComposeShell (or any Host portal owner). */
export function publishDshBlocks(names: readonly string[]): void {
	getDshBlockBridge()?.setNames(names);
}
