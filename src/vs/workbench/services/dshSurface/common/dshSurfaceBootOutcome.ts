/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { DshSurfaceStatus, type IDshSurfaceState } from './dshSurface.js';

/** Official compose / conversation slots that prove the shell can paint product UI. */
export const DSH_PRODUCT_CHROME_BLOCKS: readonly string[] = [
	'main',
	'sidebar',
	'main.conversation',
	'conversation.composer',
	'conversation.header',
];

export function hasDshProductChromeBlocks(blocks: readonly string[]): boolean {
	return DSH_PRODUCT_CHROME_BLOCKS.some(name => blocks.includes(name));
}

export type DshSurfaceBootDecision =
	| { readonly kind: 'error'; readonly message: string }
	| { readonly kind: 'ready'; readonly softOffline?: string };

/**
 * Pure boot settle rules:
 * - bootFailed → always Error (no Ready+skeleton papering).
 * - softOffline with a mounted shell → Ready + disconnected chrome (caller notifies).
 * - else → Ready.
 */
export function decideDshSurfaceBootOutcome(
	softOffline: string | undefined,
	bootFailed: boolean,
	fallbackErrorMessage: string,
): DshSurfaceBootDecision {
	if (bootFailed) {
		return {
			kind: 'error',
			message: softOffline ?? fallbackErrorMessage,
		};
	}
	if (softOffline !== undefined) {
		return { kind: 'ready', softOffline };
	}
	return { kind: 'ready' };
}

export function dshSurfaceStateFromBootDecision(decision: DshSurfaceBootDecision): IDshSurfaceState {
	if (decision.kind === 'error') {
		return { status: DshSurfaceStatus.Error, message: decision.message };
	}
	return { status: DshSurfaceStatus.Ready };
}
