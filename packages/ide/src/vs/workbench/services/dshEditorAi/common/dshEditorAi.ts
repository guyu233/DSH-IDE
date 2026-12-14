/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { CancellationToken } from '../../../../base/common/cancellation.js';
import { createDecorator } from '../../../../platform/instantiation/common/instantiation.js';
import { DshEditorAiKind, IDshEditorModelRef } from '../../dshSurface/common/dshClientBridge.js';

export const IDshEditorAiService = createDecorator<IDshEditorAiService>('dshEditorAiService');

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
	 * Editor-AI model slot: `tab` or `inlineEdit` (default).
	 * Fix / terminal NL reuse `inlineEdit`.
	 */
	readonly kind?: DshEditorAiKind;
}

export interface IDshEditorAiCompleteResult {
	readonly text: string;
	readonly model: IDshEditorModelRef;
}

/**
 * IDE-side editor AI: thin complete() over DSH `ctx.llm` (DSH-IDE settings slots).
 * Used by Tab completions, inline edit, terminal generate, and AI quick fix.
 */
export interface IDshEditorAiService {
	readonly _serviceBrand: undefined;

	/** True when `__DSH_IDE__.complete` is live. */
	isAvailable(): boolean;

	complete(options: IDshEditorAiCompleteOptions): Promise<IDshEditorAiCompleteResult>;

	/** Extract first fenced code block body, or trim whole text. */
	extractCodeFence(text: string, preferredLang?: string): string;
}
