/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { IDisposable } from '../../../../../base/common/lifecycle.js';
import { Event } from '../../../../../base/common/event.js';
import { constObservable, observableValue } from '../../../../../base/common/observable.js';
import { URI } from '../../../../../base/common/uri.js';
import { InstantiationType, registerSingleton } from '../../../../../platform/instantiation/common/extensions.js';
import { createDecorator, type ServiceIdentifier } from '../../../../../platform/instantiation/common/instantiation.js';

/**
 * Wave 1 stock Chat/AI null/compat DI owner.
 *
 * Stock Chat product entry points are disabled in the workbench mains, but
 * their service-id tokens are still injected by non-chat contributions and API
 * main-thread shims. `createDecorator` keys services by the literal service-id
 * string, so re-declaring the identifiers here registers the exact same DI
 * tokens without importing the large stock interfaces or implementations.
 *
 * Every registered value is a non-null inert facade with safe defaults for
 * startup-time property reads (`Event.None`, empty observables/collections,
 * no-op async methods). DSH owns the real chat runtime; these services do not
 * render or execute AI work.
 */

const nullEvent: Event<unknown> = Event.None;
const NO_OP = (): void => { };
const NO_OP_DISPOSABLE: IDisposable = { dispose: NO_OP };
const NEVER = async (): Promise<never> => new Promise<never>(() => { });
const EMPTY_ASYNC = async (): Promise<undefined> => undefined;
const EMPTY_ITERABLE: readonly never[] = [];

function safeUnknown(name: string): any {
	const fn = (..._args: unknown[]): any => safeUnknown(name);
	return new Proxy(fn, {
		apply: () => safeUnknown(name),
		get: (_target, prop: string | symbol) => {
			if (prop === 'then') {
				return undefined;
			}
			if (prop === Symbol.toPrimitive || prop === 'toString') {
				return () => `[NullStockAi:${name}]`;
			}
			if (prop === Symbol.iterator) {
				return function* (): IterableIterator<never> { };
			}
			return safeUnknown(name);
		},
	});
}

function createNullSingleton<T>(name: string, extra: Record<string, unknown>): new () => T {
	return class {
		declare readonly _serviceBrand: undefined;
		constructor() {
			Object.assign(this, extra);
			return new Proxy(this, {
				get: (target, prop: string | symbol) => {
					if (typeof prop === 'string' && prop in target) {
						return (target as Record<string, unknown>)[prop];
					}
					if (prop === 'then') {
						return undefined;
					}
					return safeUnknown(`${name}.${String(prop)}`);
				},
			}) as this;
		}
	} as unknown as new () => T;
}

function registerNull<T>(id: ServiceIdentifier<T>, name: string, extra: Record<string, unknown> = {}): void {
	registerSingleton<T, []>(id, createNullSingleton<T>(name, extra), InstantiationType.Lazy);
}

// Keep the service-id strings exactly as upstream declares them.
const IChatEntitlementService = createDecorator<unknown>('chatEntitlementService');
const IChatWidgetService = createDecorator<unknown>('chatWidgetService');
const IChatService = createDecorator<unknown>('IChatService');
const IChatAgentService = createDecorator<unknown>('chatAgentService');
const ILanguageModelsService = createDecorator<unknown>('ILanguageModelsService');
const ILanguageModelToolsService = createDecorator<unknown>('ILanguageModelToolsService');
const IChatContextPickService = createDecorator<unknown>('IContextPickService');
const IAgentHostConnectionsService = createDecorator<unknown>('agentHostConnectionsService');
const IChatSessionsService = createDecorator<unknown>('chatSessionsService');
const IChatContextService = createDecorator<unknown>('chatContextService');
const IChatEditingService = createDecorator<unknown>('chatEditingService');
const ICodeMapperService = createDecorator<unknown>('codeMapperService');
const IChatResponseFileChangesService = createDecorator<unknown>('chatResponseFileChangesService');
const IChatOutputRendererService = createDecorator<unknown>('chatOutputRendererService');
const IChatStatusItemService = createDecorator<unknown>('chatStatusItemService');
const IPluginGitService = createDecorator<unknown>('pluginGitService');
// Wave 1 follow-up tokens (ids verified against upstream createDecorator calls).
const IAgentHostEnablementService = createDecorator<unknown>('agentHostEnablementService');
const IAgentHostResourceService = createDecorator<unknown>('agentHostResourceService');
const IAgentHostService = createDecorator<unknown>('agentHostService');
const IAgentPluginService = createDecorator<unknown>('agentPluginService');
const IChatCodeBlockContextProviderService = createDecorator<unknown>('chatCodeBlockContextProviderService');
const IChatDebugService = createDecorator<unknown>('chatDebugService');
const IChatInputNotificationService = createDecorator<unknown>('chatInputNotificationService');
const IChatSpeechToTextService = createDecorator<unknown>('chatSpeechToTextService');
const IChatUtilityModelService = createDecorator<unknown>('chatUtilityModelService');
const ICustomizationHarnessService = createDecorator<unknown>('customizationHarnessService');
const IPromptsService = createDecorator<unknown>('IPromptsService');
const ILanguageModelIgnoredFilesService = createDecorator<unknown>('languageModelIgnoredFilesService');
const IPluginInstallService = createDecorator<unknown>('pluginInstallService');
const IRemoteAgentHostService = createDecorator<unknown>('remoteAgentHostService');

// Preferred startup defaults: hidden sentiment / signed-out or unavailable
// entitlement; Event.None for event reads; empty observables/collections.
const sentiment = { hidden: true, disabled: true, completed: false, installed: false };

registerNull(IChatEntitlementService, 'IChatEntitlementService', {
	_serviceBrand: undefined,
	onDidChangeEntitlement: nullEvent,
	entitlement: 4, // ChatEntitlement.Unavailable
	entitlementObs: constObservable(4),
	clientByokEnabled: false,
	hasByokModels: false,
	organisations: undefined,
	isInternal: false,
	sku: undefined,
	copilotTrackingId: undefined,
	onDidChangeQuotaExceeded: nullEvent,
	onDidChangeQuotaRemaining: nullEvent,
	onDidChangeUsageBasedBilling: nullEvent,
	quotas: {},
	onDidChangeSentiment: nullEvent,
	sentiment,
	sentimentObs: constObservable(sentiment),
	onDidChangeAnonymous: nullEvent,
	anonymous: false,
	anonymousObs: constObservable(false),
	update: EMPTY_ASYNC,
	acceptQuotas: NO_OP,
	clearQuotas: NO_OP,
	markAnonymousRateLimited: NO_OP,
	markSetupCompleted: NO_OP,
	setForceHidden: NO_OP,
});

registerNull(IChatWidgetService, 'IChatWidgetService', {
	_serviceBrand: undefined,
	lastFocusedWidget: undefined,
	onDidAddWidget: nullEvent,
	onDidRemoveWidget: nullEvent,
	onDidChangeWidgetVisibility: nullEvent,
	onDidBackgroundSession: nullEvent,
	onDidChangeFocusedWidget: nullEvent,
	onDidChangeFocusedSession: nullEvent,
	revealWidget: async () => undefined,
	reveal: async () => false,
	getAllWidgets: () => [],
	getWidgetByInputUri: () => undefined,
	getWidgetBySessionResource: () => undefined,
	getWidgetsByLocations: () => [],
	openSession: async () => undefined,
	register: () => NO_OP_DISPOSABLE,
});

registerNull(IChatService, 'IChatService', {
	_serviceBrand: undefined,
	transferredSessionResource: undefined,
	onDidSubmitRequest: nullEvent,
	onDidAcceptRequest: nullEvent,
	onDidCreateModel: nullEvent,
	onDidDisposeSession: nullEvent,
	onDidPerformUserAction: nullEvent,
	onDidReceiveQuestionCarouselAnswer: nullEvent,
	chatModels: constObservable(EMPTY_ITERABLE),
	editingSessions: [],
	requestInProgressObs: constObservable(false),
	isEnabled: () => false,
	hasSessions: () => false,
	getSession: () => undefined,
	getSessionTitle: () => undefined,
	getPendingRequestSessionTypes: () => [],
	sendRequest: async () => undefined,
	getMetadataForSession: async () => undefined,
	getLiveSessionItems: async () => [],
	getHistorySessionItems: async () => [],
});

registerNull(IChatAgentService, 'IChatAgentService', {
	_serviceBrand: undefined,
	onDidChangeAgents: nullEvent,
	onWillInvokeAgent: nullEvent,
	hasToolsAgent: false,
	registerAgent: () => NO_OP_DISPOSABLE,
	registerAgentImplementation: () => NO_OP_DISPOSABLE,
	registerDynamicAgent: () => NO_OP_DISPOSABLE,
	registerAgentCompletionProvider: () => NO_OP_DISPOSABLE,
	getAgentCompletionItems: async () => [],
	registerChatParticipantDetectionProvider: () => NO_OP_DISPOSABLE,
	hasChatParticipantDetectionProviders: () => false,
	detectAgentOrCommand: async () => undefined,
	invokeAgent: NEVER,
	getFollowups: async () => [],
	getChatTitle: async () => undefined,
	getChatSummary: async () => undefined,
	getAgent: () => undefined,
	getAgentByFullyQualifiedId: () => undefined,
	getAgents: () => [],
	getActivatedAgents: () => [],
	getAgentsByName: () => [],
	agentHasDupeName: () => false,
	getDefaultAgent: () => undefined,
	getContributedDefaultAgent: () => undefined,
	updateAgent: NO_OP,
});

registerNull(ILanguageModelsService, 'ILanguageModelsService', {
	_serviceBrand: undefined,
	onDidChangeLanguageModels: nullEvent,
	getLanguageModelIds: () => [],
	lookupLanguageModel: () => undefined,
	selectLanguageModels: async () => [],
	hasResolvedVendor: () => false,
	isModelHidden: () => false,
});

registerNull(ILanguageModelToolsService, 'ILanguageModelToolsService', {
	_serviceBrand: undefined,
	onDidChangeTools: nullEvent,
	onDidInvokeTool: nullEvent,
	onDidPrepareToolCallBecomeUnresponsive: nullEvent,
	registerToolData: () => NO_OP_DISPOSABLE,
	registerToolImplementation: () => NO_OP_DISPOSABLE,
	registerTool: () => NO_OP_DISPOSABLE,
	registerToolSet: () => NO_OP_DISPOSABLE,
	getTool: () => undefined,
	getToolByName: () => undefined,
	getAllToolsIncludingDisabled: () => [],
	getToolSet: () => undefined,
	getToolSetByName: () => undefined,
	getFullReferenceNameMap: () => new Map<string, string>(),
	invokeTool: NEVER,
});

registerNull(IChatContextPickService, 'IChatContextPickService', {
	_serviceBrand: undefined,
	items: EMPTY_ITERABLE,
	registerChatContextItem: () => NO_OP_DISPOSABLE,
});

registerNull(IAgentHostConnectionsService, 'IAgentHostConnectionsService', {
	_serviceBrand: undefined,
	onDidChangeConnections: nullEvent,
	onDidChangeSessionResolution: nullEvent,
	connections: [],
	getConnectionByAuthority: () => undefined,
	getConnectionByAddress: () => undefined,
	registerSessionResolutionPolicy: () => NO_OP_DISPOSABLE,
	batchSessionResolutionChanges: (fn: () => unknown) => fn?.(),
	registerSessionResource: (resource: URI) => resource,
	findSessionResource: () => undefined,
	getSessionResource: () => undefined,
	resolveSessionResourceIdentity: () => undefined,
	resolveSessionResource: () => undefined,
});

registerNull(IChatSessionsService, 'IChatSessionsService', {
	_serviceBrand: undefined,
	onDidChangeItemsProviders: nullEvent,
	onDidChangeSessionItems: nullEvent,
	onDidCommitSession: nullEvent,
	onDidChangeAvailability: nullEvent,
	onDidChangeInProgress: nullEvent,
	onDidChangeOptionGroups: nullEvent,
	onDidChangeContentProviderSchemes: nullEvent,
	onDidChangeSessionOptions: nullEvent,
	onDidChangeCustomizations: nullEvent,
	getChatSessionContribution: () => undefined,
	getAllChatSessionContributions: () => [],
	getChatSessionHistory: async () => [],
	registerChatSessionContribution: () => NO_OP_DISPOSABLE,
	registerChatSessionItemController: () => NO_OP_DISPOSABLE,
	getRegisteredChatSessionItemProviders: () => [],
	activateChatSessionItemProvider: EMPTY_ASYNC,
	getChatSessionItems: async () => EMPTY_ITERABLE,
	refreshChatSessionItems: EMPTY_ASYNC,
	getInProgress: () => [],
	resolveChatSessionItem: async () => undefined,
	canResolveChatSession: async () => false,
	getContentProviderSchemes: () => [],
	registerChatSessionContentProvider: () => NO_OP_DISPOSABLE,
	getChatInputCompletionTriggerCharacters: async () => [],
	provideChatInputCompletions: async () => undefined,
	requiresCustomModelsForSessionType: () => false,
	supportsAutoModelForSessionType: () => false,
	requiresCopilotSignInForSessionType: () => false,
	supportsDelegationForSessionType: () => false,
	registerCustomizationsProvider: () => NO_OP_DISPOSABLE,
	hasCustomizationsProvider: () => false,
	getCustomizations: async () => undefined,
});

registerNull(IChatContextService, 'IChatContextService', {
	_serviceBrand: undefined,
	registerContextProvider: () => NO_OP_DISPOSABLE,
	getContext: () => undefined,
});

const emptyEditingSessions = observableValue<readonly unknown[]>('nullChatEditingSessions', []);
registerNull(IChatEditingService, 'IChatEditingService', {
	_serviceBrand: undefined,
	editingSessionsObs: emptyEditingSessions,
	getEditingSession: () => undefined,
});

registerNull(ICodeMapperService, 'ICodeMapperService', {
	_serviceBrand: undefined,
	providers: [],
	registerCodeMapperProvider: () => NO_OP_DISPOSABLE,
	mapCode: async () => undefined,
});

registerNull(IChatResponseFileChangesService, 'IChatResponseFileChangesService', {
	_serviceBrand: undefined,
	getFileChanges: () => [],
});

// Non-chat consumers under api/browser and accessibility remain loaded.
registerNull(IChatOutputRendererService, 'IChatOutputRendererService', {
	_serviceBrand: undefined,
	renderOutputItem: NO_OP,
});
registerNull(IChatStatusItemService, 'IChatStatusItemService', {
	_serviceBrand: undefined,
	onDidChange: nullEvent,
	setOrUpdateEntry: NO_OP,
	deleteEntry: NO_OP,
	getEntries: () => [],
});
registerNull(IPluginGitService, 'IPluginGitService', {
	_serviceBrand: undefined,
	run: async () => undefined,
});

// Wave 1 follow-up: tokens still injected by surviving non-chat modules after
// extensionHost API participants and desktop Agent Host providers were peeled.
registerNull(IAgentHostEnablementService, 'IAgentHostEnablementService', {
	_serviceBrand: undefined,
	onDidChange: nullEvent,
	isEnabled: () => false,
	enabled: false,
});
registerNull(IAgentHostResourceService, 'IAgentHostResourceService', {
	_serviceBrand: undefined,
	onDidChange: nullEvent,
	getResourceIdentity: () => undefined,
});
registerNull(IAgentHostService, 'IAgentHostService', {
	_serviceBrand: undefined,
	onDidChange: nullEvent,
	agents: [],
	sessions: [],
	getAgent: () => undefined,
	getSession: () => undefined,
});
registerNull(IAgentPluginService, 'IAgentPluginService', {
	_serviceBrand: undefined,
	onDidChange: nullEvent,
	plugins: [],
	getPlugin: () => undefined,
	registerPlugin: () => NO_OP_DISPOSABLE,
});
registerNull(IChatCodeBlockContextProviderService, 'IChatCodeBlockContextProviderService', {
	_serviceBrand: undefined,
	registerProvider: () => NO_OP_DISPOSABLE,
	getCodeBlockContext: () => undefined,
});
registerNull(IChatDebugService, 'IChatDebugService', {
	_serviceBrand: undefined,
	onDidChange: nullEvent,
	entries: [],
	getEntries: () => [],
	addLog: NO_OP,
	clear: NO_OP,
});
registerNull(IChatInputNotificationService, 'IChatInputNotificationService', {
	_serviceBrand: undefined,
	onDidChange: nullEvent,
	notifications: [],
	addNotification: NO_OP,
	removeNotification: NO_OP,
});
registerNull(IChatSpeechToTextService, 'IChatSpeechToTextService', {
	_serviceBrand: undefined,
	onDidChange: nullEvent,
	available: false,
	isAvailable: () => false,
	start: EMPTY_ASYNC,
	stop: EMPTY_ASYNC,
});
registerNull(IChatUtilityModelService, 'IChatUtilityModelService', {
	_serviceBrand: undefined,
	onDidChange: nullEvent,
	models: [],
	getModel: () => undefined,
});
registerNull(ICustomizationHarnessService, 'ICustomizationHarnessService', {
	_serviceBrand: undefined,
	onDidChange: nullEvent,
	harnesses: [],
	getHarness: () => undefined,
});
registerNull(IPromptsService, 'IPromptsService', {
	_serviceBrand: undefined,
	onDidChange: nullEvent,
	getPromptFiles: async () => [],
	getAllPromptFiles: async () => [],
});
registerNull(ILanguageModelIgnoredFilesService, 'ILanguageModelIgnoredFilesService', {
	_serviceBrand: undefined,
	ignoredFiles: [],
	isIgnored: () => false,
});
registerNull(IPluginInstallService, 'IPluginInstallService', {
	_serviceBrand: undefined,
	onDidChange: nullEvent,
	install: EMPTY_ASYNC,
});
registerNull(IRemoteAgentHostService, 'IRemoteAgentHostService', {
	_serviceBrand: undefined,
	onDidChange: nullEvent,
	connections: [],
	getConnection: () => undefined,
});
