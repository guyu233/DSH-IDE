/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

/**
 * DSH-IDE peel stub: full Agents-window Agent Host customization service removed.
 * MCP / leftover stock call sites keep compiling against a Null implementation.
 */

import { CancellationToken } from '../../../../../../base/common/cancellation.js';
import { Event } from '../../../../../../base/common/event.js';
import { URI } from '../../../../../../base/common/uri.js';
import { localize } from '../../../../../../nls.js';
import type { CustomizationEnablementKind, CustomizationEnablement, Customization, McpServerStatus, McpServerState } from '../../../../../../platform/chatContracts/common/state/protocol/state.js';
import type { AgentCustomization, ISessionFolderPickerDecision } from '../../../../../../platform/chatContracts/common/state/sessionState.js';
import { InstantiationType, registerSingleton } from '../../../../../../platform/instantiation/common/extensions.js';
import { createDecorator } from '../../../../../../platform/instantiation/common/instantiation.js';
import type { IMcpServerConfiguration } from '../../../../../../platform/mcp/common/mcpPlatformTypes.js';

type IAgentHostMcpServer = {
	readonly id: string;
	readonly name: string;
	readonly displayName?: string;
	readonly enabled: boolean;
	readonly enablement?: readonly CustomizationEnablement[];
	readonly status: McpServerStatus;
	readonly state: McpServerState;
	readonly setEnabled: (enabled: boolean) => void;
	readonly start: () => void;
	readonly stop: () => void;
};

export const IAgentHostCustomizationService = createDecorator<IAgentHostCustomizationService>('agentHostCustomizationService');

export function getMcpServerDisplayLabel(server: Pick<IAgentHostMcpServer, 'name' | 'displayName'>): string {
	return server.displayName
		? localize('agentHost.mcpServer.connectorDisplayName', "{0} (Connector)", server.displayName)
		: server.name;
}

export interface IAgentHostCustomizationService {
	readonly _serviceBrand: undefined;
	readonly onDidChangeCustomAgents: Event<void>;
	readonly onDidChangeCustomizations: Event<void>;

	getCustomAgents(sessionResource: URI): readonly AgentCustomization[];
	getCustomizations(sessionResource: URI): readonly Customization[];
	whenCustomizationsReady(sessionResource: URI, token?: CancellationToken): Promise<boolean>;
	getFolderPickerDecision(sessionResource: URI): ISessionFolderPickerDecision | undefined;
	getWorkingDirectory(sessionResource: URI): string | undefined;
	getWorkingDirectories(sessionResource: URI): readonly string[];
	getClientWorkingDirectoryUris(sessionResource: URI): readonly URI[];
	getBackendChatResource?(sessionResource: URI): URI | undefined;
	getMcpServers(sessionResource: URI): readonly IAgentHostMcpServer[];
	addMcpServer(sessionResource: URI, name: string, config: IMcpServerConfiguration): void;
	authenticateMcpServer(sessionResource: URI, serverId: string): Promise<boolean>;
	setCustomizationEnablement(sessionResource: URI, customizationId: string, currentEnablement: readonly CustomizationEnablement[] | undefined, kind: CustomizationEnablementKind, enabled: boolean): void;
	showMcpServerLog(sessionResource: URI, serverId: string, beforeShow?: () => Promise<void>): Promise<void>;
}

export class NullAgentHostCustomizationService implements IAgentHostCustomizationService {
	declare readonly _serviceBrand: undefined;
	readonly onDidChangeCustomAgents = Event.None;
	readonly onDidChangeCustomizations = Event.None;
	getCustomAgents(_sessionResource: URI): readonly AgentCustomization[] { return []; }
	getCustomizations(_sessionResource: URI): readonly Customization[] { return []; }
	whenCustomizationsReady(_sessionResource: URI, _token?: CancellationToken): Promise<boolean> { return Promise.resolve(true); }
	getFolderPickerDecision(_sessionResource: URI): ISessionFolderPickerDecision | undefined { return undefined; }
	getWorkingDirectory(_sessionResource: URI): string | undefined { return undefined; }
	getWorkingDirectories(_sessionResource: URI): readonly string[] { return []; }
	getClientWorkingDirectoryUris(_sessionResource: URI): readonly URI[] { return []; }
	getMcpServers(_sessionResource: URI): readonly IAgentHostMcpServer[] { return []; }
	addMcpServer(_sessionResource: URI, _name: string, _config: IMcpServerConfiguration): void { /* no-op */ }
	authenticateMcpServer(_sessionResource: URI, _serverId: string): Promise<boolean> { return Promise.resolve(false); }
	setCustomizationEnablement(_sessionResource: URI, _customizationId: string, _currentEnablement: readonly CustomizationEnablement[] | undefined, _kind: CustomizationEnablementKind, _enabled: boolean): void { /* no-op */ }
	async showMcpServerLog(_sessionResource: URI, _serverId: string, beforeShow?: () => Promise<void>): Promise<void> { await beforeShow?.(); }
}

registerSingleton(IAgentHostCustomizationService, NullAgentHostCustomizationService, InstantiationType.Delayed);