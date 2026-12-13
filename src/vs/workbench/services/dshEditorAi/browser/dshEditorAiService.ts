/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { CancellationToken } from '../../../../base/common/cancellation.js';
import { getDshClientBridge } from '../../dshSurface/common/dshClientBridge.js';
import { IDshEditorAiCompleteOptions, IDshEditorAiCompleteResult, IDshEditorAiService } from '../common/dshEditorAi.js';

export class DshEditorAiService implements IDshEditorAiService {
	declare readonly _serviceBrand: undefined;

	isAvailable(): boolean {
		const bridge = getDshClientBridge();
		return bridge !== undefined && typeof bridge.complete === 'function';
	}

	async complete(options: IDshEditorAiCompleteOptions): Promise<IDshEditorAiCompleteResult> {
		const bridge = getDshClientBridge();
		if (bridge === undefined || typeof bridge.complete !== 'function') {
			throw new Error('DSH 编辑器 AI 桥未就绪：请确认 Host 插件已激活且模型目录可用。');
		}

		const token = options.token ?? CancellationToken.None;
		if (token.isCancellationRequested) {
			throw new Error('已取消');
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
