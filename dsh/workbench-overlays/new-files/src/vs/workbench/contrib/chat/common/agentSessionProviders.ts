/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { Codicon } from '../../../../base/common/codicons.js';
import { URI } from '../../../../base/common/uri.js';
import { ThemeIcon } from '../../../../base/common/themables.js';
import { localize } from '../../../../nls.js';
import { getChatSessionType } from './model/chatUri.js';
import { isAgentHostTarget, SessionType } from './chatSessionsService.js';

/**
 * Well-known agent session provider ids. Kept as a string enum alias of
 * {@link SessionType} so browser callers can keep using the historical name
 * after `agentSessions/` is removed.
 */
export enum AgentSessionProviders {
	Local = SessionType.Local,
	Background = SessionType.CopilotCLI,
	Cloud = SessionType.CopilotCloud,
	Codex = SessionType.Codex,
	Growth = SessionType.Growth,
	AgentHostCopilot = SessionType.AgentHostCopilot,
	AgentHostClaude = SessionType.AgentHostClaude,
	AgentHostCodex = SessionType.AgentHostCodex,
}

/**
 * A session target is either a well-known {@link AgentSessionProviders} value
 * or a dynamic string for dynamically-registered providers.
 */
export type AgentSessionTarget = AgentSessionProviders | (string & {});

export function isBuiltInAgentSessionProvider(provider: AgentSessionTarget): boolean {
	return provider === AgentSessionProviders.Local ||
		provider === AgentSessionProviders.Background ||
		provider === AgentSessionProviders.Cloud;
}

export function getAgentSessionProvider(sessionResource: URI | string): AgentSessionProviders | undefined {
	const type = URI.isUri(sessionResource) ? getChatSessionType(sessionResource) : sessionResource;
	switch (type) {
		case AgentSessionProviders.Local:
		case AgentSessionProviders.Background:
		case AgentSessionProviders.Cloud:
		case AgentSessionProviders.Codex:
		case AgentSessionProviders.AgentHostCopilot:
		case AgentSessionProviders.AgentHostClaude:
		case AgentSessionProviders.AgentHostCodex:
			return type;
		default:
			return undefined;
	}
}

export function getAgentSessionProviderName(provider: AgentSessionTarget): string {
	switch (provider) {
		case AgentSessionProviders.Local:
			return localize('chat.session.providerLabel.local', "Local");
		case AgentSessionProviders.Background:
			return localize('chat.session.providerLabel.background', "Copilot CLI");
		case AgentSessionProviders.Cloud:
			return localize('chat.session.providerLabel.cloud', "Cloud");
		case AgentSessionProviders.AgentHostClaude:
			return 'Claude';
		case AgentSessionProviders.Codex:
		case AgentSessionProviders.AgentHostCodex:
			return 'Codex';
		case AgentSessionProviders.Growth:
			return 'Growth';
		case AgentSessionProviders.AgentHostCopilot:
			return localize('chat.session.providerLabel.agentHostCopilot', "Copilot");
		default:
			return provider;
	}
}

export function getAgentSessionProviderIcon(provider: AgentSessionTarget): ThemeIcon {
	switch (provider) {
		case AgentSessionProviders.Local:
			return Codicon.vm;
		case AgentSessionProviders.Background:
			return Codicon.copilot;
		case AgentSessionProviders.Cloud:
			return Codicon.cloud;
		case AgentSessionProviders.Codex:
		case AgentSessionProviders.AgentHostCodex:
			return Codicon.openai;
		case AgentSessionProviders.AgentHostClaude:
			return Codicon.claude;
		case AgentSessionProviders.Growth:
			return Codicon.lightbulb;
		case AgentSessionProviders.AgentHostCopilot:
			return Codicon.copilot;
		default:
			return Codicon.extensions;
	}
}

export function isFirstPartyAgentSessionProvider(provider: AgentSessionTarget): boolean {
	switch (provider) {
		case AgentSessionProviders.Local:
		case AgentSessionProviders.Background:
		case AgentSessionProviders.Cloud:
		case AgentSessionProviders.AgentHostCopilot:
			return true;
		case AgentSessionProviders.AgentHostClaude:
		case AgentSessionProviders.Codex:
		case AgentSessionProviders.AgentHostCodex:
		case AgentSessionProviders.Growth:
			return false;
		default:
			return false;
	}
}

export function getAgentCanContinueIn(provider: AgentSessionTarget): boolean {
	switch (provider) {
		case AgentSessionProviders.Local:
			return false;
		case AgentSessionProviders.Background:
		case AgentSessionProviders.Cloud:
		case AgentSessionProviders.AgentHostCopilot:
			return true;
		case AgentSessionProviders.Codex:
		case AgentSessionProviders.Growth:
			return false;
		default:
			return isAgentHostTarget(provider);
	}
}

export function getAgentSessionProviderDescription(provider: AgentSessionTarget): string {
	switch (provider) {
		case AgentSessionProviders.Local:
			return localize('chat.session.providerDescription.local', "Run tasks within VS Code's long-standing proprietary agent harness. The agent works in VS Code's extension host, iterates via chat, and works interactively to implement changes on your main workspace.");
		case AgentSessionProviders.Background:
			return localize('chat.session.providerDescription.background', "Delegate tasks to a background agent running locally on your machine. The agent iterates via chat and works asynchronously in a Git worktree to implement changes isolated from your main workspace using the GitHub Copilot CLI.");
		case AgentSessionProviders.Cloud:
			return localize('chat.session.providerDescription.cloud', "Delegate tasks to the GitHub Copilot coding agent. The agent iterates via chat and works asynchronously in the cloud to implement changes and pull requests as needed.");
		case AgentSessionProviders.AgentHostClaude:
			return localize('chat.session.providerDescription.claude', "Delegate tasks to the Claude Agent SDK using the Claude models included in your GitHub Copilot subscription. The agent iterates via chat and works interactively to implement changes on your main workspace.");
		case AgentSessionProviders.Codex:
			return localize('chat.session.providerDescription.codex', "Open a new Codex session using the Codex extension from OpenAI. Codex sessions can be managed from the chat sessions view.");
		case AgentSessionProviders.AgentHostCodex:
			return localize('chat.session.providerDescription.agentHostCodex', "Work with OpenAI's Codex agent using your ChatGPT or GitHub Copilot subscription.");
		case AgentSessionProviders.Growth:
			return localize('chat.session.providerDescription.growth', "Learn about Copilot features.");
		case AgentSessionProviders.AgentHostCopilot:
			return localize('chat.session.providerDescription.agentHostCopilot', "Run tasks using the Copilot SDK, which is the agent experience shared consistently across GitHub Copilot products. The agent works in the Agent Host, which lets sessions continue in the background, independently of an editor window.");
		default:
			return '';
	}
}

export const CHAT_DELEGATE_TO_AGENT_HOST_SESSION_COMMAND_ID = 'workbench.action.chat.delegateToAgentHostSession';

/** Arguments for {@link CHAT_DELEGATE_TO_AGENT_HOST_SESSION_COMMAND_ID}. */
export interface IAgentHostDelegationRequest {
	readonly type: string;
	readonly displayName: string;
	readonly prompt: string;
	readonly attachedContext?: readonly unknown[];
}

export const AGENT_SESSION_RENAME_ACTION_ID = 'agentSession.rename';
export const AGENT_SESSION_DELETE_ACTION_ID = 'agentSession.delete';

/** Historical Agents Window layout enum; kept only for leftover context-key comparisons. */
export enum AgentSessionsViewerOrientation {
	Stacked = 1,
	SideBySide,
}

export enum AgentSessionsViewerPosition {
	Left = 1,
	Right,
}
