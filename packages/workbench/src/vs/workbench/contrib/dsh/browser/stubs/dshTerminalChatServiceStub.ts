/*---------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------*/

/**
 * DSH-owned no-op replacement for the deleted terminal chat service contract.
 *
 * R-22 (BLOCK-08R) deleted `contrib/terminalContrib/chat/` including its
 * `terminalChatService.ts` implementation, but the `ITerminalChatService`
 * interface (terminal.ts:163) and its consumers (terminalTabbedView,
 * terminalTabsChatEntry, agentHostTerminalService, chatQuestionCarouselPart)
 * remain. Without a provider, the terminal view fails to create:
 * "[createInstance] ... depends on UNKNOWN service terminalChatService".
 * This stub restores the terminal surface (W2.5 gate: terminal usable) — the
 * chat-tool features it served are gone with R-22 and all entry points answer
 * empty/undefined.
 */

import { Event } from '../../../../../base/common/event.js';
import { IDisposable, toDisposable } from '../../../../../base/common/lifecycle.js';
import { URI } from '../../../../../base/common/uri.js';
import { InstantiationType, registerSingleton } from '../../../../../platform/instantiation/common/extensions.js';
import { IAhpTerminalCommandSource, IChatTerminalOutputSource, IChatTerminalToolProgressPart, ITerminalChatService, ITerminalInstance } from '../../../terminal/browser/terminal.js';

class TerminalChatServiceStub implements ITerminalChatService {
	declare readonly _serviceBrand: undefined;

	readonly onDidRegisterTerminalInstanceWithToolSession: Event<ITerminalInstance> = Event.None;
	readonly onDidContinueInBackground: Event<string> = Event.None;

	registerTerminalInstanceWithToolSession(_terminalToolSessionId: string | undefined, _instance: ITerminalInstance): void { }
	getTerminalInstanceByToolSessionId(_terminalToolSessionId: string): Promise<ITerminalInstance | undefined> { return Promise.resolve(undefined); }
	registerTerminalInstanceWithExecutionId(_terminalExecutionId: string, _instance: ITerminalInstance): IDisposable { return toDisposable(() => { }); }
	getTerminalInstanceByExecutionId(_terminalExecutionId: string): ITerminalInstance | undefined { return undefined; }
	getToolSessionTerminalInstances(_hiddenOnly?: boolean): readonly ITerminalInstance[] { return []; }
	getToolSessionIdForInstance(_instance: ITerminalInstance): string | undefined { return undefined; }
	registerTerminalInstanceWithChatSession(_chatSessionResource: URI, _instance: ITerminalInstance): void { }
	getChatSessionResourceForInstance(_instance: ITerminalInstance): URI | undefined { return undefined; }
	isBackgroundTerminal(_terminalToolSessionId?: string): boolean { return false; }
	registerOutputSource(_terminalToolSessionId: string, _source: IChatTerminalOutputSource): IDisposable { return toDisposable(() => { }); }
	getOutputSource(_terminalToolSessionId: string | undefined): IChatTerminalOutputSource | undefined { return undefined; }
	registerProgressPart(_part: IChatTerminalToolProgressPart): IDisposable { return toDisposable(() => { }); }
	setFocusedProgressPart(_part: IChatTerminalToolProgressPart): void { }
	clearFocusedProgressPart(_part: IChatTerminalToolProgressPart): void { }
	getFocusedProgressPart(): IChatTerminalToolProgressPart | undefined { return undefined; }
	getMostRecentProgressPart(): IChatTerminalToolProgressPart | undefined { return undefined; }
	setChatSessionAutoApproval(_chatSessionResource: URI, _enabled: boolean): void { }
	hasChatSessionAutoApproval(_chatSessionResource: URI): boolean { return false; }
	addSessionAutoApproveRule(_chatSessionResource: URI, _key: string, _value: boolean | { approve: boolean; matchCommandLine?: boolean }): void { }
	getSessionAutoApproveRules(_chatSessionResource: URI): Readonly<Record<string, boolean | { approve: boolean; matchCommandLine?: boolean }>> { return {}; }
	continueInBackground(_terminalToolSessionId: string): void { }
	registerAhpCommandSource(_terminalToolSessionId: string, _source: IAhpTerminalCommandSource, _promisedTerminal: Promise<ITerminalInstance>): IDisposable { return toDisposable(() => { }); }
	getAhpCommandSource(_terminalToolSessionId: string): IAhpTerminalCommandSource | undefined { return undefined; }
}

registerSingleton(ITerminalChatService, TerminalChatServiceStub, InstantiationType.Lazy); // W2.5 Q2/Q41: r22 left ITerminalChatService without a provider — terminal view fails to create
