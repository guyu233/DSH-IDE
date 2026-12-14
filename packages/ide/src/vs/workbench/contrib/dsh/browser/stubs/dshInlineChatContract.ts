/*---------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------*/

/**
 * DSH-owned replacement for `contrib/inlineChat`'s service contract.
 *
 * `contrib/inlineChat` was deleted in R-22 (BLOCK-08R ruling: it is the
 * "editor-inside chat" AI surface, while `inlineCompletions` is IntelliSense
 * infrastructure and stays). Twenty-one upstream consumers still inject
 * `IInlineChatSessionService` or reference a few inline-chat constants; rather
 * than leave them dangling, the contract lives here and is registered as a
 * no-op service.
 *
 * The interface intentionally mirrors the deleted one field-for-field where
 * consumers use it, and drops the parts that only the deleted implementation
 * needed (`chatModel` / `editingSession` are typed `unknown` so no chat
 * implementation types are pulled in).
 */
import { CancellationToken } from '../../../../../base/common/cancellation.js';
import { Event } from '../../../../../base/common/event.js';
import { IMarkdownString } from '../../../../../base/common/htmlContent.js';
import { IObservable } from '../../../../../base/common/observable.js';
import { URI } from '../../../../../base/common/uri.js';
import { IActiveCodeEditor, ICodeEditor } from '../../../../../editor/browser/editorBrowser.js';
import { InstantiationType, registerSingleton } from '../../../../../platform/instantiation/common/extensions.js';
import { ContextKeyExpr } from '../../../../../platform/contextkey/common/contextkey.js';
import { MenuId } from '../../../../../platform/actions/common/actions.js';
import { createDecorator } from '../../../../../platform/instantiation/common/instantiation.js';
import { Position } from '../../../../../editor/common/core/position.js';
import { Selection } from '../../../../../editor/common/core/selection.js';

export const IInlineChatSessionService = createDecorator<IInlineChatSessionService>('IInlineChatSessionService');

export type InlineChatSessionTerminationState = string | IMarkdownString;

export interface IInlineChatSession {
	readonly initialPosition: Position;
	readonly initialSelection: Selection;
	readonly uri: URI;
	readonly editingSession: any;
	readonly terminationState: IObservable<InlineChatSessionTerminationState | undefined>;
	setTerminationState(state: InlineChatSessionTerminationState | undefined): void;
	dispose(): void;
}

export interface IInlineChatSessionService {
	_serviceBrand: undefined;

	readonly onWillStartSession: Event<IActiveCodeEditor>;
	readonly onDidChangeSessions: Event<this>;

	createSession(editor: ICodeEditor, isNotebook: boolean, token: CancellationToken): Promise<IInlineChatSession>;
	getSessionByTextModel(uri: URI): IInlineChatSession | undefined;
	getSessionBySessionUri(uri: URI): IInlineChatSession | undefined;
}

/**
 * No-op implementation. DSH product chat is hosted by the official DSH client;
 * VS Code inline chat does not exist in this build, so every entry point either
 * returns "no session" or throws a clear error.
 */
class InlineChatSessionServiceStub implements IInlineChatSessionService {
	declare readonly _serviceBrand: undefined;

	readonly onWillStartSession: Event<IActiveCodeEditor> = Event.None;
	readonly onDidChangeSessions: Event<this> = Event.None;

	async createSession(_editor: ICodeEditor, _isNotebook: boolean, _token: CancellationToken): Promise<IInlineChatSession> {
		throw new Error('Inline chat is not available in DSH-IDE');
	}

	getSessionByTextModel(_uri: URI): IInlineChatSession | undefined {
		return undefined;
	}

	getSessionBySessionUri(_uri: URI): IInlineChatSession | undefined {
		return undefined;
	}
}

registerSingleton(IInlineChatSessionService, InlineChatSessionServiceStub, InstantiationType.Delayed);

// ── constants the upstream consumers still reference ────────────────────

/**
 * Formerly `INLINE_CHAT_ID` from `inlineChat/common/inlineChat.ts`. Kept so
 * `interactive/browser/interactiveEditor.ts` can compare against it; nothing
 * registers an editor with this id any more, so the comparison is always false.
 */
export const INLINE_CHAT_ID = 'workbench.editor.interactiveChat';

/** Formerly `MenuId.for('inlineChatWidget.secondary')` from the deleted inline-chat module. */
export const MENU_INLINE_CHAT_WIDGET_SECONDARY = MenuId.for('inlineChatWidget.secondary');

/** Context keys formerly declared by inline chat. Inert — nothing ever sets them. */
export const CTX_INLINE_CHAT_FOCUSED = ContextKeyExpr.has('inlineChatFocused');
export const CTX_INLINE_CHAT_VISIBLE = ContextKeyExpr.has('inlineChatVisible');
export const CTX_INLINE_CHAT_REQUEST_IN_PROGRESS = ContextKeyExpr.has('inlineChatRequestInProgress');

/**
 * Formerly `InlineChatController` from `inlineChat/browser/inlineChatController.ts`.
 *
 * Four notebook / interactive / REPL call sites use only `InlineChatController.get(editor)`
 * followed by optional `.focus()` / `.getWidgetPosition()` calls. Since no inline-chat
 * controller is ever constructed in this build, `get` always returns `undefined` and those
 * optional chains are inert — which is exactly the upstream behaviour when inline chat
 * is disabled.
 */
export class InlineChatController {
	static get(_editor: ICodeEditor): InlineChatController | undefined {
		return undefined;
	}

	getWidgetPosition(): Position | undefined {
		return undefined;
	}

	focus(): void { }

	/** Formerly ran the default inline-chat action; unreachable in this build. */
	async run(_options?: unknown): Promise<void> { }

	/** Formerly accepted the pending session; unreachable in this build. */
	async acceptSession(_session?: unknown): Promise<void> { }
}
