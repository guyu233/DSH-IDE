/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { CancellationToken } from '../../../../base/common/cancellation.js';
import { Event } from '../../../../base/common/event.js';
import { URI } from '../../../../base/common/uri.js';
import { IActiveCodeEditor, ICodeEditor } from '../../../../editor/browser/editorBrowser.js';
import { InstantiationType, registerSingleton } from '../../../../platform/instantiation/common/extensions.js';
import { IInlineChatSession, IInlineChatSessionService } from './inlineChatSessionService.js';

/**
 * DSH product chat is hosted by the official DSH client, not VS Code inline chat.
 * Consumers (editor context keys, empty-editor hint, notebooks) still inject this
 * service, so register a no-op implementation instead of leaving DI broken.
 */
class InlineChatSessionServiceStub implements IInlineChatSessionService {
	declare readonly _serviceBrand: undefined;

	readonly onWillStartSession: Event<IActiveCodeEditor> = Event.None;
	readonly onDidChangeSessions: Event<this> = Event.None;

	async createSession(_editor: ICodeEditor, _isNotebook: boolean, _token: CancellationToken): Promise<IInlineChatSession> {
		throw new Error('Inline chat is disabled in DSH-IDE');
	}

	getSessionByTextModel(_uri: URI): IInlineChatSession | undefined {
		return undefined;
	}

	getSessionBySessionUri(_uri: URI): IInlineChatSession | undefined {
		return undefined;
	}
}

registerSingleton(IInlineChatSessionService, InlineChatSessionServiceStub, InstantiationType.Delayed);
