/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import assert from 'assert';
import { Event } from '../../../../../../base/common/event.js';
import { DisposableStore, IReference } from '../../../../../../base/common/lifecycle.js';
import { URI } from '../../../../../../base/common/uri.js';
import { mockObject } from '../../../../../../base/test/common/mock.js';
import { ensureNoDisposablesAreLeakedInTestSuite } from '../../../../../../base/test/common/utils.js';
import { CommandsRegistry } from '../../../../../../platform/commands/common/commands.js';
import { IConfigurationService } from '../../../../../../platform/configuration/common/configuration.js';
import { IDialogService } from '../../../../../../platform/dialogs/common/dialogs.js';
import { SyncDescriptor } from '../../../../../../platform/instantiation/common/descriptors.js';
import { ServiceCollection } from '../../../../../../platform/instantiation/common/serviceCollection.js';
import { NullLogService } from '../../../../../../platform/log/common/log.js';
import { IProgressService } from '../../../../../../platform/progress/common/progress.js';
import { NullTelemetryService } from '../../../../../../platform/telemetry/common/telemetryUtils.js';
import { IStorageService } from '../../../../../../platform/storage/common/storage.js';
import { IWorkspaceContextService } from '../../../../../../platform/workspace/common/workspace.js';
import { ACTIVE_GROUP, AUX_WINDOW_GROUP, IEditorService } from '../../../../../services/editor/common/editorService.js';
import { IEditorGroup, IEditorGroupsService } from '../../../../../services/editor/common/editorGroupsService.js';
import { ILayoutService } from '../../../../../../platform/layout/browser/layoutService.js';
import { IViewsService } from '../../../../../services/views/common/viewsService.js';
import { TestInstantiationService } from '../../../../../../platform/instantiation/test/common/instantiationServiceMock.js';
import { upcastPartial } from '../../../../../../base/test/common/mock.js';
import { ChatViewId, ChatViewPaneTarget, IChatWidget, IChatWidgetService, IChatWidgetViewContext, IQuickChatService } from '../../../browser/chat.js';
import { ChatWidgetService } from '../../../browser/widget/chatWidgetService.js';
import { ChatEditorInput } from '../../../browser/widgetHosts/editor/chatEditorInput.js';
import { IChatService } from '../../../common/chatService/chatService.js';
import { IChatSessionsService } from '../../../common/chatSessionsService.js';
import { IAgentHostConnectionsService } from '../../../common/agentHost/agentHostConnectionsService.js';
import { IAgentHostEnablementService } from '../../../common/agentHost/agentHostEnablementService.js';
import { AccountPolicyGateState } from '../../../common/accountPolicy/accountPolicyGate.js';
import { NullManagedSettingsService } from '../../../../../../platform/managedSettings/common/managedSettingsService.js';
import { IDshSurfaceService } from '../../../../../services/dshSurface/common/dshSurface.js';
import { DshSurfaceStatus } from '../../../../../services/dshSurface/common/dshSurface.js';
import '../../../browser/actions/chatMoveActions.js';

suite('chatMoveActions', () => {
	const store = ensureNoDisposablesAreLeakedInTestSuite();

	function createServices(options: {
		failure?: 'clear' | 'open';
		viewContext?: IChatWidgetViewContext;
		editorClose?: 'success' | 'cancel' | 'error';
	} = {}) {
		const resource = URI.parse('vscode-chat-session:local/test');
		const error = new Error('boom');
		let disposalCount = 0;
		const references = new class {
			private refs = new Map<string, { count: number; dispose: () => void }>();
			acquire(key: string): IReference<unknown> {
				let entry = this.refs.get(key);
				if (!entry) {
					entry = {
						count: 0,
						dispose: () => {
							disposalCount++;
							this.refs.delete(key);
						},
					};
					this.refs.set(key, entry);
				}
				entry.count++;
				const local = entry;
				return {
					object: {},
					dispose: () => {
						local.count--;
						if (local.count === 0) {
							local.dispose();
						}
					},
				};
			}
		};
		const sourceRef = references.acquire(resource.toString());
		const destinationRef = { value: undefined as IReference<unknown> | undefined, clear() { this.value?.dispose(); this.value = undefined; } };
		const state = {
			disposalCountWhenOpening: -1,
			cleared: false,
			opened: false,
		};
		const model = {
			sessionResource: resource,
			inputModel: { state: { get: () => undefined }, setState() { } },
		};
		const widget = upcastPartial<IChatWidget>({
			viewContext: options.viewContext ?? { resource },
			viewModel: { sessionResource: resource, model },
			location: undefined!,
			async clear() {
				if (options.failure === 'clear') {
					throw error;
				}
				state.cleared = true;
			},
			getInputState() { return undefined; },
			focusInput() { },
			onDidFocus: Event.None,
			onDidShow: Event.None,
			onDidHide: Event.None,
			onDidChangeViewModel: Event.None,
		});
		const open = async () => {
			state.disposalCountWhenOpening = disposalCount;
			if (options.failure === 'open') {
				throw error;
			}
			destinationRef.value = references.acquire(resource.toString());
			state.opened = true;
		};
		let dshViewOpened = false;
		const viewsService = upcastPartial<IViewsService>({
			openView: mockObject<IViewsService>()().openView.callsFake(async () => {
				dshViewOpened = true;
				await open();
				return undefined;
			}),
		});
		const dshSurfaceService = upcastPartial<IDshSurfaceService>({
			ensureBooted: async () => ({ status: DshSurfaceStatus.Ready }),
			state: { status: DshSurfaceStatus.Ready },
		});
		const instantiationService = store.add(new TestInstantiationService());
		const chatService = upcastPartial<IChatService>({
			acquireExistingSession: () => references.acquire(resource.toString()),
		});
		let sourceEditor: ChatEditorInput | undefined;
		let sourceGroup: IEditorGroup | undefined;
		if (options.editorClose) {
			sourceEditor = store.add(new ChatEditorInput(
				resource, {}, chatService,
				upcastPartial<IDialogService>({}),
				upcastPartial<IConfigurationService>({}),
				upcastPartial<IChatSessionsService>({}),
				instantiationService,
				upcastPartial<IStorageService>({}),
				new NullLogService(),
				upcastPartial<IWorkspaceContextService>({}),
				upcastPartial<IAgentHostEnablementService>({}),
				upcastPartial<IAgentHostConnectionsService>({}),
				NullTelemetryService,
				upcastPartial<IProgressService>({}),
				new NullManagedSettingsService(),
				{ _serviceBrand: undefined, gateInfo: { state: AccountPolicyGateState.Inactive }, onDidChangeGateInfo: Event.None, whenInitialized: async () => { } },
			));
			sourceEditor.updateModel(model as never);
			sourceRef.dispose();
			sourceGroup = upcastPartial<IEditorGroup>({
				id: 1,
				editors: [sourceEditor],
				async closeEditor() {
					if (options.editorClose === 'error') {
						throw error;
					}
					if (options.editorClose === 'cancel') {
						return false;
					}
					sourceEditor!.dispose();
					return true;
				},
			});
		}
		const widgetService: IChatWidgetService = store.add(new ChatWidgetService(
			upcastPartial<IEditorGroupsService>({ groups: sourceGroup ? [sourceGroup] : [] }),
			viewsService,
			upcastPartial<IQuickChatService>({}),
			upcastPartial<ILayoutService>({}),
			upcastPartial<IEditorService>({
				openEditor: async () => { await open(); return undefined; },
				closeEditor: async () => { await sourceGroup?.closeEditor(); },
			}),
			chatService,
			new NullLogService(),
			dshSurfaceService,
		));
		store.add(widgetService.register(widget));
		instantiationService.set(IChatWidgetService, widgetService);
		return { instantiationService, widgetService, widget, resource, sourceRef, sourceEditor, destinationRef, state, error, disposalCount: () => disposalCount, dshViewOpened: () => dshViewOpened };
	}

	for (const commandId of ['workbench.action.chat.openInEditor', 'workbench.action.chat.openInNewWindow']) {
		test(`${commandId} retains the model until the destination opens`, async () => {
			const services = createServices();
			const command = CommandsRegistry.getCommand(commandId);
			assert.ok(command);
			await services.instantiationService.invokeFunction(command.handler);
			assert.deepStrictEqual(services.state, {
				disposalCountWhenOpening: 0,
				cleared: true,
				opened: true,
			});

			services.destinationRef.clear();
			assert.strictEqual(services.disposalCount(), 1);
		});
	}

	test('moving to the DSH product sidebar opens the view without a widget handoff', async () => {
		const services = createServices();
		await services.widgetService.openSession(services.resource, ChatViewPaneTarget);
		assert.strictEqual(services.dshViewOpened(), true);
		assert.strictEqual(services.state.opened, true);
		// Handoff ref is released in openSession finally (no loadSession hold).
		assert.strictEqual(services.disposalCount(), 1);
	});

	for (const target of [ACTIVE_GROUP, AUX_WINDOW_GROUP] as const) {
		for (const failure of ['clear', 'open'] as const) {
			test(`releases the handoff reference when ${failure} fails for ${String(target)}`, async () => {
				const services = createServices({ failure });
				await assert.rejects(services.widgetService.openSession(services.resource, target), services.error);
				assert.strictEqual(services.disposalCount(), 1);
			});
		}
	}

	test('moving to the current sidebar does not clear the source widget', async () => {
		const services = createServices({ viewContext: { viewId: ChatViewId } });
		await services.widgetService.openSession(services.resource, ChatViewPaneTarget);
		assert.strictEqual(services.state.cleared, false);
		services.sourceRef.dispose();
		assert.ok(services.disposalCount() >= 1);
	});

	for (const target of [ACTIVE_GROUP, AUX_WINDOW_GROUP] as const) {
		for (const editorClose of ['success', 'cancel', 'error'] as const) {
			test(`respects editor close ${editorClose} when moving to ${String(target)}`, async () => {
				const services = createServices({ editorClose });
				if (editorClose === 'error') {
					await assert.rejects(services.widgetService.openSession(services.resource, target), services.error);
				} else {
					await services.widgetService.openSession(services.resource, target);
				}

				assert.deepStrictEqual({
					opened: services.state.opened,
					sourceDisposed: services.sourceEditor?.isDisposed(),
					disposals: services.disposalCount(),
				}, {
					opened: editorClose === 'success',
					sourceDisposed: editorClose === 'success',
					disposals: 0,
				});

				services.sourceEditor?.dispose();
				services.destinationRef.clear();
				assert.strictEqual(services.disposalCount(), 1);
			});
		}
	}
});
