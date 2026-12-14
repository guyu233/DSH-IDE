/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/
// @ts-check
import fs from 'fs';
import { builtinModules } from 'module';
import path from 'path';

const ignores = fs.readFileSync(path.join(import.meta.dirname, '.eslint-ignore'), 'utf8')
	.toString()
	.split(/\r\n|\n/)
	.filter(line => line && !line.startsWith('#'));

const allowedJavaScriptFiles = fs.readFileSync(path.join(import.meta.dirname, '.eslint-allowed-javascript-files'), 'utf8')
	.toString()
	.split(/\r\n|\n/)
	.map(line => line.trim())
	.filter(line => line && !line.startsWith('#'));

const allowedBracketNotationFiles = fs.readFileSync(path.join(import.meta.dirname, '.eslint-allowed-bracket-notation-files'), 'utf8')
	.toString()
	.split(/\r\n|\n/)
	.map(line => line.trim())
	.filter(line => line && !line.startsWith('#'));

// The layers of `local/code-layering`: each folder name maps to the layers it may import, besides its own.
const codeLayers = {
	'common': [],
	'node': ['common'],
	'browser': ['common'],
	'electron-browser': ['common', 'browser'],
	'electron-utility': ['common', 'node'],
	'electron-main': ['common', 'node', 'electron-utility'],
};

export default [
	// Global ignores
	{
		ignores: [
			...ignores,
			'!**/.eslint-plugin-local/**/*'
		],
	},
	// All files (JS and TS)
	{
		rules: {
			'constructor-super': 'warn',
			'curly': 'warn',
			'eqeqeq': 'warn',
			'prefer-const': [
				'warn',
				{
					'destructuring': 'all'
				}
			],
			'eslint-js/no-buffer-constructor': 'warn',
			'no-caller': 'warn',
			'no-case-declarations': 'warn',
			'no-debugger': 'warn',
			'no-duplicate-case': 'warn',
			'no-duplicate-imports': 'warn',
			'no-eval': 'warn',
			'no-async-promise-executor': 'warn',
			'@stylistic/no-extra-semi': 'warn',
			'no-new-wrappers': 'warn',
			'no-redeclare': 'off',
			'no-sparse-arrays': 'warn',
			'no-throw-literal': 'warn',
			'no-unsafe-finally': 'warn',
			'no-unused-labels': 'warn',
			'no-misleading-character-class': 'warn',
			'no-restricted-globals': [
				'warn',
				'name',
				'length',
				'event',
				'closed',
				'external',
				'status',
				'origin',
				'orientation',
				'context'
			], // non-complete list of globals that are easy to access unintentionally
			'no-var': 'warn',
			'@stylistic/semi': 'warn',
			'local/code-translation-remind': 'warn',
			'local/code-no-declare-const-enum': 'warn',
			'local/code-parameter-properties-must-have-explicit-accessibility': 'warn',
			'local/code-no-nls-in-standalone-editor': 'warn',
			'local/code-no-potentially-unsafe-disposables': 'warn',
			'local/code-no-dangerous-type-assertions': 'warn',
			'local/code-no-any-casts': 'warn',
			'local/code-no-standalone-editor': 'warn',
			'local/code-no-unexternalized-strings': 'warn',
			'local/code-must-use-super-dispose': 'warn',
			'local/code-declare-service-brand': 'warn',
			'local/code-no-reader-after-await': 'warn',
			'local/code-no-accessor-after-await': 'warn',
			'local/code-no-observable-get-in-reactive-context': 'warn',
			'local/code-no-localized-model-description': 'warn',
			'local/code-policy-localization-key-match': 'warn',
			'local/code-no-localization-template-literals': 'error',
			'local/code-no-icons-in-localized-strings': 'warn',
			'local/code-no-http-import': ['warn', { target: 'packages/ide/src/vs/**' }],
			'local/code-no-deep-import-of-internal': ['error', { '.*Internal': true, 'searchExtTypesInternal': false }],
			'local/code-no-private-agent-host-meta-import': 'error',
			'local/code-layering': ['warn', codeLayers],
			'header/header': [
				2,
				'block',
				[
					'---------------------------------------------------------------------------------------------',
					' *  Copyright (c) Microsoft Corporation. All rights reserved.',
					' *  Licensed under the MIT License. See License.txt in the project root for license information.',
					' *--------------------------------------------------------------------------------------------'
				]
			]
		},
	},
	{
		files: [
			'packages/ide/src/vs/workbench/**/*.ts',
		],
		rules: {
			'local/code-agent-host-uri-mapping': 'error',
		},
	},
	// Production filesystem operations must not block the event loop.
	{
		files: [
			'packages/ide/src/**/*.{ts,tsx,js,jsx,mjs,cjs,mts,cts}',
			'packages/ide/extensions/**/src/**/*.{ts,tsx,js,jsx,mjs,cjs,mts,cts}',
		],
		ignores: [
			// Bootstrap entry points and the AMD loader retain their startup I/O.
			'packages/ide/src/*',
			'packages/ide/src/vs/amdX.ts',
			'packages/ide/src/vs/code/electron-main/main.ts',
			// Core synchronous helpers and startup/shutdown infrastructure.
			'packages/ide/src/vs/base/node/pfs.ts',
			'packages/ide/src/vs/platform/environment/node/wait.ts',
			'packages/ide/src/vs/workbench/api/node/extHostCLIServer.ts',
			'packages/ide/src/vs/workbench/api/node/extHostExtensionService.ts',
			'packages/ide/src/vs/workbench/api/node/extHostStoragePaths.ts',
			'**/test/**',
			'**/tests/**',
			'**/fixtures/**',
			'**/*.{test,spec,stest,integrationTest}.{ts,tsx,js,jsx,mts,cts,mjs,cjs}',
			'**/scripts/**',
			'**/script/**',
			'**/build/**',
			'packages/ide/extensions/vscode-test-resolver/**',
			'packages/ide/extensions/vscode-api-tests/**',
			// These isolated CLI/askpass processes do not share the application's event loop.
			'packages/ide/src/vs/code/node/cli.ts',
			'packages/ide/extensions/git/src/askpass-main.ts',
		],
		rules: {
			'local/code-no-sync-fs': 'error',
		},
	},
	// Enforce this rule in migrated areas only.
	{
		files: [
			'packages/ide/src/vs/platform/agentHost/node/claude/**/*.ts',
			'packages/ide/src/vs/workbench/api/browser/mainThreadMcp.ts',
			'packages/ide/src/vs/workbench/api/common/extHostQuickOpen.ts',
		],
		rules: {
			'local/code-prefer-event-or-observable': 'error',
		},
	},
	// Disallow bracket notation for property names that can use dot notation.
	{
		files: [
			'**/*.{js,cjs,mjs,ts,tsx,mts,cts}',
			'.eslint-plugin-local/**/*.ts',
		],
		ignores: allowedBracketNotationFiles,
		rules: {
			'local/code-no-bracket-notation-for-identifiers': 'warn',
		},
	},
	// TS
	{
		files: [
			'**/*.{ts,tsx,mts,cts}',
		],
		rules: {
			'@stylistic/member-delimiter-style': 'warn',
			'local/code-no-unused-expressions': [
				'warn',
				{
					'allowTernary': true
				}
			],
			'jsdoc-js/no-types': 'warn',
			'local/code-no-static-self-ref': 'warn',
			'local/code-class-name-pascal-case': 'warn'
		}
	},
	// Disallow common telemetry properties in event data
	{
		files: [
			'packages/ide/src/**/*.ts',
		],
		rules: {
			'local/code-no-telemetry-common-property': 'warn',
		}
	},
	// src compiles with useDefineForClassFields: false, but must keep working with JavaScript class field semantics,
	// which src/tsconfig.defineClassFields.json checks (see define-class-fields-check in package.json)
	{
		files: [
			'packages/ide/src/**/*.ts',
		],
		rules: {
			'local/code-no-parameter-property-before-init': 'warn',
		}
	},
	// Force all gulp imports under build/ to go through the gulp facade
	{
		files: [
			'build/**/*.ts',
		],
		rules: {
			'local/code-no-direct-gulp-import': 'warn',
		}
	},
	// Disallow 'in' operator except in type predicates
	{
		files: [
			'**/*.ts',
			'.eslint-plugin-local/**/*.ts', // Explicitly include files under dot directories
		],
		ignores: [
			'packages/ide/src/bootstrap-node.ts',
			'build/lib/extensions.ts',
			'build/lib/test/render.test.ts',
			'packages/ide/extensions/debug-auto-launch/src/extension.ts',
			'packages/ide/extensions/emmet/src/updateImageSize.ts',
			'packages/ide/extensions/emmet/src/util.ts',
			'packages/ide/extensions/github-authentication/src/node/fetch.ts',
			'packages/ide/extensions/tunnel-forwarding/src/extension.ts',
			'packages/ide/extensions/typescript-language-features/src/utils/platform.ts',
			'packages/ide/extensions/typescript-language-features/web/src/webServer.ts',
			'packages/ide/src/vs/base/browser/broadcast.ts',
			'packages/ide/src/vs/base/browser/canIUse.ts',
			'packages/ide/src/vs/base/browser/dom.ts',
			'packages/ide/src/vs/base/browser/markdownRenderer.ts',
			'packages/ide/src/vs/base/browser/touch.ts',
			'packages/ide/src/vs/base/common/async.ts',
			'packages/ide/src/vs/base/common/desktopEnvironmentInfo.ts',
			'packages/ide/src/vs/base/common/objects.ts',
			'packages/ide/src/vs/base/common/observableInternal/logging/consoleObservableLogger.ts',
			'packages/ide/src/vs/base/common/observableInternal/logging/debugger/devToolsLogger.ts',
			'packages/ide/src/vs/base/test/common/snapshot.ts',
			'packages/ide/src/vs/base/test/common/timeTravelScheduler.ts',
			'packages/ide/src/vs/editor/browser/controller/editContext/native/debugEditContext.ts',
			'packages/ide/src/vs/editor/browser/gpu/gpuUtils.ts',
			'packages/ide/src/vs/editor/browser/gpu/taskQueue.ts',
			'packages/ide/src/vs/editor/browser/view.ts',
			'packages/ide/src/vs/editor/browser/widget/diffEditor/diffEditorWidget.ts',
			'packages/ide/src/vs/editor/browser/widget/diffEditor/utils.ts',
			'packages/ide/src/vs/editor/browser/widget/multiDiffEditor/multiDiffEditorWidgetImpl.ts',
			'packages/ide/src/vs/editor/common/config/editorOptions.ts',
			'packages/ide/src/vs/editor/contrib/dropOrPasteInto/browser/copyPasteContribution.ts',
			'packages/ide/src/vs/editor/contrib/dropOrPasteInto/browser/copyPasteController.ts',
			'packages/ide/src/vs/editor/contrib/dropOrPasteInto/browser/edit.ts',
			'packages/ide/src/vs/editor/contrib/inlineCompletions/browser/model/provideInlineCompletions.ts',
			'packages/ide/src/vs/editor/contrib/inlineCompletions/browser/view/ghostText/ghostTextView.ts',
			'packages/ide/src/vs/editor/contrib/inlineCompletions/browser/view/inlineEdits/inlineEditsViews/debugVisualization.ts',
			'packages/ide/src/vs/platform/accessibilitySignal/browser/accessibilitySignalService.ts',
			'packages/ide/src/vs/platform/configuration/common/configuration.ts',
			'packages/ide/src/vs/platform/configuration/common/configurationModels.ts',
			'packages/ide/src/vs/platform/contextkey/browser/contextKeyService.ts',
			'packages/ide/src/vs/platform/contextkey/test/common/scanner.test.ts',
			'packages/ide/src/vs/platform/dataChannel/browser/forwardingTelemetryService.ts',
			'packages/ide/src/vs/platform/hover/browser/hoverService.ts',
			'packages/ide/src/vs/platform/hover/browser/hoverWidget.ts',
			'packages/ide/src/vs/platform/instantiation/common/instantiationService.ts',
			'packages/ide/src/vs/platform/mcp/common/mcpManagementCli.ts',
			'packages/ide/src/vs/workbench/api/browser/mainThreadChatSessions.ts',
			'packages/ide/src/vs/workbench/api/browser/mainThreadDebugService.ts',
			'packages/ide/src/vs/workbench/api/browser/mainThreadTesting.ts',
			'packages/ide/src/vs/workbench/api/common/extHost.api.impl.ts',
			'packages/ide/src/vs/workbench/api/common/extHostChatAgents2.ts',
			'packages/ide/src/vs/workbench/api/common/extHostChatSessions.ts',
			'packages/ide/src/vs/workbench/api/common/extHostDebugService.ts',
			'packages/ide/src/vs/workbench/api/common/extHostNotebookKernels.ts',
			'packages/ide/src/vs/workbench/api/common/extHostQuickOpen.ts',
			'packages/ide/src/vs/workbench/api/common/extHostRequireInterceptor.ts',
			'packages/ide/src/vs/workbench/api/common/extHostTypeConverters.ts',
			'packages/ide/src/vs/workbench/api/common/extHostTypes.ts',
			'packages/ide/src/vs/workbench/api/node/loopbackServer.ts',
			'packages/ide/src/vs/workbench/api/node/proxyResolver.ts',
			'packages/ide/src/vs/workbench/api/test/common/extHostTypeConverters.test.ts',
			'packages/ide/src/vs/workbench/api/test/common/testRPCProtocol.ts',
			'packages/ide/src/vs/workbench/api/worker/extHostExtensionService.ts',
			'packages/ide/src/vs/workbench/browser/parts/paneCompositeBar.ts',
			'packages/ide/src/vs/workbench/browser/parts/titlebar/titlebarPart.ts',
			'packages/ide/src/vs/workbench/browser/workbench.ts',
			'packages/ide/src/vs/workbench/common/notifications.ts',
			'packages/ide/src/vs/workbench/contrib/accessibility/browser/accessibleView.ts',
			'packages/ide/src/vs/workbench/contrib/chat/browser/attachments/chatAttachmentResolveService.ts',
			'packages/ide/src/vs/workbench/contrib/chat/browser/widget/chatContentParts/chatAttachmentsContentPart.ts',
			'packages/ide/src/vs/workbench/contrib/chat/browser/widget/chatContentParts/chatConfirmationWidget.ts',
			'packages/ide/src/vs/workbench/contrib/chat/browser/widget/chatContentParts/chatElicitationContentPart.ts',
			'packages/ide/src/vs/workbench/contrib/chat/browser/widget/chatContentParts/chatReferencesContentPart.ts',
			'packages/ide/src/vs/workbench/contrib/chat/browser/widget/chatContentParts/chatTreeContentPart.ts',
			'packages/ide/src/vs/workbench/contrib/chat/browser/widget/chatContentParts/toolInvocationParts/abstractToolConfirmationSubPart.ts',
			'packages/ide/src/vs/workbench/contrib/chat/browser/chatEditing/chatEditingSession.ts',
			'packages/ide/src/vs/workbench/contrib/chat/browser/chatEditing/chatEditingSessionStorage.ts',
			'packages/ide/src/vs/workbench/contrib/chat/browser/widget/chatContentParts/chatInlineAnchorWidget.ts',
			'packages/ide/src/vs/workbench/contrib/chat/browser/accessibility/chatResponseAccessibleView.ts',
			'packages/ide/src/vs/workbench/contrib/chat/browser/widget/input/editor/chatInputCompletions.ts',
			'packages/ide/src/vs/workbench/contrib/chat/common/model/chatModel.ts',
			'packages/ide/src/vs/workbench/contrib/chat/test/common/promptSyntax/testUtils/mockFilesystem.test.ts',
			'packages/ide/src/vs/workbench/contrib/chat/test/common/promptSyntax/testUtils/mockFilesystem.ts',
			'packages/ide/src/vs/workbench/contrib/chat/test/common/tools/builtinTools/manageTodoListTool.test.ts',
			'packages/ide/src/vs/workbench/contrib/debug/browser/debugAdapterManager.ts',
			'packages/ide/src/vs/workbench/contrib/debug/browser/variablesView.ts',
			'packages/ide/src/vs/workbench/contrib/debug/browser/watchExpressionsView.ts',
			'packages/ide/src/vs/workbench/contrib/debug/common/debugModel.ts',
			'packages/ide/src/vs/workbench/contrib/debug/common/debugger.ts',
			'packages/ide/src/vs/workbench/contrib/debug/common/replAccessibilityAnnouncer.ts',
			'packages/ide/src/vs/workbench/contrib/editSessions/browser/editSessionsStorageService.ts',
			'packages/ide/src/vs/workbench/contrib/editTelemetry/browser/helpers/documentWithAnnotatedEdits.ts',
			'packages/ide/src/vs/workbench/contrib/extensions/common/extensionQuery.ts',
			'packages/ide/src/vs/workbench/contrib/interactive/browser/interactiveEditorInput.ts',
			'packages/ide/src/vs/workbench/contrib/issue/browser/issueFormService.ts',
			'packages/ide/src/vs/workbench/contrib/issue/browser/issueQuickAccess.ts',
			'packages/ide/src/vs/workbench/contrib/markers/browser/markersView.ts',
			'packages/ide/src/vs/workbench/contrib/mcp/browser/mcpElicitationService.ts',
			'packages/ide/src/vs/workbench/contrib/mcp/common/mcpLanguageModelToolContribution.ts',
			'packages/ide/src/vs/workbench/contrib/mcp/common/mcpResourceFilesystem.ts',
			'packages/ide/src/vs/workbench/contrib/mcp/common/mcpSamplingLog.ts',
			'packages/ide/src/vs/workbench/contrib/mcp/common/mcpServer.ts',
			'packages/ide/src/vs/workbench/contrib/mcp/common/mcpServerRequestHandler.ts',
			'packages/ide/src/vs/workbench/contrib/mcp/test/common/mcpRegistryTypes.ts',
			'packages/ide/src/vs/workbench/contrib/mcp/test/common/mcpServerRequestHandler.test.ts',
			'packages/ide/src/vs/workbench/contrib/notebook/browser/controller/cellOutputActions.ts',
			'packages/ide/src/vs/workbench/contrib/notebook/browser/controller/chat/notebook.chat.contribution.ts',
			'packages/ide/src/vs/workbench/contrib/notebook/browser/controller/coreActions.ts',
			'packages/ide/src/vs/workbench/contrib/notebook/browser/view/renderers/backLayerWebView.ts',
			'packages/ide/src/vs/workbench/contrib/notebook/browser/viewParts/notebookKernelView.ts',
			'packages/ide/src/vs/workbench/contrib/output/browser/outputView.ts',
			'packages/ide/src/vs/workbench/contrib/preferences/browser/settingsTree.ts',
			'packages/ide/src/vs/workbench/contrib/remoteTunnel/electron-browser/remoteTunnel.contribution.ts',
			'packages/ide/src/vs/workbench/contrib/testing/browser/explorerProjections/listProjection.ts',
			'packages/ide/src/vs/workbench/contrib/testing/browser/explorerProjections/treeProjection.ts',
			'packages/ide/src/vs/workbench/contrib/testing/browser/testCoverageBars.ts',
			'packages/ide/src/vs/workbench/contrib/testing/browser/testExplorerActions.ts',
			'packages/ide/src/vs/workbench/contrib/testing/browser/testingOutputPeek.ts',
			'packages/ide/src/vs/workbench/contrib/testing/browser/testingProgressUiService.ts',
			'packages/ide/src/vs/workbench/contrib/testing/browser/testResultsView/testResultsTree.ts',
			'packages/ide/src/vs/workbench/contrib/testing/common/testCoverageService.ts',
			'packages/ide/src/vs/workbench/contrib/testing/common/testResultService.ts',
			'packages/ide/src/vs/workbench/contrib/testing/common/testingChatAgentTool.ts',
			'packages/ide/src/vs/workbench/contrib/testing/test/browser/testObjectTree.ts',
			'packages/ide/src/vs/workbench/contrib/themes/browser/themes.contribution.ts',
			'packages/ide/src/vs/workbench/contrib/welcomeGettingStarted/browser/gettingStarted.contribution.ts',
			'packages/ide/src/vs/workbench/services/environment/electron-browser/environmentService.ts',
			'packages/ide/src/vs/workbench/services/keybinding/common/keybindingIO.ts',
			'packages/ide/src/vs/workbench/services/preferences/common/preferencesValidation.ts',
			'packages/ide/src/vs/workbench/services/remote/common/tunnelModel.ts',
			'packages/ide/src/vs/workbench/services/search/common/textSearchManager.ts',
			'packages/ide/src/vs/workbench/test/browser/workbenchTestServices.ts',
			'packages/ide/src/vs/platform/agentHost/common/state/protocol/**',
			'packages/ide/test/automation/src/playwrightDriver.ts',
			'.eslint-plugin-local/**/*',
		],
		rules: {
			'local/code-no-in-operator': 'warn',
		}
	},
	// Guard the agent host protocol `_meta` bag: no untyped field access or casts.
	{
		files: [
			'packages/ide/src/vs/platform/agentHost/**/*.ts',
			'packages/ide/src/vs/workbench/contrib/chat/browser/agentSessions/**/*.ts',
			'packages/ide/src/vs/workbench/services/agentHost/**/*.ts',
			'packages/ide/src/vs/workbench/contrib/sessions/**/*.ts',
			'packages/ide/src/vs/workbench/contrib/sessionChanges/**/*.ts',
			'packages/ide/src/vs/workbench/services/sessions/**/*.ts',
			'packages/ide/src/vs/workbench/browser/parts/sessions/**/*.ts',
		],
		ignores: [
			// Tests assert on the raw `_meta` wire shape on purpose (verifying
			// producers); routing them through readers would weaken them.
			'**/test/**',
			'**/*.test.ts',
			'**/*.integrationTest.ts',
			// This directory is the validation boundary for typed metadata
			// readers. Callers elsewhere must consume those readers.
			'packages/ide/src/vs/platform/agentHost/common/meta/**',
			// Copilot SDK metadata is already typed and is not an AHP `_meta`
			// bag. Keep its access isolated in one adapter.
			'packages/ide/src/vs/platform/agentHost/node/copilot/copilotSdkMeta.ts',
			// Codex's own generated app-server protocol (not AHP `_meta`).
			'packages/ide/src/vs/platform/agentHost/node/codex/protocol/**',
		],
		rules: {
			'local/code-no-untyped-meta-access': 'warn',
		}
	},
	// Strict no explicit `any`
	{
		files: [
			// Extensions
			'packages/ide/extensions/git/src/**/*.ts',
			'packages/ide/extensions/git-base/src/**/*.ts',
			'packages/ide/extensions/github/src/**/*.ts',
			// vscode
			'packages/ide/src/**/*.ts',
		],
		ignores: [
			// Extensions
			'packages/ide/extensions/git/src/commands.ts',
			'packages/ide/extensions/git/src/decorators.ts',
			'packages/ide/extensions/git/src/git.ts',
			'packages/ide/extensions/git/src/util.ts',
			'packages/ide/extensions/git-base/src/decorators.ts',
			'packages/ide/extensions/github/src/util.ts',
			// vscode d.ts
			'packages/ide/src/vs/amdX.ts',
			'packages/ide/src/vs/monaco.d.ts',
			'packages/ide/src/vscode-dts/**',
			// Base
			'packages/ide/src/vs/base/browser/dom.ts',
			'packages/ide/src/vs/base/browser/mouseEvent.ts',
			'packages/ide/src/vs/base/node/processes.ts',
			'packages/ide/src/vs/base/common/arrays.ts',
			'packages/ide/src/vs/base/common/async.ts',
			'packages/ide/src/vs/base/common/console.ts',
			'packages/ide/src/vs/base/common/decorators.ts',
			'packages/ide/src/vs/base/common/errorMessage.ts',
			'packages/ide/src/vs/base/common/errors.ts',
			'packages/ide/src/vs/base/common/event.ts',
			'packages/ide/src/vs/base/common/hotReload.ts',
			'packages/ide/src/vs/base/common/hotReloadHelpers.ts',
			'packages/ide/src/vs/base/common/json.ts',
			'packages/ide/src/vs/base/common/jsonSchema.ts',
			'packages/ide/src/vs/base/common/lifecycle.ts',
			'packages/ide/src/vs/base/common/map.ts',
			'packages/ide/src/vs/base/common/marshalling.ts',
			'packages/ide/src/vs/base/common/objects.ts',
			'packages/ide/src/vs/base/common/performance.ts',
			'packages/ide/src/vs/base/common/platform.ts',
			'packages/ide/src/vs/base/common/processes.ts',
			'packages/ide/src/vs/base/common/types.ts',
			'packages/ide/src/vs/base/common/uriIpc.ts',
			'packages/ide/src/vs/base/common/verifier.ts',
			'packages/ide/src/vs/base/common/observableInternal/base.ts',
			'packages/ide/src/vs/base/common/observableInternal/changeTracker.ts',
			'packages/ide/src/vs/base/common/observableInternal/set.ts',
			'packages/ide/src/vs/base/common/observableInternal/transaction.ts',
			'packages/ide/src/vs/base/common/worker/webWorkerBootstrap.ts',
			'packages/ide/src/vs/base/test/common/mock.ts',
			'packages/ide/src/vs/base/test/common/snapshot.ts',
			'packages/ide/src/vs/base/test/common/timeTravelScheduler.ts',
			'packages/ide/src/vs/base/test/common/troubleshooting.ts',
			'packages/ide/src/vs/base/test/common/utils.ts',
			'packages/ide/src/vs/base/browser/ui/breadcrumbs/breadcrumbsWidget.ts',
			'packages/ide/src/vs/base/browser/ui/grid/grid.ts',
			'packages/ide/src/vs/base/browser/ui/grid/gridview.ts',
			'packages/ide/src/vs/base/browser/ui/list/listPaging.ts',
			'packages/ide/src/vs/base/browser/ui/list/listView.ts',
			'packages/ide/src/vs/base/browser/ui/list/listWidget.ts',
			'packages/ide/src/vs/base/browser/ui/list/rowCache.ts',
			'packages/ide/src/vs/base/browser/ui/sash/sash.ts',
			'packages/ide/src/vs/base/browser/ui/table/tableWidget.ts',
			'packages/ide/src/vs/base/parts/ipc/common/ipc.net.ts',
			'packages/ide/src/vs/base/parts/ipc/common/ipc.ts',
			'packages/ide/src/vs/base/parts/ipc/electron-main/ipcMain.ts',
			'packages/ide/src/vs/base/parts/ipc/node/ipc.cp.ts',
			'packages/ide/src/vs/base/common/observableInternal/experimental/reducer.ts',
			'packages/ide/src/vs/base/common/observableInternal/experimental/utils.ts',
			'packages/ide/src/vs/base/common/observableInternal/logging/consoleObservableLogger.ts',
			'packages/ide/src/vs/base/common/observableInternal/logging/debugGetDependencyGraph.ts',
			'packages/ide/src/vs/base/common/observableInternal/logging/logging.ts',
			'packages/ide/src/vs/base/common/observableInternal/observables/baseObservable.ts',
			'packages/ide/src/vs/base/common/observableInternal/observables/derived.ts',
			'packages/ide/src/vs/base/common/observableInternal/observables/derivedImpl.ts',
			'packages/ide/src/vs/base/common/observableInternal/observables/observableFromEvent.ts',
			'packages/ide/src/vs/base/common/observableInternal/observables/observableSignalFromEvent.ts',
			'packages/ide/src/vs/base/common/observableInternal/reactions/autorunImpl.ts',
			'packages/ide/src/vs/base/common/observableInternal/utils/utils.ts',
			'packages/ide/src/vs/base/common/observableInternal/utils/utilsCancellation.ts',
			'packages/ide/src/vs/base/parts/ipc/test/node/testService.ts',
			'packages/ide/src/vs/base/common/observableInternal/logging/debugger/debuggerRpc.ts',
			'packages/ide/src/vs/base/common/observableInternal/logging/debugger/devToolsLogger.ts',
			'packages/ide/src/vs/base/common/observableInternal/logging/debugger/rpc.ts',
			'packages/ide/src/vs/base/test/browser/ui/grid/util.ts',
			// Platform
			'packages/ide/src/vs/platform/commands/common/commands.ts',
			'packages/ide/src/vs/platform/contextkey/browser/contextKeyService.ts',
			'packages/ide/src/vs/platform/contextkey/common/contextkey.ts',
			'packages/ide/src/vs/platform/contextview/browser/contextView.ts',
			'packages/ide/src/vs/platform/debug/common/extensionHostDebugIpc.ts',
			'packages/ide/src/vs/platform/debug/electron-main/extensionHostDebugIpc.ts',
			'packages/ide/src/vs/platform/diagnostics/common/diagnostics.ts',
			'packages/ide/src/vs/platform/download/common/downloadIpc.ts',
			'packages/ide/src/vs/platform/extensions/common/extensions.ts',
			'packages/ide/src/vs/platform/instantiation/common/descriptors.ts',
			'packages/ide/src/vs/platform/instantiation/common/extensions.ts',
			'packages/ide/src/vs/platform/instantiation/common/instantiation.ts',
			'packages/ide/src/vs/platform/instantiation/common/instantiationService.ts',
			'packages/ide/src/vs/platform/instantiation/common/serviceCollection.ts',
			'packages/ide/src/vs/platform/keybinding/common/keybinding.ts',
			'packages/ide/src/vs/platform/keybinding/common/keybindingResolver.ts',
			'packages/ide/src/vs/platform/keybinding/common/keybindingsRegistry.ts',
			'packages/ide/src/vs/platform/keybinding/common/resolvedKeybindingItem.ts',
			'packages/ide/src/vs/platform/languagePacks/node/languagePacks.ts',
			'packages/ide/src/vs/platform/list/browser/listService.ts',
			'packages/ide/src/vs/platform/log/browser/log.ts',
			'packages/ide/src/vs/platform/log/common/log.ts',
			'packages/ide/src/vs/platform/log/common/logIpc.ts',
			'packages/ide/src/vs/platform/log/electron-main/logIpc.ts',
			'packages/ide/src/vs/platform/meteredConnection/electron-main/meteredConnectionChannel.ts',
			'packages/ide/src/vs/platform/observable/common/wrapInHotClass.ts',
			'packages/ide/src/vs/platform/observable/common/wrapInReloadableClass.ts',
			'packages/ide/src/vs/platform/policy/common/policyIpc.ts',
			'packages/ide/src/vs/platform/profiling/common/profilingTelemetrySpec.ts',
			'packages/ide/src/vs/platform/quickinput/browser/quickInputActions.ts',
			'packages/ide/src/vs/platform/quickinput/common/quickInput.ts',
			'packages/ide/src/vs/platform/registry/common/platform.ts',
			'packages/ide/src/vs/platform/remote/browser/browserSocketFactory.ts',
			'packages/ide/src/vs/platform/remote/browser/remoteAuthorityResolverService.ts',
			'packages/ide/src/vs/platform/remote/common/remoteAgentConnection.ts',
			'packages/ide/src/vs/platform/remote/common/remoteAuthorityResolver.ts',
			'packages/ide/src/vs/platform/remote/electron-browser/electronRemoteResourceLoader.ts',
			'packages/ide/src/vs/platform/remote/electron-browser/remoteAuthorityResolverService.ts',
			'packages/ide/src/vs/platform/remoteTunnel/node/remoteTunnelService.ts',
			'packages/ide/src/vs/platform/request/common/request.ts',
			'packages/ide/src/vs/platform/request/common/requestIpc.ts',
			'packages/ide/src/vs/platform/request/electron-utility/requestService.ts',
			'packages/ide/src/vs/platform/request/node/proxy.ts',
			'packages/ide/src/vs/platform/telemetry/browser/errorTelemetry.ts',
			'packages/ide/src/vs/platform/telemetry/common/errorTelemetry.ts',
			'packages/ide/src/vs/platform/telemetry/common/remoteTelemetryChannel.ts',
			'packages/ide/src/vs/platform/telemetry/node/errorTelemetry.ts',
			'packages/ide/src/vs/platform/theme/common/iconRegistry.ts',
			'packages/ide/src/vs/platform/theme/common/tokenClassificationRegistry.ts',
			'packages/ide/src/vs/platform/update/common/updateIpc.ts',
			'packages/ide/src/vs/platform/update/electron-main/updateService.snap.ts',
			'packages/ide/src/vs/platform/url/common/urlIpc.ts',
			'packages/ide/src/vs/platform/userDataProfile/common/userDataProfileIpc.ts',
			'packages/ide/src/vs/platform/userDataProfile/electron-main/userDataProfileStorageIpc.ts',
			'packages/ide/src/vs/platform/userDataSync/common/abstractSynchronizer.ts',
			'packages/ide/src/vs/platform/userDataSync/common/extensionsMerge.ts',
			'packages/ide/src/vs/platform/userDataSync/common/extensionsSync.ts',
			'packages/ide/src/vs/platform/userDataSync/common/globalStateMerge.ts',
			'packages/ide/src/vs/platform/userDataSync/common/globalStateSync.ts',
			'packages/ide/src/vs/platform/userDataSync/common/settingsMerge.ts',
			'packages/ide/src/vs/platform/userDataSync/common/settingsSync.ts',
			'packages/ide/src/vs/platform/userDataSync/common/userDataSync.ts',
			'packages/ide/src/vs/platform/userDataSync/common/userDataSyncIpc.ts',
			'packages/ide/src/vs/platform/userDataSync/common/userDataSyncServiceIpc.ts',
			'packages/ide/src/vs/platform/webview/common/webviewManagerService.ts',
			'packages/ide/src/vs/platform/instantiation/test/common/instantiationServiceMock.ts',
			'packages/ide/src/vs/platform/keybinding/test/common/mockKeybindingService.ts',
			// Editor
			'packages/ide/src/vs/editor/standalone/browser/standaloneEditor.ts',
			'packages/ide/src/vs/editor/standalone/browser/standaloneLanguages.ts',
			'packages/ide/src/vs/editor/standalone/browser/standaloneServices.ts',
			'packages/ide/src/vs/editor/test/browser/testCodeEditor.ts',
			'packages/ide/src/vs/editor/test/common/testTextModel.ts',
			'packages/ide/src/vs/editor/contrib/bracketMatching/browser/bracketMatching.ts',
			'packages/ide/src/vs/editor/contrib/codeAction/browser/codeAction.ts',
			'packages/ide/src/vs/editor/contrib/codeAction/browser/codeActionCommands.ts',
			'packages/ide/src/vs/editor/contrib/codeAction/common/types.ts',
			'packages/ide/src/vs/editor/contrib/colorPicker/browser/colorDetector.ts',
			'packages/ide/src/vs/editor/contrib/diffEditorBreadcrumbs/browser/contribution.ts',
			'packages/ide/src/vs/editor/contrib/dropOrPasteInto/browser/dropIntoEditorContribution.ts',
			'packages/ide/src/vs/editor/contrib/find/browser/findController.ts',
			'packages/ide/src/vs/editor/contrib/find/browser/findModel.ts',
			'packages/ide/src/vs/editor/contrib/gotoSymbol/browser/goToCommands.ts',
			'packages/ide/src/vs/editor/contrib/gotoSymbol/browser/symbolNavigation.ts',
			'packages/ide/src/vs/editor/contrib/hover/browser/hoverActions.ts',
			'packages/ide/src/vs/editor/contrib/inlineCompletions/browser/structuredLogger.ts',
			'packages/ide/src/vs/editor/contrib/inlineCompletions/browser/utils.ts',
			'packages/ide/src/vs/editor/contrib/smartSelect/browser/smartSelect.ts',
			'packages/ide/src/vs/editor/contrib/stickyScroll/browser/stickyScrollModelProvider.ts',
			'packages/ide/src/vs/editor/contrib/unicodeHighlighter/browser/unicodeHighlighter.ts',
			'packages/ide/src/vs/editor/contrib/wordHighlighter/browser/wordHighlighter.ts',
			'packages/ide/src/vs/editor/standalone/common/monarch/monarchCommon.ts',
			'packages/ide/src/vs/editor/standalone/common/monarch/monarchCompile.ts',
			'packages/ide/src/vs/editor/standalone/common/monarch/monarchLexer.ts',
			'packages/ide/src/vs/editor/standalone/common/monarch/monarchTypes.ts',
			'packages/ide/src/vs/editor/contrib/inlineCompletions/browser/controller/commands.ts',
			'packages/ide/src/vs/editor/contrib/inlineCompletions/browser/model/inlineCompletionsModel.ts',
			'packages/ide/src/vs/editor/contrib/inlineCompletions/browser/model/typingSpeed.ts',
			'packages/ide/src/vs/editor/contrib/inlineCompletions/test/browser/utils.ts',
			'packages/ide/src/vs/editor/contrib/inlineCompletions/browser/view/ghostText/ghostTextView.ts',
			'packages/ide/src/vs/editor/contrib/inlineCompletions/browser/view/inlineEdits/components/gutterIndicatorView.ts',
			'packages/ide/src/vs/editor/contrib/inlineCompletions/browser/view/inlineEdits/inlineEditsViews/debugVisualization.ts',
			'packages/ide/src/vs/editor/contrib/inlineCompletions/browser/view/inlineEdits/utils/utils.ts',
			// Workbench
			'packages/ide/src/vs/workbench/api/browser/mainThreadChatSessions.ts',
			'packages/ide/src/vs/workbench/api/common/extHost.api.impl.ts',
			'packages/ide/src/vs/workbench/api/common/extHost.protocol.ts',
			'packages/ide/src/vs/workbench/api/common/extHostChatSessions.ts',
			'packages/ide/src/vs/workbench/api/common/extHostCodeInsets.ts',
			'packages/ide/src/vs/workbench/api/common/extHostCommands.ts',
			'packages/ide/src/vs/workbench/api/common/extHostConsoleForwarder.ts',
			'packages/ide/src/vs/workbench/api/common/extHostDataChannels.ts',
			'packages/ide/src/vs/workbench/api/common/extHostDebugService.ts',
			'packages/ide/src/vs/workbench/api/common/extHostExtensionActivator.ts',
			'packages/ide/src/vs/workbench/api/common/extHostExtensionService.ts',
			'packages/ide/src/vs/workbench/api/common/extHostFileSystemConsumer.ts',
			'packages/ide/src/vs/workbench/api/common/extHostFileSystemEventService.ts',
			'packages/ide/src/vs/workbench/api/common/extHostLanguageFeatures.ts',
			'packages/ide/src/vs/workbench/api/common/extHostLanguageModelTools.ts',
			'packages/ide/src/vs/workbench/api/common/extHostMcp.ts',
			'packages/ide/src/vs/workbench/api/common/extHostMemento.ts',
			'packages/ide/src/vs/workbench/api/common/extHostMessageService.ts',
			'packages/ide/src/vs/workbench/api/common/extHostNotebookDocument.ts',
			'packages/ide/src/vs/workbench/api/common/extHostNotebookDocumentSaveParticipant.ts',
			'packages/ide/src/vs/workbench/api/common/extHostRequireInterceptor.ts',
			'packages/ide/src/vs/workbench/api/common/extHostRpcService.ts',
			'packages/ide/src/vs/workbench/api/common/extHostSCM.ts',
			'packages/ide/src/vs/workbench/api/common/extHostSearch.ts',
			'packages/ide/src/vs/workbench/api/common/extHostStatusBar.ts',
			'packages/ide/src/vs/workbench/api/common/extHostStoragePaths.ts',
			'packages/ide/src/vs/workbench/api/common/extHostTelemetry.ts',
			'packages/ide/src/vs/workbench/api/common/extHostTesting.ts',
			'packages/ide/src/vs/workbench/api/common/extHostTextEditor.ts',
			'packages/ide/src/vs/workbench/api/common/extHostTimeline.ts',
			'packages/ide/src/vs/workbench/api/common/extHostTreeViews.ts',
			'packages/ide/src/vs/workbench/api/common/extHostTypeConverters.ts',
			'packages/ide/src/vs/workbench/api/common/extHostTypes.ts',
			'packages/ide/src/vs/workbench/api/common/extHostTypes/es5ClassCompat.ts',
			'packages/ide/src/vs/workbench/api/common/extHostTypes/location.ts',
			'packages/ide/src/vs/workbench/api/common/extHostWebview.ts',
			'packages/ide/src/vs/workbench/api/common/extHostWebviewMessaging.ts',
			'packages/ide/src/vs/workbench/api/common/extHostWebviewPanels.ts',
			'packages/ide/src/vs/workbench/api/common/extHostWebviewView.ts',
			'packages/ide/src/vs/workbench/api/common/extHostWorkspace.ts',
			'packages/ide/src/vs/workbench/api/common/extensionHostMain.ts',
			'packages/ide/src/vs/workbench/api/node/extHostAuthentication.ts',
			'packages/ide/src/vs/workbench/api/node/extHostCLIServer.ts',
			'packages/ide/src/vs/workbench/api/node/extHostConsoleForwarder.ts',
			'packages/ide/src/vs/workbench/api/node/extHostDownloadService.ts',
			'packages/ide/src/vs/workbench/api/node/extHostExtensionService.ts',
			'packages/ide/src/vs/workbench/api/node/extHostMcpNode.ts',
			'packages/ide/src/vs/workbench/api/node/extensionHostProcess.ts',
			'packages/ide/src/vs/workbench/api/node/proxyResolver.ts',
			'packages/ide/src/vs/workbench/api/test/common/testRPCProtocol.ts',
			'packages/ide/src/vs/workbench/api/worker/extHostConsoleForwarder.ts',
			'packages/ide/src/vs/workbench/api/worker/extHostExtensionService.ts',
			'packages/ide/src/vs/workbench/api/worker/extensionHostWorker.ts',
			'packages/ide/src/vs/workbench/contrib/accessibility/browser/accessibilityConfiguration.ts',
			'packages/ide/src/vs/workbench/contrib/accessibilitySignals/browser/commands.ts',
			'packages/ide/src/vs/workbench/contrib/authentication/browser/actions/manageTrustedMcpServersForAccountAction.ts',
			'packages/ide/src/vs/workbench/contrib/bulkEdit/browser/bulkTextEdits.ts',
			'packages/ide/src/vs/workbench/contrib/bulkEdit/browser/preview/bulkEditPane.ts',
			'packages/ide/src/vs/workbench/contrib/bulkEdit/browser/preview/bulkEditPreview.ts',
			'packages/ide/src/vs/workbench/contrib/codeEditor/browser/inspectEditorTokens/inspectEditorTokens.ts',
			'packages/ide/src/vs/workbench/contrib/codeEditor/browser/outline/documentSymbolsOutline.ts',
			'packages/ide/src/vs/workbench/contrib/codeEditor/electron-browser/selectionClipboard.ts',
			'packages/ide/src/vs/workbench/contrib/commands/common/commands.contribution.ts',
			'packages/ide/src/vs/workbench/contrib/comments/browser/commentsTreeViewer.ts',
			'packages/ide/src/vs/workbench/contrib/comments/browser/commentsView.ts',
			'packages/ide/src/vs/workbench/contrib/comments/browser/reactionsAction.ts',
			'packages/ide/src/vs/workbench/contrib/customEditor/browser/customEditorInputFactory.ts',
			'packages/ide/src/vs/workbench/contrib/customEditor/browser/customEditors.ts',
			'packages/ide/src/vs/workbench/contrib/customEditor/common/customEditor.ts',
			'packages/ide/src/vs/workbench/contrib/debug/browser/debugActionViewItems.ts',
			'packages/ide/src/vs/workbench/contrib/debug/browser/debugAdapterManager.ts',
			'packages/ide/src/vs/workbench/contrib/debug/browser/debugCommands.ts',
			'packages/ide/src/vs/workbench/contrib/debug/browser/debugConfigurationManager.ts',
			'packages/ide/src/vs/workbench/contrib/debug/browser/debugEditorActions.ts',
			'packages/ide/src/vs/workbench/contrib/debug/browser/debugEditorContribution.ts',
			'packages/ide/src/vs/workbench/contrib/debug/browser/debugHover.ts',
			'packages/ide/src/vs/workbench/contrib/debug/browser/debugService.ts',
			'packages/ide/src/vs/workbench/contrib/debug/browser/debugSession.ts',
			'packages/ide/src/vs/workbench/contrib/debug/browser/rawDebugSession.ts',
			'packages/ide/src/vs/workbench/contrib/debug/browser/repl.ts',
			'packages/ide/src/vs/workbench/contrib/debug/browser/replViewer.ts',
			'packages/ide/src/vs/workbench/contrib/debug/browser/variablesView.ts',
			'packages/ide/src/vs/workbench/contrib/debug/browser/watchExpressionsView.ts',
			'packages/ide/src/vs/workbench/contrib/debug/common/abstractDebugAdapter.ts',
			'packages/ide/src/vs/workbench/contrib/debug/common/debugger.ts',
			'packages/ide/src/vs/workbench/contrib/debug/common/replModel.ts',
			'packages/ide/src/vs/workbench/contrib/debug/test/common/mockDebug.ts',
			'packages/ide/src/vs/workbench/contrib/editSessions/common/workspaceStateSync.ts',
			'packages/ide/src/vs/workbench/contrib/editTelemetry/browser/helpers/documentWithAnnotatedEdits.ts',
			'packages/ide/src/vs/workbench/contrib/editTelemetry/browser/helpers/utils.ts',
			'packages/ide/src/vs/workbench/contrib/editTelemetry/browser/telemetry/arcTelemetrySender.ts',
			'packages/ide/src/vs/workbench/contrib/extensions/browser/extensionEditor.ts',
			'packages/ide/src/vs/workbench/contrib/extensions/browser/extensionRecommendationNotificationService.ts',
			'packages/ide/src/vs/workbench/contrib/extensions/browser/extensions.contribution.ts',
			'packages/ide/src/vs/workbench/contrib/extensions/browser/extensionsActions.ts',
			'packages/ide/src/vs/workbench/contrib/extensions/browser/extensionsActivationProgress.ts',
			'packages/ide/src/vs/workbench/contrib/extensions/browser/extensionsViewer.ts',
			'packages/ide/src/vs/workbench/contrib/extensions/browser/extensionsViews.ts',
			'packages/ide/src/vs/workbench/contrib/extensions/browser/extensionsWorkbenchService.ts',
			'packages/ide/src/vs/workbench/contrib/extensions/common/extensions.ts',
			'packages/ide/src/vs/workbench/contrib/extensions/electron-browser/runtimeExtensionsEditor.ts',
			'packages/ide/src/vs/workbench/contrib/inlineChat/browser/inlineChatActions.ts',
			'packages/ide/src/vs/workbench/contrib/inlineChat/browser/inlineChatController.ts',
			'packages/ide/src/vs/workbench/contrib/inlineChat/browser/inlineChatStrategies.ts',
			'packages/ide/src/vs/workbench/contrib/markdown/browser/markdownDocumentRenderer.ts',
			'packages/ide/src/vs/workbench/contrib/markers/browser/markers.contribution.ts',
			'packages/ide/src/vs/workbench/contrib/markers/browser/markersView.ts',
			'packages/ide/src/vs/workbench/contrib/mergeEditor/browser/commands/commands.ts',
			'packages/ide/src/vs/workbench/contrib/mergeEditor/browser/utils.ts',
			'packages/ide/src/vs/workbench/contrib/mergeEditor/browser/view/editorGutter.ts',
			'packages/ide/src/vs/workbench/contrib/mergeEditor/browser/view/mergeEditor.ts',
			'packages/ide/src/vs/workbench/contrib/notebook/browser/contrib/clipboard/notebookClipboard.ts',
			'packages/ide/src/vs/workbench/contrib/notebook/browser/contrib/find/notebookFind.ts',
			'packages/ide/src/vs/workbench/contrib/notebook/browser/contrib/layout/layoutActions.ts',
			'packages/ide/src/vs/workbench/contrib/notebook/browser/contrib/profile/notebookProfile.ts',
			'packages/ide/src/vs/workbench/contrib/notebook/browser/contrib/troubleshoot/layout.ts',
			'packages/ide/src/vs/workbench/contrib/notebook/browser/controller/chat/cellChatActions.ts',
			'packages/ide/src/vs/workbench/contrib/notebook/browser/controller/coreActions.ts',
			'packages/ide/src/vs/workbench/contrib/notebook/browser/controller/editActions.ts',
			'packages/ide/src/vs/workbench/contrib/notebook/browser/controller/notebookIndentationActions.ts',
			'packages/ide/src/vs/workbench/contrib/notebook/browser/controller/sectionActions.ts',
			'packages/ide/src/vs/workbench/contrib/notebook/browser/diff/diffComponents.ts',
			'packages/ide/src/vs/workbench/contrib/notebook/browser/diff/inlineDiff/notebookDeletedCellDecorator.ts',
			'packages/ide/src/vs/workbench/contrib/notebook/browser/notebookBrowser.ts',
			'packages/ide/src/vs/workbench/contrib/notebook/browser/outputEditor/notebookOutputEditor.ts',
			'packages/ide/src/vs/workbench/contrib/notebook/browser/services/notebookEditorServiceImpl.ts',
			'packages/ide/src/vs/workbench/contrib/notebook/browser/view/notebookCellList.ts',
			'packages/ide/src/vs/workbench/contrib/notebook/browser/view/renderers/backLayerWebView.ts',
			'packages/ide/src/vs/workbench/contrib/notebook/browser/view/renderers/webviewMessages.ts',
			'packages/ide/src/vs/workbench/contrib/notebook/browser/view/renderers/webviewPreloads.ts',
			'packages/ide/src/vs/workbench/contrib/notebook/browser/viewModel/markupCellViewModel.ts',
			'packages/ide/src/vs/workbench/contrib/notebook/browser/viewParts/notebookEditorStickyScroll.ts',
			'packages/ide/src/vs/workbench/contrib/notebook/browser/viewParts/notebookHorizontalTracker.ts',
			'packages/ide/src/vs/workbench/contrib/notebook/browser/viewParts/notebookKernelQuickPickStrategy.ts',
			'packages/ide/src/vs/workbench/contrib/notebook/common/model/notebookCellTextModel.ts',
			'packages/ide/src/vs/workbench/contrib/notebook/common/model/notebookMetadataTextModel.ts',
			'packages/ide/src/vs/workbench/contrib/notebook/common/model/notebookTextModel.ts',
			'packages/ide/src/vs/workbench/contrib/notebook/common/notebookCommon.ts',
			'packages/ide/src/vs/workbench/contrib/notebook/common/notebookEditorModelResolverServiceImpl.ts',
			'packages/ide/src/vs/workbench/contrib/notebook/test/browser/testNotebookEditor.ts',
			'packages/ide/src/vs/workbench/contrib/performance/electron-browser/startupProfiler.ts',
			'packages/ide/src/vs/workbench/contrib/preferences/browser/preferences.contribution.ts',
			'packages/ide/src/vs/workbench/contrib/preferences/browser/preferencesRenderers.ts',
			'packages/ide/src/vs/workbench/contrib/preferences/browser/settingsEditor2.ts',
			'packages/ide/src/vs/workbench/contrib/preferences/browser/settingsTree.ts',
			'packages/ide/src/vs/workbench/contrib/preferences/browser/settingsTreeModels.ts',
			'packages/ide/src/vs/workbench/contrib/remote/browser/tunnelView.ts',
			'packages/ide/src/vs/workbench/contrib/search/browser/AISearch/aiSearchModel.ts',
			'packages/ide/src/vs/workbench/contrib/search/browser/AISearch/aiSearchModelBase.ts',
			'packages/ide/src/vs/workbench/contrib/search/browser/notebookSearch/notebookSearchModel.ts',
			'packages/ide/src/vs/workbench/contrib/search/browser/notebookSearch/notebookSearchModelBase.ts',
			'packages/ide/src/vs/workbench/contrib/search/browser/notebookSearch/searchNotebookHelpers.ts',
			'packages/ide/src/vs/workbench/contrib/search/browser/replace.ts',
			'packages/ide/src/vs/workbench/contrib/search/browser/replaceService.ts',
			'packages/ide/src/vs/workbench/contrib/search/browser/searchActionsCopy.ts',
			'packages/ide/src/vs/workbench/contrib/search/browser/searchActionsBase.ts',
			'packages/ide/src/vs/workbench/contrib/search/browser/searchActionsFind.ts',
			'packages/ide/src/vs/workbench/contrib/search/browser/searchActionsNav.ts',
			'packages/ide/src/vs/workbench/contrib/search/browser/searchActionsRemoveReplace.ts',
			'packages/ide/src/vs/workbench/contrib/search/browser/searchActionsTextQuickAccess.ts',
			'packages/ide/src/vs/workbench/contrib/search/browser/searchActionsTopBar.ts',
			'packages/ide/src/vs/workbench/contrib/search/browser/searchMessage.ts',
			'packages/ide/src/vs/workbench/contrib/search/browser/searchResultsView.ts',
			'packages/ide/src/vs/workbench/contrib/search/browser/searchTreeModel/fileMatch.ts',
			'packages/ide/src/vs/workbench/contrib/search/browser/searchTreeModel/folderMatch.ts',
			'packages/ide/src/vs/workbench/contrib/search/browser/searchTreeModel/searchModel.ts',
			'packages/ide/src/vs/workbench/contrib/search/browser/searchTreeModel/searchResult.ts',
			'packages/ide/src/vs/workbench/contrib/search/browser/searchTreeModel/searchTreeCommon.ts',
			'packages/ide/src/vs/workbench/contrib/search/browser/searchTreeModel/textSearchHeading.ts',
			'packages/ide/src/vs/workbench/contrib/search/browser/searchView.ts',
			'packages/ide/src/vs/workbench/contrib/search/test/browser/mockSearchTree.ts',
			'packages/ide/src/vs/workbench/contrib/searchEditor/browser/searchEditor.contribution.ts',
			'packages/ide/src/vs/workbench/contrib/searchEditor/browser/searchEditorActions.ts',
			'packages/ide/src/vs/workbench/contrib/searchEditor/browser/searchEditorInput.ts',
			'packages/ide/src/vs/workbench/contrib/snippets/browser/commands/configureSnippets.ts',
			'packages/ide/src/vs/workbench/contrib/snippets/browser/commands/insertSnippet.ts',
			'packages/ide/src/vs/workbench/contrib/snippets/browser/snippetsService.ts',
			'packages/ide/src/vs/workbench/contrib/testing/common/storedValue.ts',
			'packages/ide/src/vs/workbench/contrib/testing/test/browser/testObjectTree.ts',
			'packages/ide/src/vs/workbench/contrib/typeHierarchy/browser/typeHierarchy.contribution.ts',
			'packages/ide/src/vs/workbench/contrib/typeHierarchy/common/typeHierarchy.ts',
			'packages/ide/src/vs/workbench/contrib/webview/browser/overlayWebview.ts',
			'packages/ide/src/vs/workbench/contrib/webview/browser/webview.ts',
			'packages/ide/src/vs/workbench/contrib/webview/browser/webviewElement.ts',
			'packages/ide/src/vs/workbench/contrib/webviewPanel/browser/webviewEditor.ts',
			'packages/ide/src/vs/workbench/contrib/webviewPanel/browser/webviewEditorInputSerializer.ts',
			'packages/ide/src/vs/workbench/contrib/webviewPanel/browser/webviewWorkbenchService.ts',
			'packages/ide/src/vs/workbench/contrib/welcomeGettingStarted/browser/gettingStartedService.ts',
			'packages/ide/src/vs/workbench/contrib/welcomeWalkthrough/browser/walkThroughPart.ts',
			'packages/ide/src/vs/workbench/services/authentication/common/authentication.ts',
			'packages/ide/src/vs/workbench/services/authentication/test/browser/authenticationQueryServiceMocks.ts',
			'packages/ide/src/vs/workbench/services/commands/common/commandService.ts',
			'packages/ide/src/vs/workbench/services/configurationResolver/common/configurationResolver.ts',
			'packages/ide/src/vs/workbench/services/configurationResolver/common/configurationResolverExpression.ts',
			'packages/ide/src/vs/workbench/services/extensions/common/extensionHostManager.ts',
			'packages/ide/src/vs/workbench/services/extensions/common/extensionsRegistry.ts',
			'packages/ide/src/vs/workbench/services/extensions/common/lazyPromise.ts',
			'packages/ide/src/vs/workbench/services/extensions/common/polyfillNestedWorker.protocol.ts',
			'packages/ide/src/vs/workbench/services/extensions/common/rpcProtocol.ts',
			'packages/ide/src/vs/workbench/services/extensions/worker/polyfillNestedWorker.ts',
			'packages/ide/src/vs/workbench/services/keybinding/browser/keybindingService.ts',
			'packages/ide/src/vs/workbench/services/keybinding/browser/keyboardLayoutService.ts',
			'packages/ide/src/vs/workbench/services/keybinding/common/keybindingEditing.ts',
			'packages/ide/src/vs/workbench/services/keybinding/common/keymapInfo.ts',
			'packages/ide/src/vs/workbench/services/language/common/languageService.ts',
			'packages/ide/src/vs/workbench/services/outline/browser/outline.ts',
			'packages/ide/src/vs/workbench/services/outline/browser/outlineService.ts',
			'packages/ide/src/vs/workbench/services/preferences/common/preferences.ts',
			'packages/ide/src/vs/workbench/services/preferences/common/preferencesModels.ts',
			'packages/ide/src/vs/workbench/services/preferences/common/preferencesValidation.ts',
			'packages/ide/src/vs/workbench/services/remote/common/tunnelModel.ts',
			'packages/ide/src/vs/workbench/services/search/common/replace.ts',
			'packages/ide/src/vs/workbench/services/search/common/search.ts',
			'packages/ide/src/vs/workbench/services/search/common/searchExtConversionTypes.ts',
			'packages/ide/src/vs/workbench/services/search/common/searchExtTypes.ts',
			'packages/ide/src/vs/workbench/services/search/node/fileSearch.ts',
			'packages/ide/src/vs/workbench/services/search/node/rawSearchService.ts',
			'packages/ide/src/vs/workbench/services/search/node/ripgrepTextSearchEngine.ts',
			'packages/ide/src/vs/workbench/services/textMate/common/TMGrammarFactory.ts',
			'packages/ide/src/vs/workbench/services/themes/browser/fileIconThemeData.ts',
			'packages/ide/src/vs/workbench/services/themes/browser/productIconThemeData.ts',
			'packages/ide/src/vs/workbench/services/themes/common/colorThemeData.ts',
			'packages/ide/src/vs/workbench/services/themes/common/plistParser.ts',
			'packages/ide/src/vs/workbench/services/themes/common/themeExtensionPoints.ts',
			'packages/ide/src/vs/workbench/services/themes/common/workbenchThemeService.ts',
			'packages/ide/src/vs/workbench/test/browser/workbenchTestServices.ts',
			'packages/ide/src/vs/workbench/test/common/workbenchTestServices.ts',
			'packages/ide/src/vs/workbench/test/electron-browser/workbenchTestServices.ts',
			// Tests
			'**/*.test.ts',
			'**/*.integrationTest.ts'
		],
		rules: {
			'@typescript-eslint/no-explicit-any': [
				'warn',
				{
					'fixToUnknown': false
				}
			]
		}
	},
	// Tests
	{
		files: [
			'**/*.test.ts'
		],
		rules: {
			'local/code-no-dangerous-type-assertions': 'off',
			'local/code-must-use-super-dispose': 'off',
			'local/code-no-test-only': 'error',
			'local/code-no-test-async-suite': 'warn',
			'local/code-no-nested-test': 'error',
			'local/code-must-use-result': [
				'warn',
				[
					{
						'message': 'Expression must be awaited',
						'functions': [
							'assertSnapshot',
							'assertHeap'
						]
					}
				]
			]
		}
	},
	// vscode tests specific rules
	{
		files: [
			'packages/ide/src/vs/**/*.test.ts'
		],
		rules: {
			'local/code-ensure-no-disposables-leak-in-test': [
				'warn',
				{
					// Files should (only) be removed from the list they adopt the leak detector
					'exclude': [
						'packages/ide/src/vs/workbench/services/userActivity/test/browser/domActivityTracker.test.ts',
					]
				}
			],
			'local/code-run-with-faked-timers-whole-test': 'warn',
			'local/code-no-timeout-polling-loop': [
				'warn',
				{
					// Files should (only) be removed from the list once they no longer poll
					'exclude': [
					]
				}
			]
		}
	},
	// git extension - ban non-type imports from git.d.ts (use git.constants for runtime values)
	{
		files: [
			'packages/ide/extensions/git/src/**/*.ts',
		],
		ignores: [
			'packages/ide/extensions/git/src/api/git.constants.ts',
		],
		rules: {
			'no-restricted-imports': 'off',
			'ts-eslint-js/no-restricted-imports': [
				'warn',
				{
					'patterns': [
						{
							'group': ['*/api/git'],
							'allowTypeImports': true,
							'message': 'Use \'import type\' for types from git.d.ts and import runtime const enum values from git.constants instead'
						},
					]
				}
			]
		}
	},
	// vscode API
	{
		files: [
			'**/vscode.d.ts',
			'**/vscode.proposed.*.d.ts'
		],
		rules: {
			'eslint-js/no-restricted-syntax': [
				'warn',
				{
					'selector': `TSArrayType > TSUnionType`,
					'message': 'Use Array<...> for arrays of union types.'
				},
			],
			'local/vscode-dts-create-func': 'warn',
			'local/vscode-dts-literal-or-types': 'warn',
			'local/vscode-dts-string-type-literals': 'warn',
			'local/vscode-dts-interface-naming': 'warn',
			'local/vscode-dts-cancellation': 'warn',
			'local/vscode-dts-use-export': 'warn',
			'local/vscode-dts-use-thenable': 'warn',
			'local/vscode-dts-vscode-in-comments': 'warn',
			'local/vscode-dts-provider-naming': [
				'warn',
				{
					'allowed': [
						'FileSystemProvider',
						'TreeDataProvider',
						'TestProvider',
						'CustomEditorProvider',
						'CustomReadonlyEditorProvider',
						'TerminalLinkProvider',
						'AuthenticationProvider',
						'NotebookContentProvider'
					]
				}
			],
			'local/vscode-dts-event-naming': [
				'warn',
				{
					'allowed': [
						'onCancellationRequested',
						'event'
					],
					'verbs': [
						'accept',
						'archive',
						'change',
						'close',
						'collapse',
						'create',
						'delete',
						'lock',
						'resume',
						'shutdown',
						'suspend',
						'unlock',
						'discover',
						'dispose',
						'drop',
						'edit',
						'end',
						'execute',
						'expand',
						'grant',
						'hide',
						'invalidate',
						'open',
						'override',
						'perform',
						'receive',
						'register',
						'remove',
						'rename',
						'reveal',
						'save',
						'send',
						'start',
						'terminate',
						'trigger',
						'unregister',
						'write',
						'commit'
					]
				}
			]
		}
	},
	// vscode.d.ts
	{
		files: [
			'**/vscode.d.ts'
		],
		rules: {
			'jsdoc-js/tag-lines': 'off',
			'jsdoc-js/valid-types': 'off',
			'jsdoc-js/no-multi-asterisks': [
				'warn',
				{
					'allowWhitespace': true
				}
			],
			'jsdoc-js/require-jsdoc': [
				'warn',
				{
					'enableFixer': false,
					'contexts': [
						'TSInterfaceDeclaration',
						'TSPropertySignature',
						'TSMethodSignature',
						'TSDeclareFunction',
						'ClassDeclaration',
						'MethodDefinition',
						'PropertyDeclaration',
						'TSEnumDeclaration',
						'TSEnumMember',
						'ExportNamedDeclaration'
					]
				}
			],
			'jsdoc-js/check-param-names': [
				'warn',
				{
					'enableFixer': false,
					'checkDestructured': false
				}
			],
			'jsdoc/require-returns': 'warn'
		}
	},
	// common/browser layer
	{
		files: [
			'packages/ide/src/**/{common,browser}/**/*.ts'
		],
		rules: {
			'local/code-amd-node-module': 'warn'
		}
	},
	// node/electron layer
	{
		files: [
			'packages/ide/src/*.ts',
			'packages/ide/src/**/{node,electron-main,electron-utility}/**/*.ts'
		],
		rules: {
			'no-restricted-globals': [
				'warn',
				'name',
				'length',
				'event',
				'closed',
				'external',
				'status',
				'origin',
				'orientation',
				'context',
				// Below are globals that are unsupported in ESM
				'__dirname',
				'__filename',
				'require'
			]
		}
	},
	// electron-main layer: prevent static imports of heavy node_modules
	// that would be synchronously loaded on startup
	{
		files: [
			'packages/ide/src/vs/code/electron-main/**/*.ts',
			'packages/ide/src/vs/code/node/**/*.ts',
			'packages/ide/src/vs/platform/*/electron-main/**/*.ts',
			'packages/ide/src/vs/platform/*/node/**/*.ts',
		],
		rules: {
			'local/code-no-static-node-module-import': [
				'error',
				// Files that run in separate processes, not on the electron-main startup path
				'packages/ide/src/vs/platform/agentHost/node/**/*.ts',
				'packages/ide/src/vs/platform/files/node/watcher/**/*.ts',
				'packages/ide/src/vs/platform/terminal/node/**/*.ts',
				// Files that use small, safe modules
				'packages/ide/src/vs/platform/environment/node/argv.ts',
			]
		}
	},
	// browser/electron-browser layer
	{
		files: [
			'packages/ide/src/**/{browser,electron-browser}/**/*.ts'
		],
		rules: {
			'local/code-no-global-document-listener': 'warn',
			'eslint-js/no-restricted-syntax': [
				'warn',
				{
					'selector': `NewExpression[callee.object.name='Intl']`,
					'message': 'Use safeIntl helper instead for safe and lazy use of potentially expensive Intl methods.'
				},
				{
					'selector': `BinaryExpression[operator='instanceof'][right.name='MouseEvent']`,
					'message': 'Use DOM.isMouseEvent() to support multi-window scenarios.'
				},
				{
					'selector': `BinaryExpression[operator='instanceof'][right.name=/^HTML\\w+/]`,
					'message': 'Use DOM.isHTMLElement() and related methods to support multi-window scenarios.'
				},
				{
					'selector': `BinaryExpression[operator='instanceof'][right.name=/^SVG\\w+/]`,
					'message': 'Use DOM.isSVGElement() and related methods to support multi-window scenarios.'
				},
				{
					'selector': `BinaryExpression[operator='instanceof'][right.name='KeyboardEvent']`,
					'message': 'Use DOM.isKeyboardEvent() to support multi-window scenarios.'
				},
				{
					'selector': `BinaryExpression[operator='instanceof'][right.name='PointerEvent']`,
					'message': 'Use DOM.isPointerEvent() to support multi-window scenarios.'
				},
				{
					'selector': `BinaryExpression[operator='instanceof'][right.name='DragEvent']`,
					'message': 'Use DOM.isDragEvent() to support multi-window scenarios.'
				},
				{
					'selector': `MemberExpression[object.name='document'][property.name='activeElement']`,
					'message': 'Use <targetWindow>.document.activeElement to support multi-window scenarios. Resolve targetWindow with DOM.getWindow(element) or DOM.getActiveWindow() or use the predefined mainWindow constant.'
				},
				{
					'selector': `MemberExpression[object.name='document'][property.name='contains']`,
					'message': 'Use <targetWindow>.document.contains to support multi-window scenarios. Resolve targetWindow with DOM.getWindow(element) or DOM.getActiveWindow() or use the predefined mainWindow constant.'
				},
				{
					'selector': `MemberExpression[object.name='document'][property.name='styleSheets']`,
					'message': 'Use <targetWindow>.document.styleSheets to support multi-window scenarios. Resolve targetWindow with DOM.getWindow(element) or DOM.getActiveWindow() or use the predefined mainWindow constant.'
				},
				{
					'selector': `MemberExpression[object.name='document'][property.name='fullscreenElement']`,
					'message': 'Use <targetWindow>.document.fullscreenElement to support multi-window scenarios. Resolve targetWindow with DOM.getWindow(element) or DOM.getActiveWindow() or use the predefined mainWindow constant.'
				},
				{
					'selector': `MemberExpression[object.name='document'][property.name='body']`,
					'message': 'Use <targetWindow>.document.body to support multi-window scenarios. Resolve targetWindow with DOM.getWindow(element) or DOM.getActiveWindow() or use the predefined mainWindow constant.'
				},
				{
					'selector': `MemberExpression[object.name='document'][property.name='addEventListener']`,
					'message': 'Use <targetWindow>.document.addEventListener to support multi-window scenarios. Resolve targetWindow with DOM.getWindow(element) or DOM.getActiveWindow() or use the predefined mainWindow constant.'
				},
				{
					'selector': `MemberExpression[object.name='document'][property.name='removeEventListener']`,
					'message': 'Use <targetWindow>.document.removeEventListener to support multi-window scenarios. Resolve targetWindow with DOM.getWindow(element) or DOM.getActiveWindow() or use the predefined mainWindow constant.'
				},
				{
					'selector': `MemberExpression[object.name='document'][property.name='hasFocus']`,
					'message': 'Use <targetWindow>.document.hasFocus to support multi-window scenarios. Resolve targetWindow with DOM.getWindow(element) or DOM.getActiveWindow() or use the predefined mainWindow constant.'
				},
				{
					'selector': `MemberExpression[object.name='document'][property.name='head']`,
					'message': 'Use <targetWindow>.document.head to support multi-window scenarios. Resolve targetWindow with DOM.getWindow(element) or DOM.getActiveWindow() or use the predefined mainWindow constant.'
				},
				{
					'selector': `MemberExpression[object.name='document'][property.name='exitFullscreen']`,
					'message': 'Use <targetWindow>.document.exitFullscreen to support multi-window scenarios. Resolve targetWindow with DOM.getWindow(element) or DOM.getActiveWindow() or use the predefined mainWindow constant.'
				},
				{
					'selector': `MemberExpression[object.name='document'][property.name='getElementById']`,
					'message': 'Use <targetWindow>.document.getElementById to support multi-window scenarios. Resolve targetWindow with DOM.getWindow(element) or DOM.getActiveWindow() or use the predefined mainWindow constant.'
				},
				{
					'selector': `MemberExpression[object.name='document'][property.name='getElementsByClassName']`,
					'message': 'Use <targetWindow>.document.getElementsByClassName to support multi-window scenarios. Resolve targetWindow with DOM.getWindow(element) or DOM.getActiveWindow() or use the predefined mainWindow constant.'
				},
				{
					'selector': `MemberExpression[object.name='document'][property.name='getElementsByName']`,
					'message': 'Use <targetWindow>.document.getElementsByName to support multi-window scenarios. Resolve targetWindow with DOM.getWindow(element) or DOM.getActiveWindow() or use the predefined mainWindow constant.'
				},
				{
					'selector': `MemberExpression[object.name='document'][property.name='getElementsByTagName']`,
					'message': 'Use <targetWindow>.document.getElementsByTagName to support multi-window scenarios. Resolve targetWindow with DOM.getWindow(element) or DOM.getActiveWindow() or use the predefined mainWindow constant.'
				},
				{
					'selector': `MemberExpression[object.name='document'][property.name='getElementsByTagNameNS']`,
					'message': 'Use <targetWindow>.document.getElementsByTagNameNS to support multi-window scenarios. Resolve targetWindow with DOM.getWindow(element) or DOM.getActiveWindow() or use the predefined mainWindow constant.'
				},
				{
					'selector': `MemberExpression[object.name='document'][property.name='getSelection']`,
					'message': 'Use <targetWindow>.document.getSelection to support multi-window scenarios. Resolve targetWindow with DOM.getWindow(element) or DOM.getActiveWindow() or use the predefined mainWindow constant.'
				},
				{
					'selector': `MemberExpression[object.name='document'][property.name='open']`,
					'message': 'Use <targetWindow>.document.open to support multi-window scenarios. Resolve targetWindow with DOM.getWindow(element) or DOM.getActiveWindow() or use the predefined mainWindow constant.'
				},
				{
					'selector': `MemberExpression[object.name='document'][property.name='close']`,
					'message': 'Use <targetWindow>.document.close to support multi-window scenarios. Resolve targetWindow with DOM.getWindow(element) or DOM.getActiveWindow() or use the predefined mainWindow constant.'
				},
				{
					'selector': `MemberExpression[object.name='document'][property.name='documentElement']`,
					'message': 'Use <targetWindow>.document.documentElement to support multi-window scenarios. Resolve targetWindow with DOM.getWindow(element) or DOM.getActiveWindow() or use the predefined mainWindow constant.'
				},
				{
					'selector': `MemberExpression[object.name='document'][property.name='visibilityState']`,
					'message': 'Use <targetWindow>.document.visibilityState to support multi-window scenarios. Resolve targetWindow with DOM.getWindow(element) or DOM.getActiveWindow() or use the predefined mainWindow constant.'
				},
				{
					'selector': `MemberExpression[object.name='document'][property.name='querySelector']`,
					'message': 'Use <targetWindow>.document.querySelector to support multi-window scenarios. Resolve targetWindow with DOM.getWindow(element) or DOM.getActiveWindow() or use the predefined mainWindow constant.'
				},
				{
					'selector': `MemberExpression[object.name='document'][property.name='querySelectorAll']`,
					'message': 'Use <targetWindow>.document.querySelectorAll to support multi-window scenarios. Resolve targetWindow with DOM.getWindow(element) or DOM.getActiveWindow() or use the predefined mainWindow constant.'
				},
				{
					'selector': `MemberExpression[object.name='document'][property.name='elementFromPoint']`,
					'message': 'Use <targetWindow>.document.elementFromPoint to support multi-window scenarios. Resolve targetWindow with DOM.getWindow(element) or DOM.getActiveWindow() or use the predefined mainWindow constant.'
				},
				{
					'selector': `MemberExpression[object.name='document'][property.name='elementsFromPoint']`,
					'message': 'Use <targetWindow>.document.elementsFromPoint to support multi-window scenarios. Resolve targetWindow with DOM.getWindow(element) or DOM.getActiveWindow() or use the predefined mainWindow constant.'
				},
				{
					'selector': `MemberExpression[object.name='document'][property.name='onkeydown']`,
					'message': 'Use <targetWindow>.document.onkeydown to support multi-window scenarios. Resolve targetWindow with DOM.getWindow(element) or DOM.getActiveWindow() or use the predefined mainWindow constant.'
				},
				{
					'selector': `MemberExpression[object.name='document'][property.name='onkeyup']`,
					'message': 'Use <targetWindow>.document.onkeyup to support multi-window scenarios. Resolve targetWindow with DOM.getWindow(element) or DOM.getActiveWindow() or use the predefined mainWindow constant.'
				},
				{
					'selector': `MemberExpression[object.name='document'][property.name='onmousedown']`,
					'message': 'Use <targetWindow>.document.onmousedown to support multi-window scenarios. Resolve targetWindow with DOM.getWindow(element) or DOM.getActiveWindow() or use the predefined mainWindow constant.'
				},
				{
					'selector': `MemberExpression[object.name='document'][property.name='onmouseup']`,
					'message': 'Use <targetWindow>.document.onmouseup to support multi-window scenarios. Resolve targetWindow with DOM.getWindow(element) or DOM.getActiveWindow() or use the predefined mainWindow constant.'
				},
				{
					'selector': `MemberExpression[object.name='document'][property.name='execCommand']`,
					'message': 'Use <targetWindow>.document.execCommand to support multi-window scenarios. Resolve targetWindow with DOM.getWindow(element) or DOM.getActiveWindow() or use the predefined mainWindow constant.'
				},
				{
					'selector': 'CallExpression[callee.property.name=\'querySelector\']',
					'message': 'querySelector should not be used as relying on selectors is very fragile. Use dom.ts h() to build your elements and access them directly.'
				},
				{
					'selector': 'CallExpression[callee.property.name=\'querySelectorAll\']',
					'message': 'querySelectorAll should not be used as relying on selectors is very fragile. Use dom.ts h() to build your elements and access them directly.'
				},
				{
					'selector': 'CallExpression[callee.property.name=\'getElementById\']',
					'message': 'getElementById should not be used as relying on selectors is very fragile. Use dom.ts h() to build your elements and access them directly.'
				},
				{
					'selector': 'CallExpression[callee.property.name=\'getElementsByClassName\']',
					'message': 'getElementsByClassName should not be used as relying on selectors is very fragile. Use dom.ts h() to build your elements and access them directly.'
				},
				{
					'selector': 'CallExpression[callee.property.name=\'getElementsByTagName\']',
					'message': 'getElementsByTagName should not be used as relying on selectors is very fragile. Use dom.ts h() to build your elements and access them directly.'
				},
				{
					'selector': 'CallExpression[callee.property.name=\'getElementsByName\']',
					'message': 'getElementsByName should not be used as relying on selectors is very fragile. Use dom.ts h() to build your elements and access them directly.'
				},
				{
					'selector': 'CallExpression[callee.property.name=\'getElementsByTagNameNS\']',
					'message': 'getElementsByTagNameNS should not be used as relying on selectors is very fragile. Use dom.ts h() to build your elements and access them directly.'
				}
			],
			'no-restricted-globals': [
				'warn',
				'name',
				'length',
				'event',
				'closed',
				'external',
				'status',
				'origin',
				'orientation',
				'context',
				{
					'name': 'setInterval',
					'message': 'Use <targetWindow>.setInterval to support multi-window scenarios. Resolve targetWindow with DOM.getWindow(element) or DOM.getActiveWindow() or use the predefined mainWindow constant.'
				},
				{
					'name': 'clearInterval',
					'message': 'Use <targetWindow>.clearInterval to support multi-window scenarios. Resolve targetWindow with DOM.getWindow(element) or DOM.getActiveWindow() or use the predefined mainWindow constant.'
				},
				{
					'name': 'requestAnimationFrame',
					'message': 'Use <targetWindow>.requestAnimationFrame to support multi-window scenarios. Resolve targetWindow with DOM.getWindow(element) or DOM.getActiveWindow() or use the predefined mainWindow constant.'
				},
				{
					'name': 'cancelAnimationFrame',
					'message': 'Use <targetWindow>.cancelAnimationFrame to support multi-window scenarios. Resolve targetWindow with DOM.getWindow(element) or DOM.getActiveWindow() or use the predefined mainWindow constant.'
				},
				{
					'name': 'requestIdleCallback',
					'message': 'Use <targetWindow>.requestIdleCallback to support multi-window scenarios. Resolve targetWindow with DOM.getWindow(element) or DOM.getActiveWindow() or use the predefined mainWindow constant.'
				},
				{
					'name': 'cancelIdleCallback',
					'message': 'Use <targetWindow>.cancelIdleCallback to support multi-window scenarios. Resolve targetWindow with DOM.getWindow(element) or DOM.getActiveWindow() or use the predefined mainWindow constant.'
				},
				{
					'name': 'window',
					'message': 'Use <targetWindow> to support multi-window scenarios. Resolve targetWindow with DOM.getWindow(element) or DOM.getActiveWindow() or use the predefined mainWindow constant.'
				},
				{
					'name': 'addEventListener',
					'message': 'Use <targetWindow>.addEventListener to support multi-window scenarios. Resolve targetWindow with DOM.getWindow(element) or DOM.getActiveWindow() or use the predefined mainWindow constant.'
				},
				{
					'name': 'removeEventListener',
					'message': 'Use <targetWindow>.removeEventListener to support multi-window scenarios. Resolve targetWindow with DOM.getWindow(element) or DOM.getActiveWindow() or use the predefined mainWindow constant.'
				},
				{
					'name': 'getComputedStyle',
					'message': 'Use <targetWindow>.getComputedStyle to support multi-window scenarios. Resolve targetWindow with DOM.getWindow(element) or DOM.getActiveWindow() or use the predefined mainWindow constant.'
				},
				{
					'name': 'focus',
					'message': 'Use <targetWindow>.focus to support multi-window scenarios. Resolve targetWindow with DOM.getWindow(element) or DOM.getActiveWindow() or use the predefined mainWindow constant.'
				},
				{
					'name': 'blur',
					'message': 'Use <targetWindow>.blur to support multi-window scenarios. Resolve targetWindow with DOM.getWindow(element) or DOM.getActiveWindow() or use the predefined mainWindow constant.'
				},
				{
					'name': 'close',
					'message': 'Use <targetWindow>.close to support multi-window scenarios. Resolve targetWindow with DOM.getWindow(element) or DOM.getActiveWindow() or use the predefined mainWindow constant.'
				},
				{
					'name': 'dispatchEvent',
					'message': 'Use <targetWindow>.dispatchEvent to support multi-window scenarios. Resolve targetWindow with DOM.getWindow(element) or DOM.getActiveWindow() or use the predefined mainWindow constant.'
				},
				{
					'name': 'getSelection',
					'message': 'Use <targetWindow>.getSelection to support multi-window scenarios. Resolve targetWindow with DOM.getWindow(element) or DOM.getActiveWindow() or use the predefined mainWindow constant.'
				},
				{
					'name': 'matchMedia',
					'message': 'Use <targetWindow>.matchMedia to support multi-window scenarios. Resolve targetWindow with DOM.getWindow(element) or DOM.getActiveWindow() or use the predefined mainWindow constant.'
				},
				{
					'name': 'open',
					'message': 'Use <targetWindow>.open to support multi-window scenarios. Resolve targetWindow with DOM.getWindow(element) or DOM.getActiveWindow() or use the predefined mainWindow constant.'
				},
				{
					'name': 'parent',
					'message': 'Use <targetWindow>.parent to support multi-window scenarios. Resolve targetWindow with DOM.getWindow(element) or DOM.getActiveWindow() or use the predefined mainWindow constant.'
				},
				{
					'name': 'postMessage',
					'message': 'Use <targetWindow>.postMessage to support multi-window scenarios. Resolve targetWindow with DOM.getWindow(element) or DOM.getActiveWindow() or use the predefined mainWindow constant.'
				},
				{
					'name': 'devicePixelRatio',
					'message': 'Use <targetWindow>.devicePixelRatio to support multi-window scenarios. Resolve targetWindow with DOM.getWindow(element) or DOM.getActiveWindow() or use the predefined mainWindow constant.'
				},
				{
					'name': 'frames',
					'message': 'Use <targetWindow>.frames to support multi-window scenarios. Resolve targetWindow with DOM.getWindow(element) or DOM.getActiveWindow() or use the predefined mainWindow constant.'
				},
				{
					'name': 'frameElement',
					'message': 'Use <targetWindow>.frameElement to support multi-window scenarios. Resolve targetWindow with DOM.getWindow(element) or DOM.getActiveWindow() or use the predefined mainWindow constant.'
				},
				{
					'name': 'innerHeight',
					'message': 'Use <targetWindow>.innerHeight to support multi-window scenarios. Resolve targetWindow with DOM.getWindow(element) or DOM.getActiveWindow() or use the predefined mainWindow constant.'
				},
				{
					'name': 'innerWidth',
					'message': 'Use <targetWindow>.innerWidth to support multi-window scenarios. Resolve targetWindow with DOM.getWindow(element) or DOM.getActiveWindow() or use the predefined mainWindow constant.'
				},
				{
					'name': 'outerHeight',
					'message': 'Use <targetWindow>.outerHeight to support multi-window scenarios. Resolve targetWindow with DOM.getWindow(element) or DOM.getActiveWindow() or use the predefined mainWindow constant.'
				},
				{
					'name': 'outerWidth',
					'message': 'Use <targetWindow>.outerWidth to support multi-window scenarios. Resolve targetWindow with DOM.getWindow(element) or DOM.getActiveWindow() or use the predefined mainWindow constant.'
				},
				{
					'name': 'opener',
					'message': 'Use <targetWindow>.opener to support multi-window scenarios. Resolve targetWindow with DOM.getWindow(element) or DOM.getActiveWindow() or use the predefined mainWindow constant.'
				},
				{
					'name': 'origin',
					'message': 'Use <targetWindow>.origin to support multi-window scenarios. Resolve targetWindow with DOM.getWindow(element) or DOM.getActiveWindow() or use the predefined mainWindow constant.'
				},
				{
					'name': 'screen',
					'message': 'Use <targetWindow>.screen to support multi-window scenarios. Resolve targetWindow with DOM.getWindow(element) or DOM.getActiveWindow() or use the predefined mainWindow constant.'
				},
				{
					'name': 'screenLeft',
					'message': 'Use <targetWindow>.screenLeft to support multi-window scenarios. Resolve targetWindow with DOM.getWindow(element) or DOM.getActiveWindow() or use the predefined mainWindow constant.'
				},
				{
					'name': 'screenTop',
					'message': 'Use <targetWindow>.screenTop to support multi-window scenarios. Resolve targetWindow with DOM.getWindow(element) or DOM.getActiveWindow() or use the predefined mainWindow constant.'
				},
				{
					'name': 'screenX',
					'message': 'Use <targetWindow>.screenX to support multi-window scenarios. Resolve targetWindow with DOM.getWindow(element) or DOM.getActiveWindow() or use the predefined mainWindow constant.'
				},
				{
					'name': 'screenY',
					'message': 'Use <targetWindow>.screenY to support multi-window scenarios. Resolve targetWindow with DOM.getWindow(element) or DOM.getActiveWindow() or use the predefined mainWindow constant.'
				},
				{
					'name': 'scrollX',
					'message': 'Use <targetWindow>.scrollX to support multi-window scenarios. Resolve targetWindow with DOM.getWindow(element) or DOM.getActiveWindow() or use the predefined mainWindow constant.'
				},
				{
					'name': 'scrollY',
					'message': 'Use <targetWindow>.scrollY to support multi-window scenarios. Resolve targetWindow with DOM.getWindow(element) or DOM.getActiveWindow() or use the predefined mainWindow constant.'
				},
				{
					'name': 'top',
					'message': 'Use <targetWindow>.top to support multi-window scenarios. Resolve targetWindow with DOM.getWindow(element) or DOM.getActiveWindow() or use the predefined mainWindow constant.'
				},
				{
					'name': 'visualViewport',
					'message': 'Use <targetWindow>.visualViewport to support multi-window scenarios. Resolve targetWindow with DOM.getWindow(element) or DOM.getActiveWindow() or use the predefined mainWindow constant.'
				}
			]
		}
	},
	// electron-utility layer
	{
		files: [
			'packages/ide/src/**/electron-utility/**/*.ts'
		],
		rules: {
			'no-restricted-imports': [
				'warn',
				{
					'paths': [
						{
							'name': 'electron',
							'allowImportNames': [
								'net',
								'system-preferences',
							],
							'message': 'Only net and system-preferences are allowed to be imported from electron'
						}
					]
				}
			]
		}
	},
	{
		files: [
			'packages/ide/src/**/*.ts'
		],
		rules: {
			'no-restricted-imports': [
				'warn',
				{
					'patterns': [
						{
							'group': ['dompurify*'],
							'message': 'Use domSanitize instead of dompurify directly'
						},
					]
				}
			],
			'local/code-import-patterns': [
				'warn',
				{
					// imports that are allowed in all files of layers:
					// - browser
					// - electron-browser
					'when': 'hasBrowser',
					'allow': []
				},
				{
					// imports that are allowed in all files of layers:
					// - node
					// - electron-utility
					// - electron-main
					'when': 'hasNode',
					'allow': [
						'@microsoft/copilot-sdk',
						'zod',
						'@microsoft/dev-tunnels-contracts',
						'@microsoft/dev-tunnels-management',
						'@parcel/watcher',
						'@vscode/sqlite3',
						'@vscode/vscode-languagedetection',
						'@vscode/ripgrep-universal',
						'@vscode/iconv-lite-umd',
						'@vscode/native-watchdog',
						'@vscode/policy-watcher',
						'@vscode/proxy-agent',
						'@vscode/spdlog',
						'@vscode/windows-process-tree',
						'assert',
						'async_hooks',
						'child_process',
						'console',
						'cookie',
						'crypto',
						'detect-libc',
						'dns',
						'events',
						'fs',
						'fs/promises',
						'http',
						'https',
						'inspector',
						'minimist',
						'node:module',
						'node:url',
						'node:v8',
						'node:fs',
						'node:fs/promises',
						'node:os',
						'node:crypto',
						'node:http',
						'node:https',
						'node:net',
						'node:events',
						'node:stream',
						'node:util',
						'node:buffer',
						'node:timers',
						'node:process',
						'node:child_process',
						'native-keymap',
						'net',
						'node-pty',
						'os',
						// 'path', NOT allowed: use src/vs/base/common/path.ts instead
						'perf_hooks',
						'readline',
						'ssh2',
						'stream',
						'string_decoder',
						'tar',
						'tas-client',
						'tls',
						'undici',
						'undici-types',
						'url',
						'module',
						'util',
						'vscode-regexpp',
						'vscode-textmate',
						'worker_threads',
						'ws',
						'@xterm/addon-clipboard',
						'@xterm/addon-image',
						'@xterm/addon-ligatures',
						'@xterm/addon-search',
						'@xterm/addon-serialize',
						'@xterm/addon-unicode11',
						'@xterm/addon-webgl',
						'@xterm/headless',
						'@xterm/xterm',
						'yauzl',
						'yazl',
						'zlib',
						'chrome-remote-interface'
					]
				},
				{
					// imports that are allowed in all files of layers:
					// - electron-utility
					// - electron-main
					'when': 'hasElectron',
					'allow': [
						'electron'
					]
				},
				{
					// imports that are allowed in all /test/ files
					'when': 'test',
					'allow': [
						'assert',
						'sinon',
						'sinon-test'
					]
				},
				// !!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!
				// !!! Do not relax these rules !!!
				// !!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!
				//
				// A path ending in /~ has a special meaning. It indicates a template position
				// which will be substituted with one or more layers.
				//
				// When /~ is used in the target, the rule will be expanded to 14 distinct rules.
				// e.g. 'packages/ide/src/vs/base/~' will be expanded to:
				//  - src/vs/base/common
				//  - src/vs/base/worker
				//  - src/vs/base/browser
				//  - src/vs/base/electron-browser
				//  - src/vs/base/node
				//  - src/vs/base/electron-main
				//  - src/vs/base/test/common
				//  - src/vs/base/test/worker
				//  - src/vs/base/test/browser
				//  - src/vs/base/test/electron-browser
				//  - src/vs/base/test/node
				//  - src/vs/base/test/electron-main
				//
				// When /~ is used in the restrictions, it will be replaced with the correct
				// layers that can be used e.g. 'packages/ide/src/vs/base/electron-browser' will be able
				// to import '{common,browser,electron-sanbox}', etc.
				//
				// It is possible to use /~ in the restrictions property even without using it in
				// the target property by adding a layer property.
				{
					'target': 'packages/ide/src/vs/base/~',
					'restrictions': [
						'vs/base/~'
					]
				},
				{
					'target': 'packages/ide/src/vs/base/parts/*/~',
					'restrictions': [
						'vs/base/~',
						'vs/base/parts/*/~'
					]
				},
				{
					'target': 'packages/ide/src/vs/platform/agentHost/node/diffWorkerMain.ts',
					'layer': 'node',
					'restrictions': [
						'vs/base/~',
						'vs/base/parts/*/~',
						'vs/platform/*/~',
						'vs/editor/common/diff/**', // diffing logic used by the agent host
					]
				},
				{
					'target': 'packages/ide/src/vs/platform/agentHost/~',
					'restrictions': [
						'vs/base/~',
						'vs/base/parts/*/~',
						'vs/platform/*/~',
						'tas-client', // node module allowed even in /common/
						'@microsoft/1ds-core-js', // node module allowed even in /common/
						'@microsoft/1ds-post-js', // node module allowed even in /common/
						'@xterm/headless', // node module allowed even in /common/
						'@vscode/fs-copyfile', // used by agentHost for file copying after worktree creation
						'@vscode/tree-sitter-wasm', // used by agentHost for command auto-approval
						'@vscode/copilot-api', // used by agentHost for Copilot API requests
						'@anthropic-ai/sdk', // used by agentHost for Anthropic API requests
						'@anthropic-ai/claude-agent-sdk', // used by agentHost for Claude Agent SDK session enumeration / queries
						'@modelcontextprotocol/sdk/**/*', // used by agentHost for Claude client-tool MCP result types (Phase 10)
						'@microsoft/copilot-sdk',
						'zod', // used by agentHost for Claude client-tool MCP input schemas
						{ 'when': 'hasNode', 'pattern': 'libsodium-wrappers' },
						{ 'when': 'hasNode', 'pattern': '@hpke/core' },
					]
				},
				{
					'target': 'packages/ide/src/vs/platform/*/~',
					'restrictions': [
						'vs/base/~',
						'vs/base/parts/*/~',
						'vs/platform/*/~',
						'tas-client', // node module allowed even in /common/
						'@microsoft/1ds-core-js', // node module allowed even in /common/
						'@microsoft/1ds-post-js', // node module allowed even in /common/
						'@xterm/headless', // node module allowed even in /common/
						'@vscode/tree-sitter-wasm' // used by agentHost for command auto-approval
					]
				},
				{
					'target': 'packages/ide/src/vs/editor/~',
					'restrictions': [
						'vs/base/~',
						'vs/base/parts/*/~',
						'vs/platform/*/~',
						'vs/editor/~',
						'@vscode/tree-sitter-wasm', // node module allowed even in /common/
						'@vscode/diff' // type import (loaded at runtime via resolveAmdNodeModulePath)
					]
				},
				{
					'target': 'packages/ide/src/vs/editor/contrib/*/~',
					'restrictions': [
						'vs/base/~',
						'vs/base/parts/*/~',
						'vs/platform/*/~',
						'vs/editor/~',
						'vs/editor/contrib/*/~'
					]
				},
				{
					'target': 'packages/ide/src/vs/editor/standalone/~',
					'restrictions': [
						'vs/base/~',
						'vs/base/parts/*/~',
						'vs/platform/*/~',
						'vs/editor/~',
						'vs/editor/contrib/*/~',
						'vs/editor/standalone/~',
						'@vscode/tree-sitter-wasm' // type import
					]
				},
				{
					'target': 'packages/ide/src/vs/editor/editor.all.ts',
					'layer': 'browser',
					'restrictions': [
						'vs/base/~',
						'vs/base/parts/*/~',
						'vs/platform/*/~',
						'vs/editor/~',
						'vs/editor/contrib/*/~'
					]
				},
				{
					'target': 'packages/ide/src/vs/editor/editor.worker.start.ts',
					'layer': 'worker',
					'restrictions': [
						'vs/base/~',
						'vs/base/parts/*/~',
						'vs/platform/*/~',
						'vs/editor/~'
					]
				},
				{
					'target': 'packages/ide/src/vs/editor/{editor.api.ts,editor.main.ts}',
					'layer': 'browser',
					'restrictions': [
						'vs/base/~',
						'vs/base/parts/*/~',
						'vs/editor/~',
						'vs/editor/contrib/*/~',
						'vs/editor/standalone/~',
						'vs/editor/*'
					]
				},
				{
					// Component fixtures render desktop UI for screenshots. They are test-only and must
					// precede 'packages/ide/src/vs/workbench/~', which also matches them; the first matching target
					// wins.
					'target': 'packages/ide/src/vs/workbench/test/browser/componentFixtures/**',
					'layer': 'browser',
					'test': true,
					'restrictions': [
						'vs/base/~',
						'vs/base/parts/*/~',
						'vs/platform/*/~',
						'vs/editor/~',
						'vs/editor/contrib/*/~',
						'vs/workbench/~',
						'vs/workbench/services/*/~',
						'vs/workbench/contrib/*/~',
						'vs/workbench/contrib/sessions/providers/*/~',
						'assert',
					]
				},
				{
					'target': 'packages/ide/src/vs/workbench/~',
					'restrictions': [
						'vs/base/~',
						'vs/base/parts/*/~',
						'vs/platform/*/~',
						'vs/editor/~',
						'vs/editor/contrib/*/~',
						'vs/workbench/~',
						'vs/workbench/services/*/~',
						'assert',
						{
							'when': 'test',
							'pattern': 'vs/workbench/contrib/*/~'
						} // TODO@layers
					]
				},
				{
					'target': 'packages/ide/src/vs/workbench/api/~',
					'restrictions': [
						'vscode',
						'@vscode/internal-github',
						'vs/base/~',
						'vs/base/parts/*/~',
						'vs/platform/*/~',
						'vs/editor/~',
						'vs/editor/contrib/*/~',
						'vs/workbench/api/~',
						'vs/workbench/~',
						'vs/workbench/services/*/~',
						'vs/workbench/contrib/*/~',
						'vs/workbench/contrib/terminalContrib/*/~'
					]
				},
				{
					'target': 'packages/ide/src/vs/workbench/services/*/~',
					'restrictions': [
						'vs/base/~',
						'vs/base/parts/*/~',
						'vs/platform/*/~',
						'vs/editor/~',
						'vs/editor/contrib/*/~',
						'vs/workbench/~',
						'vs/workbench/services/*/~',
						{
							'when': 'test',
							'pattern': 'vs/workbench/contrib/*/~'
						}, // TODO@layers
						'tas-client', // node module allowed even in /common/
						'vscode-textmate', // node module allowed even in /common/
						'@vscode/vscode-languagedetection', // node module allowed even in /common/
						'@vscode/tree-sitter-wasm', // type import
						{
							'when': 'hasBrowser',
							'pattern': '@xterm/xterm'
						} // node module allowed even in /browser/
					]
				},
				{
					// Session providers: may import shared sessions code and sibling providers.
					// Other code, including vs/workbench/contrib/sessions/~, cannot import them: the import pattern
					// 'vs/workbench/contrib/*/~' expands to layer folders and does not match 'contrib/sessions/providers/*/'.
					'target': 'packages/ide/src/vs/workbench/contrib/sessions/providers/*/~',
					'restrictions': [
						'vs/base/~',
						'vs/base/parts/*/~',
						'vs/platform/*/~',
						'vs/editor/~',
						'vs/editor/contrib/*/~',
						'vs/workbench/~',
						'vs/workbench/services/*/~',
						'vs/workbench/contrib/*/~',
						'vs/workbench/contrib/sessions/providers/*/~',
						'@microsoft/dev-tunnels-connections', // type-only browser bundle conformance check
						'@microsoft/dev-tunnels-management', // type-only browser bundle conformance check
					]
				},
				{
					// Shared sessions model, services and UI: the desktop Agents window builds on them, never the reverse.
					'target': 'packages/ide/src/vs/workbench/contrib/sessions/~',
					'restrictions': [
						'vs/base/~',
						'vs/base/parts/*/~',
						'vs/platform/*/~',
						'vs/editor/~',
						'vs/editor/contrib/*/~',
						'vs/workbench/~',
						'vs/workbench/services/*/~',
						'vs/workbench/contrib/*/~',
						'vs/workbench/contrib/terminal/terminalContribChatExports*',
						'vs/workbench/contrib/terminal/terminalContribExports*',
					]
				},
				{
					'target': 'packages/ide/src/vs/workbench/contrib/*/~',
					'restrictions': [
						'vs/base/~',
						'vs/base/parts/*/~',
						'vs/platform/*/~',
						'vs/editor/~',
						'vs/editor/contrib/*/~',
						'vs/workbench/~',
						'vs/workbench/services/*/~',
						'vs/workbench/contrib/*/~',
						'vs/workbench/contrib/terminal/terminalContribChatExports*',
						'vs/workbench/contrib/terminal/terminalContribExports*',
						'vscode-notebook-renderer', // Type only import
						'@vscode/tree-sitter-wasm', // type import
						{
							'when': 'hasBrowser',
							'pattern': '@xterm/xterm'
						}, // node module allowed even in /browser/
						{
							'when': 'hasBrowser',
							'pattern': '@xterm/addon-*'
						}, // node module allowed even in /browser/
						{
							'when': 'hasBrowser',
							'pattern': 'vscode-textmate'
						} // node module allowed even in /browser/
					]
				},
				{
					'target': 'packages/ide/src/vs/workbench/contrib/terminalContrib/*/~',
					'restrictions': [
						'vs/base/~',
						'vs/base/parts/*/~',
						'vs/platform/*/~',
						'vs/editor/~',
						'vs/editor/contrib/*/~',
						'vs/workbench/~',
						'vs/workbench/services/*/~',
						'vs/workbench/contrib/*/~',
						// Only allow terminalContrib to import from itself, this works because
						// terminalContrib is one extra folder deep
						'vs/workbench/contrib/terminalContrib/*/~',
						'vscode-notebook-renderer', // Type only import
						'@vscode/tree-sitter-wasm', // type import
						{
							'when': 'hasBrowser',
							'pattern': '@xterm/xterm'
						}, // node module allowed even in /browser/
						{
							'when': 'hasBrowser',
							'pattern': '@xterm/addon-*'
						}, // node module allowed even in /browser/
						{
							'when': 'hasBrowser',
							'pattern': 'vscode-textmate'
						}, // node module allowed even in /browser/
						'@xterm/headless' // node module allowed even in /common/ and /browser/
					]
				},
				{
					'target': 'packages/ide/src/vs/code/~',
					'restrictions': [
						'vs/base/~',
						'vs/base/parts/*/~',
						'vs/platform/*/~',
						'vs/editor/~',
						'vs/editor/contrib/*/~',
						'vs/code/~',
						{
							'when': 'hasBrowser',
							'pattern': 'vs/workbench/~'
						},
						{
							'when': 'hasBrowser',
							'pattern': 'vs/workbench/services/*/~'
						}
					]
				},
				{
					'target': 'packages/ide/src/vs/workbench/contrib/terminal/terminal.all.ts',
					'layer': 'browser',
					'restrictions': [
						'vs/workbench/contrib/**'
					]
				},
				{
					'target': 'packages/ide/src/vs/workbench/contrib/terminal/terminalContribChatExports.ts',
					'layer': 'browser',
					'restrictions': [
						'vs/workbench/contrib/terminalContrib/*/~'
					]
				},
				{
					'target': 'packages/ide/src/vs/workbench/contrib/terminal/terminalContribExports.ts',
					'layer': 'browser',
					'restrictions': [
						'vs/platform/*/~',
						'vs/workbench/contrib/terminalContrib/*/~'
					]
				},
				{
					'target': 'packages/ide/src/vs/workbench/workbench.common.main.ts',
					'layer': 'browser',
					'restrictions': [
						'vs/base/~',
						'vs/base/parts/*/~',
						'vs/platform/*/~',
						'vs/editor/~',
						'vs/editor/contrib/*/~',
						'vs/editor/editor.all.js',
						'vs/workbench/~',
						'vs/workbench/api/~',
						'vs/workbench/services/*/~',
						'vs/workbench/contrib/*/~',
						'vs/workbench/contrib/sessions/providers/*/~', // the sessions providers of editor windows (see IEditorWindowSessionsRuntime)
						'vs/workbench/contrib/terminal/terminal.all.js',
					]
				},
				{
					'target': 'packages/ide/src/vs/workbench/workbench.desktop.main.ts',
					'layer': 'electron-browser',
					'restrictions': [
						'vs/base/*/~',
						'vs/base/parts/*/~',
						'vs/platform/*/~',
						'vs/editor/~',
						'vs/editor/contrib/*/~',
						'vs/editor/editor.all.js',
						'vs/workbench/~',
						'vs/workbench/api/~',
						'vs/workbench/services/*/~',
						'vs/workbench/contrib/*/~',
						'vs/workbench/workbench.common.main.js'
					]
				},
				{
					'target': 'packages/ide/src/vs/amdX.ts',
					'restrictions': [
						'vs/base/common/*'
					]
				},
				{
					'target': 'packages/ide/src/vs/{monaco.d.ts,nls.ts}',
					'restrictions': []
				},
				{
					'target': 'packages/ide/src/vscode-dts/**',
					'restrictions': []
				},
				{
					'target': 'packages/ide/src/vs/nls.ts',
					'restrictions': [
						'vs/*'
					]
				},
				{
					'target': 'packages/ide/src/{bootstrap-cli.ts,bootstrap-esm.ts,bootstrap-fork.ts,bootstrap-import.ts,bootstrap-meta.ts,bootstrap-node.ts,bootstrap-server.ts,cli.ts,main.ts,mainImpl.ts}',
					'restrictions': [
						'vs/**/common/*',
						'vs/**/node/*',
						'vs/nls.js',
						'packages/ide/src/*.js',
						'*' // node.js
					]
				},
			]
		}
	},
	{
		files: [
			'packages/ide/test/**/*.ts'
		],
		rules: {
			'local/code-import-patterns': [
				'warn',
				{
					'target': 'packages/ide/test/smoke/**',
					'restrictions': [
						'packages/ide/test/automation',
						'packages/ide/test/smoke/**',
						'@vscode/*',
						'@parcel/*',
						'@playwright/*',
						'*' // node modules
					]
				},
				{
					'target': 'packages/ide/test/sanity/**',
					'restrictions': [
						'packages/ide/test/sanity/**',
						'*' // node modules
					]
				},
				{
					'target': 'packages/ide/test/automation/**',
					'restrictions': [
						'packages/ide/test/automation/**',
						'@vscode/*',
						'@parcel/*',
						'playwright-core/**',
						'@playwright/*',
						'*' // node modules
					]
				},
				{
					'target': 'packages/ide/test/integration/**',
					'restrictions': [
						'packages/ide/test/integration/**',
						'@vscode/*',
						'@parcel/*',
						'@playwright/*',
						'*' // node modules
					]
				},
				{
					'target': 'packages/ide/test/unit/**',
					'restrictions': [
						'packages/ide/test/unit/**',
						'*' // node modules
					]
				},
				{
					'target': 'packages/ide/test/monaco/**',
					'restrictions': [
						'packages/ide/test/monaco/**',
						'@vscode/*',
						'@parcel/*',
						'@playwright/*',
						'*' // node modules
					]
				},
				{
					'target': 'packages/ide/test/scenario/**',
					'restrictions': [
						'packages/ide/test/automation',
						'packages/ide/test/scenario/**',
						'@vscode/*',
						'@parcel/*',
						'@playwright/*',
						'*' // node modules
					]
				},
				{
					'target': 'packages/ide/test/componentFixtures/playwright/**',
					'restrictions': [
						'packages/ide/test/componentFixtures/playwright/**',
						'@playwright/*',
						'*' // node modules
					]
				}
			]
		}
	},
	{
		files: ['packages/ide/src/vs/**/*.ts'],
		rules: {
			'local/code-no-legacy-notification-parsing': ['error', {
				allowedFiles: [
					'packages/ide/src/vs/workbench/api/browser/mainThreadMessageService.ts',
					'packages/ide/src/vs/workbench/api/browser/mainThreadProgress.ts',
					'packages/ide/src/vs/platform/notification/test/common/notificationMessage.test.ts',
					'packages/ide/src/vs/workbench/test/common/notifications.test.ts',
					'packages/ide/src/vs/workbench/test/browser/notificationsList.test.ts',
					'packages/ide/src/vs/workbench/services/progress/test/browser/progressService.test.ts',
				],
			}],
		},
	},
	{
		// `IAgentSessionsService` and the agent sessions model are provider-internal
		// to Copilot. Only the Copilot chat sessions provider may consume them; the
		// rest of the Agents window (sessions workbench) must stay provider-agnostic.
		files: [
			'packages/ide/src/vs/workbench/contrib/sessions/**/*.ts',
			'packages/ide/src/vs/workbench/contrib/sessionChanges/**/*.ts',
			'packages/ide/src/vs/workbench/services/sessions/**/*.ts',
			'packages/ide/src/vs/workbench/browser/parts/sessions/**/*.ts'
		],
		ignores: [
			'packages/ide/src/vs/workbench/contrib/sessions/providers/copilotChatSessions/**/*.ts'
		],
		rules: {
			'no-restricted-imports': [
				'warn',
				{
					'patterns': [
						{
							'group': ['dompurify*'],
							'message': 'Use domSanitize instead of dompurify directly'
						},
						{
							'group': ['**/agentSessions/agentSessionsService', '**/agentSessions/agentSessionsService.js'],
							'message': 'IAgentSessionsService is provider-internal to Copilot. Only contrib/providers/copilotChatSessions may import it; the rest of the Agents window must stay provider-agnostic.'
						}
					]
				}
			]
		}
	},
	{
		// Sessions depends on chat, never the reverse: contrib/chat must not import contrib/sessions.
		files: [
			'packages/ide/src/vs/workbench/contrib/chat/**/*.ts'
		],
		ignores: [
			// Existing violations; remove entries as they are fixed (https://github.com/microsoft/vscode/issues/346756)
			'packages/ide/src/vs/workbench/contrib/chat/browser/agentSessions/agentHost/agentHostCustomizationService.ts',
			'packages/ide/src/vs/workbench/contrib/chat/browser/chatTipCatalog.ts',
			'packages/ide/src/vs/workbench/contrib/chat/test/browser/chatTipService.test.ts',
			'packages/ide/src/vs/workbench/contrib/chat/test/browser/widget/chatContentParts/chatToolAuthenticationSubPart.test.ts'
		],
		rules: {
			'local/code-no-restricted-path-imports': [
				'error',
				{
					'paths': [
						{
							'pattern': 'packages/ide/src/vs/workbench/contrib/sessions/**',
							'message': 'contrib/chat must not import from contrib/sessions: Sessions depends on chat, never the reverse. See https://github.com/microsoft/vscode/issues/346756'
						}
					]
				}
			]
		}
	},
	{
		files: [
			'packages/ide/src/vs/workbench/contrib/notebook/browser/view/renderers/*.ts'
		],
		rules: {
			'local/code-no-runtime-import': [
				'error',
				{
					'packages/ide/src/vs/workbench/contrib/notebook/browser/view/renderers/webviewPreloads.ts': [
						'**/*'
					]
				}
			],
			'local/code-limited-top-functions': [
				'error',
				{
					'packages/ide/src/vs/workbench/contrib/notebook/browser/view/renderers/webviewPreloads.ts': [
						'webviewPreloads',
						'preloadsScriptStr'
					]
				}
			]
		}
	},
	// Terminal
	{
		files: [
			'packages/ide/src/vs/workbench/contrib/terminal/**/*.ts',
			'packages/ide/src/vs/workbench/contrib/terminalContrib/**/*.ts',
		],
		rules: {
			'ts-eslint-js/naming-convention': [
				'warn',
				// variableLike
				{ 'selector': 'variable', 'format': ['camelCase', 'UPPER_CASE', 'PascalCase'] },
				{ 'selector': 'variable', 'filter': '^I.+Service$', 'format': ['PascalCase'], 'prefix': ['I'] },
				// memberLike
				{ 'selector': 'memberLike', 'modifiers': ['private'], 'format': ['camelCase'], 'leadingUnderscore': 'require' },
				{ 'selector': 'memberLike', 'modifiers': ['protected'], 'format': ['camelCase'], 'leadingUnderscore': 'require' },
				{ 'selector': 'enumMember', 'format': ['PascalCase'] },
				// memberLike - Allow enum-like objects to use UPPER_CASE
				{ 'selector': 'method', 'modifiers': ['public'], 'format': ['camelCase', 'UPPER_CASE'] },
				// typeLike
				{ 'selector': 'typeLike', 'format': ['PascalCase'] },
				{ 'selector': 'interface', 'format': ['PascalCase'] }
			],
			// Covered by the `typeLike` naming convention above
			'local/code-class-name-pascal-case': 'off',
			'@stylistic/comma-dangle': ['warn', 'only-multiline']
		}
	},
	// Ban dynamic require() and import() calls in extensions to ensure tree-shaking works
	{
		files: [
			'packages/ide/extensions/**/*.{ts,tsx}',
		],
		ignores: [
			'packages/ide/extensions/**/*.test.ts',
		],
		rules: {
			'eslint-js/no-restricted-syntax': [
				'warn',
				{
					'selector': `CallExpression[callee.name='require'][arguments.0.type!='Literal']`,
					'message': 'Use static imports instead of dynamic require() calls to enable tree-shaking.'
				},
				{
					'selector': `ImportExpression[source.type!='Literal']`,
					'message': 'Use static imports instead of dynamic import() calls to enable tree-shaking.'
				},
			],
		}
	},
	// markdown-language-features
	{
		files: [
			'packages/ide/extensions/markdown-language-features/**/*.ts',
		],
		rules: {
			'eslint-js/no-restricted-syntax': [
				'warn',
				{
					selector: ':matches(PropertyDefinition, TSParameterProperty, MethodDefinition[key.name!="constructor"])[accessibility="private"]',
					message: 'Use #private instead',
				},
			],
		}
	},
	// Additional extension strictness rules
	{
		files: [
			'packages/ide/extensions/markdown-language-features/src/**/*.ts',
			'packages/ide/extensions/markdown-language-features/notebook/**/*.ts',
			'packages/ide/extensions/markdown-language-features/preview-src/**/*.ts',
			'packages/ide/extensions/mermaid-markdown-features/preview-src/chat/**/*.ts',
			'packages/ide/extensions/mermaid-markdown-features/src/**/*.ts',
			'packages/ide/extensions/simple-browser/**/*.ts',
			'packages/ide/extensions/typescript-language-features/**/*.ts',
		],
		// These rules need type information: oxlint runs them with --type-aware (see typeAwareLintFolders in build/lib/changedFiles.ts).
		rules: {
			'@typescript-eslint/prefer-optional-chain': 'warn',
			'@typescript-eslint/prefer-readonly': 'warn',
			'@typescript-eslint/consistent-generic-constructors': ['warn', 'constructor'],
		}
	},
	// Allow querySelector/querySelectorAll in test files - it's acceptable for test assertions
	{
		files: [
			'packages/ide/src/**/test/**/*.ts',
			'packages/ide/extensions/**/test/**/*.ts',
		],
		rules: {
			'eslint-js/no-restricted-syntax': [
				'warn',
				// Keep the Intl helper restriction even in tests
				{
					'selector': `NewExpression[callee.object.name='Intl']`,
					'message': 'Use safeIntl helper instead for safe and lazy use of potentially expensive Intl methods.'
				},
				{
					'selector': 'TSAsExpression[typeAnnotation.type="TSTypeReference"][typeAnnotation.typeName.type="TSQualifiedName"][typeAnnotation.typeName.left.type="Identifier"][typeAnnotation.typeName.left.name="sinon"][typeAnnotation.typeName.right.name="SinonStub"]',
					'message': `Avoid casting with 'as sinon.SinonStub'. Prefer typed stubs from 'sinon.stub(...)' or capture the stub in a typed variable.`
				},
			],
		}
	},
	// Forbid new JavaScript files - use TypeScript instead.
	// The allowlist of pre-existing JS/CJS/MJS files lives in
	// `.eslint-allowed-javascript-files`, which is gated by CODEOWNERS.
	// Do NOT add new entries; convert your file to TypeScript instead.
	{
		files: [
			'**/*.js',
			'**/*.cjs',
			'**/*.mjs',
		],
		ignores: allowedJavaScriptFiles,
		rules: {
			'local/code-no-new-javascript-files': 'error',
		},
	},
	// DSH control-plane wall: workbench surface/contrib must not import main-process
	// door clients or invent a second credential path.
	{
		files: [
			'packages/ide/src/vs/workbench/services/dshSurface/**/*.ts',
			'packages/ide/src/vs/workbench/contrib/dsh/**/*.ts',
		],
		rules: {
			'no-restricted-imports': [
				'error',
				{
					patterns: [
						{
							group: ['**/platform/dsh/electron-main/**', '**/dshLink*', '**/dshOrigin*', '**/dshMainService*'],
							message: 'DSH workbench layers must not import electron-main door clients. Tickets stay in main; use Origin HTTP or IDshMainService DI only.',
						},
					],
				},
			],
		},
	},
	// DSH-owned rooms carry the product's own copyright holder; stock files keep
	// the Microsoft header above. Without this override every DSH file fails
	// `header/header`, which hides real lint problems behind header noise.
	{
		files: [
			'packages/ide/src/vs/platform/dsh/**/*.ts',
			'packages/ide/src/vs/workbench/contrib/dsh/**/*.ts',
			'packages/ide/src/vs/workbench/services/dsh*/**/*.ts',
			// DSH product hooks that live beside a stock service (thin keybinding hook).
			'packages/ide/src/vs/workbench/services/**/dsh*.ts',
		],
		rules: {
			'header/header': [
				2,
				'block',
				[
					'---------------------------------------------------------------------------------------------',
					' *  Copyright (c) DSH-IDE contributors. All rights reserved.',
					' *  Licensed under the MIT License. See License.txt in the project root for license information.',
					' *--------------------------------------------------------------------------------------------'
				]
			],
		},
	},
	// DSH-IDE module boundary — T2 native lint (architecture §2.2 boundary 1 / refactor R-29).
	// The Host module runs inside the DSH process; the IDE module is a separate
	// Electron process. They may only talk over the wire protocol, never by
	// importing each other. R-29 makes this the native lint gate for both
	// directions, covering relative specifiers and bare specifiers (package
	// name / alias). `probe-process-boundary.test.mjs` is the static T1 probe.
	//
	// `packages/ide` and the root `src/` are the SAME side (§3.2 P1: the engine
	// stays at the root until P2 moves it into packages/ide), so ide <-> src is
	// allowed and is deliberately not restricted here.
	// `packages/host/peer/paths.mjs` is the protocol generated artifact and is
	// excluded from the host block.
	{
		name: 'dsh-ide-module-boundary-ide',
		files: [
			'packages/ide/src/**/*.ts',
			'packages/ide/src/**/*.tsx',
			'packages/ide/src/**/*.mts',
			'packages/ide/src/**/*.cts',
			'packages/ide/**/*.ts',
			'packages/ide/**/*.tsx',
			'packages/ide/**/*.mts',
			'packages/ide/**/*.cts',
		],
		rules: {
			'no-restricted-imports': [
				2,
				{
					'patterns': [
						{
							'group': ['**/packages/host/**', 'dsh-ide', 'dsh-ide/*', '@deepseek-ai/dsh-ide', '@deepseek-ai/dsh-ide/*'],
							'message': 'IDE module must not import the Host module (architecture §2.2). Cross the wire protocol in src/vs/platform/dsh/common/dshProtocol.ts instead.'
						}
					]
				}
			],
			'local/code-no-restricted-path-imports': [
				'error',
				{
					'paths': [
						{
							'pattern': 'packages/host/**',
							'message': 'IDE module must not import the Host module by relative path (architecture §2.2 boundary 1 / T2 R-29).'
						}
					]
				}
			]
		},
	},
	{
		name: 'dsh-ide-module-boundary-host',
		files: [
			'packages/host/**/*.ts',
			'packages/host/**/*.tsx',
			'packages/host/**/*.mts',
			'packages/host/**/*.cts',
			'packages/host/**/*.js',
			'packages/host/**/*.mjs',
			'packages/host/**/*.cjs',
		],
		ignores: ['packages/host/peer/paths.mjs'],
		rules: {
			'no-restricted-imports': [
				2,
				{
					'patterns': [
						{
							'group': ['**/src/vs/**', '**/src/**', '**/packages/ide/**', 'vs/**', 'dsh-ide-ide', 'dsh-ide-ide/*', '@deepseek-ai/dsh-ide-ide', '@deepseek-ai/dsh-ide-ide/*'],
							'message': 'Host module must not import the IDE module (architecture §2.2). Cross the wire protocol in peer/paths.mjs (generated from dshProtocol.ts) instead.'
						}
					]
				}
			],
			'local/code-no-restricted-path-imports': [
				'error',
				{
					'paths': [
						{
							'pattern': 'packages/ide/src/**',
							'message': 'Host module must not import the IDE module by relative path (architecture §2.2 boundary 1 / T2 R-29).'
						},
						{
							'pattern': 'packages/ide/**',
							'message': 'Host module must not import the IDE module by relative path (architecture §2.2 boundary 1 / T2 R-29).'
						}
					]
				}
			]
		},
	},
];
