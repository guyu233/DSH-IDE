/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { CancellationToken } from '../../../../base/common/cancellation.js';
import { getDshClientBridge } from '../../dshSurface/common/dshClientBridge.js';
import {
	DshEditorAiError,
	DshEditorAiErrorCode,
	IDshEditorAiCompleteOptions,
	IDshEditorAiCompleteResult,
	IDshEditorAiService,
} from '../common/dshEditorAi.js';

const KNOWN_CODES: readonly DshEditorAiErrorCode[] = [
	'llm-unavailable', 'no-model', 'empty-prompt', 'stream-error', 'aborted',
	'slots-unavailable', 'bridge-unavailable', 'cancelled', 'complete-failed',
];

function asCode(value: unknown): DshEditorAiErrorCode | undefined {
	return typeof value === 'string' && (KNOWN_CODES as readonly string[]).includes(value)
		? value as DshEditorAiErrorCode
		: undefined;
}

export class DshEditorAiService implements IDshEditorAiService {
	declare readonly _serviceBrand: undefined;

	/**
	 * Shape probe only: the C4 bridge always exposes `complete`, so this does
	 * NOT mean `ctx.llm` is ready (IDE-DEF-30). Callers that need real
	 * readiness must call {@link complete} and handle `DshEditorAiError.code`.
	 */
	hasBridge(): boolean {
		const bridge = getDshClientBridge();
		return bridge !== undefined && typeof bridge.complete === 'function';
	}

	async complete(options: IDshEditorAiCompleteOptions): Promise<IDshEditorAiCompleteResult> {
		const bridge = getDshClientBridge();
		if (bridge === undefined || typeof bridge.complete !== 'function') {
			throw new DshEditorAiError('bridge-unavailable', 'DSH 编辑器 AI 桥未就绪：请确认 Host 插件已激活且模型目录可用。');
		}

		const token = options.token ?? CancellationToken.None;
		if (token.isCancellationRequested) {
			throw new DshEditorAiError('cancelled', '已取消');
		}

		const controller = new AbortController();
		const subscription = token.onCancellationRequested(() => controller.abort());
		try {
			return await bridge.complete({
				system: options.system,
				user: options.user,
				maxTokens: options.maxTokens,
				stop: options.stop,
				temperature: options.temperature,
				signal: controller.signal,
				onDelta: options.onDelta,
				acceptPartialOnAbort: options.acceptPartialOnAbort,
				kind: options.kind,
			});
		} catch (error) {
			if (error instanceof DshEditorAiError) {
				throw error;
			}
			const code = asCode((error as { code?: unknown } | undefined)?.code) ?? 'complete-failed';
			const message = error instanceof Error ? error.message : String(error);
			throw new DshEditorAiError(code, message);
		} finally {
			subscription.dispose();
		}
	}

	extractCodeFence(text: string, preferredLang?: string): string {
		const trimmed = text.trim();
		if (trimmed.length === 0) {
			return '';
		}
		const fenceRe = /```([^\n`]*)\n([\s\S]*?)```/g;
		let preferred: string | undefined;
		let first: string | undefined;
		for (const match of trimmed.matchAll(fenceRe)) {
			const lang = (match[1] ?? '').trim().toLowerCase();
			const body = (match[2] ?? '').replace(/\n$/, '');
			if (first === undefined) {
				first = body;
			}
			if (preferredLang && (lang === preferredLang.toLowerCase() || lang.includes(preferredLang.toLowerCase()))) {
				preferred = body;
				break;
			}
		}
		if (preferred !== undefined) {
			return preferred;
		}
		if (first !== undefined) {
			return first;
		}
		return trimmed;
	}
}
