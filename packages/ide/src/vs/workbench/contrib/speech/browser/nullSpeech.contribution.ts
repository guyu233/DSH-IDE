/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

/**
 * DSH-IDE peel: full speech UI unused, but MainThreadSpeech / accessibility
 * contributions still resolve ISpeechService at boot. Keep a Null singleton.
 */

import { CancellationToken } from '../../../../base/common/cancellation.js';
import { Event } from '../../../../base/common/event.js';
import { Disposable, IDisposable, toDisposable } from '../../../../base/common/lifecycle.js';
import { ExtensionIdentifier } from '../../../../platform/extensions/common/extensions.js';
import { InstantiationType, registerSingleton } from '../../../../platform/instantiation/common/extensions.js';
import { ISpeechProvider, ISpeechService, ISpeechToTextSession, ITextToSpeechSession, IVoiceLiveSessionProvider, IVoiceLiveSessionResult, KeywordRecognitionStatus } from '../common/speechService.js';

class NullSpeechService extends Disposable implements ISpeechService {
	declare readonly _serviceBrand: undefined;

	readonly onDidChangeHasSpeechProvider = Event.None;
	readonly hasSpeechProvider = false;
	readonly onDidStartSpeechToTextSession = Event.None;
	readonly onDidEndSpeechToTextSession = Event.None;
	readonly hasActiveSpeechToTextSession = false;
	readonly onDidStartTextToSpeechSession = Event.None;
	readonly onDidEndTextToSpeechSession = Event.None;
	readonly hasActiveTextToSpeechSession = false;
	readonly onDidStartKeywordRecognition = Event.None;
	readonly onDidEndKeywordRecognition = Event.None;
	readonly hasActiveKeywordRecognition = false;

	registerSpeechProvider(_identifier: string, _provider: ISpeechProvider): IDisposable {
		return toDisposable(() => { /* no-op */ });
	}

	registerVoiceLiveSessionProvider(_identifier: string, _provider: IVoiceLiveSessionProvider): IDisposable {
		return toDisposable(() => { /* no-op */ });
	}

	async createVoiceLiveSession(_identifier: string, _extension: ExtensionIdentifier, _sdp: string | undefined, _token: CancellationToken): Promise<IVoiceLiveSessionResult | undefined> {
		return { available: false };
	}

	async createSpeechToTextSession(_token: CancellationToken, _context?: string): Promise<ISpeechToTextSession> {
		return { onDidChange: Event.None };
	}

	async createTextToSpeechSession(_token: CancellationToken, _context?: string): Promise<ITextToSpeechSession> {
		return { onDidChange: Event.None, synthesize: async () => { /* no-op */ } };
	}

	async recognizeKeyword(_token: CancellationToken): Promise<KeywordRecognitionStatus> {
		return KeywordRecognitionStatus.Canceled;
	}
}

registerSingleton(ISpeechService, NullSpeechService, InstantiationType.Delayed);
