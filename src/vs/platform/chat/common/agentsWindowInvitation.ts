/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { isEqual } from '../../../base/common/resources.js';
import { URI, UriComponents } from '../../../base/common/uri.js';

/**
 * DSH-IDE: Agents Window invitation *state machine* removed (no product UI).
 * Types remain for INativeHostService IPC surface / stubs.
 */

export const EDITOR_AGENT_HOST_SESSIONS_STORAGE_KEY = 'chat.editorUsage.agentHostSessions';
export const AGENTS_WINDOW_TOTAL_SESSIONS_STORAGE_KEY = 'agentSessions.telemetry.totalSessions';
export const AGENTS_WINDOW_LAST_SESSION_CREATED_STORAGE_KEY = 'agentSessions.telemetry.lastSessionCreated';
export const AGENTS_WINDOW_INVITATION_IMPRESSION_STORAGE_KEY = 'chat.agentsWindowBanner.lastShown';

export interface IAgentHostEditorSession {
	readonly resource: UriComponents;
	readonly windowId: number;
	readonly inProgress: boolean;
	readonly needsInput: boolean;
}

export interface IAgentsWindowInvitationImpression {
	readonly timestamp: number;
	readonly editorSessionCount: number;
}

export interface IAgentsWindowInvitation {
	readonly id: string;
	readonly revision: number;
	readonly windowId: number;
	readonly resource: UriComponents;
	readonly developerMode: boolean;
	readonly shown: boolean;
}

export interface IAgentHostEditorState {
	readonly revision: number;
	readonly sessions: readonly IAgentHostEditorSession[];
	readonly editorSessionCount: number;
	readonly lastShown: IAgentsWindowInvitationImpression | undefined;
	readonly lastCopilotHarnessIntroductionSessionCount: number | undefined;
	readonly invitation: IAgentsWindowInvitation | undefined;
}

export type AgentHostEditorUpdate =
	| { readonly kind: 'request'; readonly resource: UriComponents; readonly isNewSession: boolean }
	| { readonly kind: 'sessions'; readonly sessions: readonly Omit<IAgentHostEditorSession, 'windowId'>[] }
	| { readonly kind: 'commit'; readonly original: UriComponents; readonly committed: UriComponents }
	| { readonly kind: 'delete'; readonly resources: readonly UriComponents[] }
	| { readonly kind: 'copilotHarnessIntroductionShown' };

export function getAgentHostEditorActivity(state: IAgentHostEditorState, windowId: number, resource: URI): { readonly sameWindow: number; readonly acrossWindows: boolean } | undefined {
	const running = state.sessions.filter(session => session.inProgress && !session.needsInput);
	if (!running.some(session => session.windowId === windowId && isEqual(URI.revive(session.resource), resource))) {
		return undefined;
	}
	return {
		sameWindow: running.filter(session => session.windowId === windowId).length,
		acrossWindows: running.some(session => session.windowId !== windowId),
	};
}
