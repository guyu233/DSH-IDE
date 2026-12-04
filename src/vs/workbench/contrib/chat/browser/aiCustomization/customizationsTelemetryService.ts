/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { Event } from '../../../../../base/common/event.js';
import { Disposable } from '../../../../../base/common/lifecycle.js';
import { URI } from '../../../../../base/common/uri.js';
import { createDecorator } from '../../../../../platform/instantiation/common/instantiation.js';
import { ILogService } from '../../../../../platform/log/common/log.js';
import { ITelemetryService } from '../../../../../platform/telemetry/common/telemetry.js';
import { IWorkbenchContribution } from '../../../../common/contributions.js';
import { isAgentHostSessionResource } from '../../common/chatSessionsService.js';
import { IChatService } from '../../common/chatService/chatService.js';

export const ICustomizationsTelemetryService = createDecorator<ICustomizationsTelemetryService>('customizationsTelemetryService');

export interface ICustomizationsTelemetryService {
	readonly _serviceBrand: undefined;
	reportNewSession(sessionResource: URI): void;
}

type CustomizationTelemetryType = 'agent' | 'instructions' | 'prompt' | 'skill' | 'hook' | 'mcpServer' | 'plugin';

type CustomizationsDefinedEvent = {
	customizationType: CustomizationTelemetryType;
	userCount: number;
	workspaceCount: number;
	extensionCount: number;
	pluginCount: number;
	builtinCount: number;
};

type CustomizationsDefinedClassification = {
	owner: 'aeschli';
	comment: 'Tracks how many customizations of each type and source are defined when a new Agent Host chat session is first used.';
	customizationType: { classification: 'SystemMetaData'; purpose: 'FeatureInsight'; comment: 'The bounded customization type being counted.' };
	userCount: { classification: 'SystemMetaData'; purpose: 'FeatureInsight'; isMeasurement: true; comment: 'The number of user-level customizations of this type, including MCP servers contributed by the signed-in account.' };
	workspaceCount: { classification: 'SystemMetaData'; purpose: 'FeatureInsight'; isMeasurement: true; comment: 'The number of workspace-level customizations of this type.' };
	extensionCount: { classification: 'SystemMetaData'; purpose: 'FeatureInsight'; isMeasurement: true; comment: 'The number of extension-contributed customizations of this type.' };
	pluginCount: { classification: 'SystemMetaData'; purpose: 'FeatureInsight'; isMeasurement: true; comment: 'The number of plugin-contributed customizations of this type.' };
	builtinCount: { classification: 'SystemMetaData'; purpose: 'FeatureInsight'; isMeasurement: true; comment: 'The number of built-in customizations of this type.' };
};

const customizationTypes: readonly CustomizationTelemetryType[] = [
	'agent',
	'instructions',
	'prompt',
	'skill',
	'hook',
	'mcpServer',
	'plugin',
];

type CustomizationSourceCounts = Omit<CustomizationsDefinedEvent, 'customizationType'>;

export class CustomizationsTelemetryService implements ICustomizationsTelemetryService {
	declare readonly _serviceBrand: undefined;

	private readonly reportedSessions = new Set<string>();

	constructor(
		@ITelemetryService private readonly telemetryService: ITelemetryService,
		@ILogService private readonly logService: ILogService,
	) { }

	reportNewSession(sessionResource: URI): void {
		if (!isAgentHostSessionResource(sessionResource)) {
			return;
		}
		const key = sessionResource.toString();
		if (this.reportedSessions.has(key)) {
			return;
		}
		this.reportedSessions.add(key);
		try {
			// Agent Host customization DI is gone; emit empty source counts for continuity.
			const counts = createEmptyCounts();
			for (const customizationType of customizationTypes) {
				this.telemetryService.publicLog2<CustomizationsDefinedEvent, CustomizationsDefinedClassification>('agents/customizationsDefined', {
					customizationType,
					...counts[customizationType],
				});
			}
		} catch (error) {
			this.reportedSessions.delete(key);
			this.logService.error('Failed to collect customizations telemetry for a new session', error);
		}
	}
}

export class CustomizationsTelemetryContribution extends Disposable implements IWorkbenchContribution {
	static readonly ID = 'workbench.contrib.customizationsTelemetry';

	constructor(
		@IChatService chatService: IChatService,
		@ICustomizationsTelemetryService customizationsTelemetryService: ICustomizationsTelemetryService,
	) {
		super();
		this._register(chatService.onDidAcceptRequest(event => {
			if (!event.isNewSession) {
				return;
			}

			const model = chatService.getSession(event.chatSessionResource);
			if (!model) {
				return;
			}
			const requestId = model.lastRequest?.id;
			this._register(Event.once(Event.filter(model.onDidChange, change =>
				change.kind === 'completedRequest' && (!requestId || change.request.id === requestId)
			))(() => customizationsTelemetryService.reportNewSession(event.chatSessionResource)));
		}));
	}
}

function createEmptyCounts(): Record<CustomizationTelemetryType, CustomizationSourceCounts> {
	return Object.fromEntries(customizationTypes.map(type => [type, {
		userCount: 0,
		workspaceCount: 0,
		extensionCount: 0,
		pluginCount: 0,
		builtinCount: 0,
	}])) as Record<CustomizationTelemetryType, CustomizationSourceCounts>;
}
