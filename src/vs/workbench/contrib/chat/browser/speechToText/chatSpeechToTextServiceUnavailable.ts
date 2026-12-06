/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { Event } from '../../../../../base/common/event.js';
import { Disposable } from '../../../../../base/common/lifecycle.js';
import { localize } from '../../../../../nls.js';
import { InstantiationType, registerSingleton } from '../../../../../platform/instantiation/common/extensions.js';
import { ChatDictationSurface, ChatSpeechToTextState, IChatSpeechToTextService, IDictationAccuracyMeasurement } from './chatSpeechToTextService.js';

/**
 * 没有听写后端时的显式实现。
 *
 * 本仓的听写此前完全由 `dshIde` 桥提供；那条桥（以及挂在它上面的
 * `DshChatSpeechToTextService`）已随 DSH 原生聊天线一起删除。编辑器与终端的
 * 语音入口仍会注入 `IChatSpeechToTextService`，所以这里如实声明「不可用」：
 * 所有入口按未配置状态降级，而不是在注入时抛 UNKNOWN service。
 *
 * 这不是开关：没有可切换的后端，也没有隐藏的第二条路径。
 */
export class ChatSpeechToTextServiceUnavailable extends Disposable implements IChatSpeechToTextService {

	readonly _serviceBrand: undefined;

	readonly onDidChangeState = Event.None;
	readonly state = ChatSpeechToTextState.Idle;
	readonly isBusy = false;
	readonly currentSurface: ChatDictationSurface = 'chat';
	readonly onDidUpdateTranscript = Event.None;
	readonly showTranscriptWhileDictating = false;
	readonly analyserNode = undefined;
	readonly isConfigured = false;
	readonly onDidChangePreparingModel = Event.None;
	readonly isPreparingModel = false;
	readonly onDidChangeDownloadingModel = Event.None;
	readonly isDownloadingModel = false;
	readonly onDidChangeModelDownloadProgress = Event.None;
	readonly modelDownloadProgress = undefined;
	readonly currentBackend = '';

	async switchMicrophone(): Promise<AnalyserNode | undefined> {
		return undefined;
	}

	async start(): Promise<void> {
		throw new Error(localize('dictation.unavailable', "Dictation is not available in DSH-IDE."));
	}

	async stopAndTranscribe(): Promise<string | undefined> {
		return undefined;
	}

	async cancel(): Promise<void> {
		// Nothing is recording.
	}

	logDictationAccuracy(_measurement: IDictationAccuracyMeasurement): void {
		// No transcripts are produced, so there is nothing to measure.
	}
}

registerSingleton(IChatSpeechToTextService, ChatSpeechToTextServiceUnavailable, InstantiationType.Delayed);
