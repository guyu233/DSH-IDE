/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { CancellationToken } from '../../../../base/common/cancellation.js';
import { createDecorator } from '../../../../platform/instantiation/common/instantiation.js';
import { DshEditorAiKind, IDshEditorModelRef } from '../../dshSurface/common/dshClientBridge.js';

export const IDshEditorAiService = createDecorator<IDshEditorAiService>('dshEditorAiService');

/**
 * Stable error codes for single-shot editor AI (wave 4 / IDE-DEF-27/30).
 * The Host catalog attaches the same `code` property to thrown Errors; the
 * Workbench service re-wraps them in {@link DshEditorAiError} so UI code can
 * branch on `code` instead of message text.
 */
export type DshEditorAiErrorCode =
	| 'llm-unavailable'
	| 'no-model'
	| 'empty-prompt'
	| 'stream-error'
	| 'aborted'
	| 'slots-unavailable'
	| 'bridge-unavailable'
	| 'cancelled'
	| 'complete-failed';

export class DshEditorAiError extends Error {
	constructor(readonly code: DshEditorAiErrorCode, message: string) {
		super(message);
		this.name = 'DshEditorAiError';
	}
}

export function editorAiErrorCode(error: unknown): DshEditorAiErrorCode | undefined {
	if (error instanceof DshEditorAiError) {
		return error.code;
	}
	if (error && typeof error === 'object' && typeof (error as { code?: unknown }).code === 'string') {
		return (error as { code: DshEditorAiErrorCode }).code;
	}
	return undefined;
}

export interface IDshEditorAiCompleteOptions {
	readonly system?: string;
	readonly user: string;
	readonly maxTokens?: number;
	readonly stop?: readonly string[];
	readonly temperature?: number;
	readonly token?: CancellationToken;
	/** Accumulated completion text so far. */
	readonly onDelta?: (text: string) => void;
	/** Return partial text when the request is aborted mid-stream (Tab early settle). */
	readonly acceptPartialOnAbort?: boolean;
	/**
	 * Editor-AI model slot: `tab` or `inlineEdit` (the general single-shot slot;
	 * the wire/storage key keeps its historical name for compatibility).
	 */
	readonly kind?: DshEditorAiKind;
}

export interface IDshEditorAiCompleteResult {
	readonly text: string;
	readonly model: IDshEditorModelRef;
}

/**
 * IDE-side editor AI: thin complete() over DSH `ctx.llm` (DSH-IDE settings slots).
 * Used by Tab completions, single-shot Fix, and other one-shot generations.
 *
 * There is deliberately NO synchronous `isAvailable()`: the C4 bridge always
 * exposes `complete`, while `ctx.llm` arrives through a nested lazy inject
 * (IDE-DEF-30). Availability is reported by `complete()` itself via
 * {@link DshEditorAiError} (`llm-unavailable` / `slots-unavailable` / ...).
 */
export interface IDshEditorAiService {
	readonly _serviceBrand: undefined;

	/** True when the `__DSH_IDE__` bridge object exposes `complete` (shape only, not llm readiness). */
	hasBridge(): boolean;

	complete(options: IDshEditorAiCompleteOptions): Promise<IDshEditorAiCompleteResult>;

	/** Extract first fenced code block body, or trim whole text. */
	extractCodeFence(text: string, preferredLang?: string): string;
}
