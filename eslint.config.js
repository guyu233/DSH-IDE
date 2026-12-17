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
			'local/code-no-http-import': ['warn', { target: 'packages/workbench/src/vs/**' }],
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
			'packages/workbench/src/vs/workbench/**/*.ts',
		],
		rules: {
			'local/code-agent-host-uri-mapping': 'error',
		},
	},
	// Production filesystem operations must not block the event loop.
	{
		files: [
			'packages/workbench/src/**/*.{ts,tsx,js,jsx,mjs,cjs,mts,cts}',
			'packages/workbench/extensions/**/src/**/*.{ts,tsx,js,jsx,mjs,cjs,mts,cts}',
		],
		ignores: [
			// Bootstrap entry points and the AMD loader retain their startup I/O.
			'packages/workbench/src/*',
			'packages/workbench/src/vs/amdX.ts',
			'packages/workbench/src/vs/code/electron-main/main.ts',
			// Core synchronous helpers and startup/shutdown infrastructure.
			'packages/workbench/src/vs/base/node/pfs.ts',
			'packages/workbench/src/vs/platform/environment/node/wait.ts',
			'packages/workbench/src/vs/workbench/api/node/extHostCLIServer.ts',
			'packages/workbench/src/vs/workbench/api/node/extHostExtensionService.ts',
			'packages/workbench/src/vs/workbench/api/node/extHostStoragePaths.ts',
			'**/test/**',
			'**/tests/**',
			'**/fixtures/**',
			'**/*.{test,spec,stest,integrationTest}.{ts,tsx,js,jsx,mts,cts,mjs,cjs}',
			'**/scripts/**',
			'**/script/**',
			'**/build/**',
			'packages/workbench/extensions/vscode-test-resolver/**',
			'packages/workbench/extensions/vscode-api-tests/**',
			// These isolated CLI/askpass processes do not share the application's event loop.
			'packages/workbench/src/vs/code/node/cli.ts',
			'packages/workbench/extensions/git/src/askpass-main.ts',
		],
		rules: {
			'local/code-no-sync-fs': 'error',
		},
	},
	// Enforce this rule in migrated areas only.
	{
		files: [
			'packages/workbench/src/vs/platform/agentHost/node/claude/**/*.ts',
			'packages/workbench/src/vs/workbench/api/browser/mainThreadMcp.ts',
			'packages/workbench/src/vs/workbench/api/common/extHostQuickOpen.ts',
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
			'packages/workbench/src/**/*.ts',
		],
		rules: {
			'local/code-no-telemetry-common-property': 'warn',
		}
	},
	// src compiles with useDefineForClassFields: false, but must keep working with JavaScript class field semantics,
	// which src/tsconfig.defineClassFields.json checks (see define-class-fields-check in package.json)
	{
		files: [
			'packages/workbench/src/**/*.ts',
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
			'packages/workbench/src/bootstrap-node.ts',
			'build/lib/extensions.ts',
			'build/lib/test/render.test.ts',
			'packages/workbench/extensions/debug-auto-launch/src/extension.ts',
			'packages/workbench/extensions/emmet/src/updateImageSize.ts',
			'packages/workbench/extensions/emmet/src/util.ts',
			'packages/workbench/extensions/github-authentication/src/node/fetch.ts',
			'packages/workbench/extensions/tunnel-forwarding/src/extension.ts',
			'packages/workbench/extensions/typescript-language-features/src/utils/platform.ts',
			'packages/workbench/extensions/typescript-language-features/web/src/webServer.ts',
			'packages/workbench/src/vs/base/browser/broadcast.ts',
			'packages/workbench/src/vs/base/browser/canIUse.ts',
			'packages/workbench/src/vs/base/browser/dom.ts',
			'packages/workbench/src/vs/base/browser/markdownRenderer.ts',
			'packages/workbench/src/vs/base/browser/touch.ts',
			'packages/workbench/src/vs/base/common/async.ts',
			'packages/workbench/src/vs/base/common/desktopEnvironmentInfo.ts',
			'packages/workbench/src/vs/base/common/objects.ts',
			'packages/workbench/src/vs/base/common/observableInternal/logging/consoleObservableLogger.ts',
			'packages/workbench/src/vs/base/common/observableInternal/logging/debugger/devToolsLogger.ts',
			'packages/workbench/src/vs/base/test/common/snapshot.ts',
			'packages/workbench/src/vs/base/test/common/timeTravelScheduler.ts',
			'packages/workbench/src/vs/editor/browser/controller/editContext/native/debugEditContext.ts',
			'packages/workbench/src/vs/editor/browser/gpu/gpuUtils.ts',
			'packages/workbench/src/vs/editor/browser/gpu/taskQueue.ts',
			'packages/workbench/src/vs/editor/browser/view.ts',
			'packages/workbench/src/vs/editor/browser/widget/diffEditor/diffEditorWidget.ts',
			'packages/workbench/src/vs/editor/browser/widget/diffEditor/utils.ts',
			'packages/workbench/src/vs/editor/browser/widget/multiDiffEditor/multiDiffEditorWidgetImpl.ts',
			'packages/workbench/src/vs/editor/common/config/editorOptions.ts',
			'packages/workbench/src/vs/editor/contrib/dropOrPasteInto/browser/copyPasteContribution.ts',
			'packages/workbench/src/vs/editor/contrib/dropOrPasteInto/browser/copyPasteController.ts',
			'packages/workbench/src/vs/editor/contrib/dropOrPasteInto/browser/edit.ts',
			'packages/workbench/src/vs/editor/contrib/inlineCompletions/browser/model/provideInlineCompletions.ts',
			'packages/workbench/src/vs/editor/contrib/inlineCompletions/browser/view/ghostText/ghostTextView.ts',
			'packages/workbench/src/vs/editor/contrib/inlineCompletions/browser/view/inlineEdits/inlineEditsViews/debugVisualization.ts',
			'packages/workbench/src/vs/platform/accessibilitySignal/browser/accessibilitySignalService.ts',
			'packages/workbench/src/vs/platform/configuration/common/configuration.ts',
			'packages/workbench/src/vs/platform/configuration/common/configurationModels.ts',
			'packages/workbench/src/vs/platform/contextkey/browser/contextKeyService.ts',
			'packages/workbench/src/vs/platform/contextkey/test/common/scanner.test.ts',
			'packages/workbench/src/vs/platform/dataChannel/browser/forwardingTelemetryService.ts',
			'packages/workbench/src/vs/platform/hover/browser/hoverService.ts',
			'packages/workbench/src/vs/platform/hover/browser/hoverWidget.ts',
			'packages/workbench/src/vs/platform/instantiation/common/instantiationService.ts',
			'packages/workbench/src/vs/platform/mcp/common/mcpManagementCli.ts',
			'packages/workbench/src/vs/workbench/api/browser/mainThreadChatSessions.ts',
			'packages/workbench/src/vs/workbench/api/browser/mainThreadDebugService.ts',
			'packages/workbench/src/vs/workbench/api/browser/mainThreadTesting.ts',
			'packages/workbench/src/vs/workbench/api/common/extHost.api.impl.ts',
			'packages/workbench/src/vs/workbench/api/common/extHostChatAgents2.ts',
			'packages/workbench/src/vs/workbench/api/common/extHostChatSessions.ts',
			'packages/workbench/src/vs/workbench/api/common/extHostDebugService.ts',
			'packages/workbench/src/vs/workbench/api/common/extHostNotebookKernels.ts',
			'packages/workbench/src/vs/workbench/api/common/extHostQuickOpen.ts',
			'packages/workbench/src/vs/workbench/api/common/extHostRequireInterceptor.ts',
			'packages/workbench/src/vs/workbench/api/common/extHostTypeConverters.ts',
			'packages/workbench/src/vs/workbench/api/common/extHostTypes.ts',
			'packages/workbench/src/vs/workbench/api/node/loopbackServer.ts',
			'packages/workbench/src/vs/workbench/api/node/proxyResolver.ts',
			'packages/workbench/src/vs/workbench/api/test/common/extHostTypeConverters.test.ts',
			'packages/workbench/src/vs/workbench/api/test/common/testRPCProtocol.ts',
			'packages/workbench/src/vs/workbench/api/worker/extHostExtensionService.ts',
			'packages/workbench/src/vs/workbench/browser/parts/paneCompositeBar.ts',
			'packages/workbench/src/vs/workbench/browser/parts/titlebar/titlebarPart.ts',
			'packages/workbench/src/vs/workbench/browser/workbench.ts',
			'packages/workbench/src/vs/workbench/common/notifications.ts',
			'packages/workbench/src/vs/workbench/contrib/accessibility/browser/accessibleView.ts',
			'packages/workbench/src/vs/workbench/contrib/chat/browser/attachments/chatAttachmentResolveService.ts',
			'packages/workbench/src/vs/workbench/contrib/chat/browser/widget/chatContentParts/chatAttachmentsContentPart.ts',
			'packages/workbench/src/vs/workbench/contrib/chat/browser/widget/chatContentParts/chatConfirmationWidget.ts',
			'packages/workbench/src/vs/workbench/contrib/chat/browser/widget/chatContentParts/chatElicitationContentPart.ts',
			'packages/workbench/src/vs/workbench/contrib/chat/browser/widget/chatContentParts/chatReferencesContentPart.ts',
			'packages/workbench/src/vs/workbench/contrib/chat/browser/widget/chatContentParts/chatTreeContentPart.ts',
			'packages/workbench/src/vs/workbench/contrib/chat/browser/widget/chatContentParts/toolInvocationParts/abstractToolConfirmationSubPart.ts',
			'packages/workbench/src/vs/workbench/contrib/chat/browser/chatEditing/chatEditingSession.ts',
			'packages/workbench/src/vs/workbench/contrib/chat/browser/chatEditing/chatEditingSessionStorage.ts',
			'packages/workbench/src/vs/workbench/contrib/chat/browser/widget/chatContentParts/chatInlineAnchorWidget.ts',
			'packages/workbench/src/vs/workbench/contrib/chat/browser/accessibility/chatResponseAccessibleView.ts',
			'packages/workbench/src/vs/workbench/contrib/chat/browser/widget/input/editor/chatInputCompletions.ts',
			'packages/workbench/src/vs/workbench/contrib/chat/common/model/chatModel.ts',
			'packages/workbench/src/vs/workbench/contrib/chat/test/common/promptSyntax/testUtils/mockFilesystem.test.ts',
			'packages/workbench/src/vs/workbench/contrib/chat/test/common/promptSyntax/testUtils/mockFilesystem.ts',
			'packages/workbench/src/vs/workbench/contrib/chat/test/common/tools/builtinTools/manageTodoListTool.test.ts',
			'packages/workbench/src/vs/workbench/contrib/debug/browser/debugAdapterManager.ts',
			'packages/workbench/src/vs/workbench/contrib/debug/browser/variablesView.ts',
			'packages/workbench/src/vs/workbench/contrib/debug/browser/watchExpressionsView.ts',
			'packages/workbench/src/vs/workbench/contrib/debug/common/debugModel.ts',
			'packages/workbench/src/vs/workbench/contrib/debug/common/debugger.ts',
			'packages/workbench/src/vs/workbench/contrib/debug/common/replAccessibilityAnnouncer.ts',
			'packages/workbench/src/vs/workbench/contrib/editSessions/browser/editSessionsStorageService.ts',
			'packages/workbench/src/vs/workbench/contrib/editTelemetry/browser/helpers/documentWithAnnotatedEdits.ts',
			'packages/workbench/src/vs/workbench/contrib/extensions/common/extensionQuery.ts',
			'packages/workbench/src/vs/workbench/contrib/interactive/browser/interactiveEditorInput.ts',
			'packages/workbench/src/vs/workbench/contrib/issue/browser/issueFormService.ts',
			'packages/workbench/src/vs/workbench/contrib/issue/browser/issueQuickAccess.ts',
			'packages/workbench/src/vs/workbench/contrib/markers/browser/markersView.ts',
			'packages/workbench/src/vs/workbench/contrib/mcp/browser/mcpElicitationService.ts',
			'packages/workbench/src/vs/workbench/contrib/mcp/common/mcpLanguageModelToolContribution.ts',
			'packages/workbench/src/vs/workbench/contrib/mcp/common/mcpResourceFilesystem.ts',
			'packages/workbench/src/vs/workbench/contrib/mcp/common/mcpSamplingLog.ts',
			'packages/workbench/src/vs/workbench/contrib/mcp/common/mcpServer.ts',
			'packages/workbench/src/vs/workbench/contrib/mcp/common/mcpServerRequestHandler.ts',
			'packages/workbench/src/vs/workbench/contrib/mcp/test/common/mcpRegistryTypes.ts',
			'packages/workbench/src/vs/workbench/contrib/mcp/test/common/mcpServerRequestHandler.test.ts',
			'packages/workbench/src/vs/workbench/contrib/notebook/browser/controller/cellOutputActions.ts',
			'packages/workbench/src/vs/workbench/contrib/notebook/browser/controller/chat/notebook.chat.contribution.ts',
			'packages/workbench/src/vs/workbench/contrib/notebook/browser/controller/coreActions.ts',
			'packages/workbench/src/vs/workbench/contrib/notebook/browser/view/renderers/backLayerWebView.ts',
			'packages/workbench/src/vs/workbench/contrib/notebook/browser/viewParts/notebookKernelView.ts',
			'packages/workbench/src/vs/workbench/contrib/output/browser/outputView.ts',
			'packages/workbench/src/vs/workbench/contrib/preferences/browser/settingsTree.ts',
			'packages/workbench/src/vs/workbench/contrib/remoteTunnel/electron-browser/remoteTunnel.contribution.ts',
			'packages/workbench/src/vs/workbench/contrib/testing/browser/explorerProjections/listProjection.ts',
			'packages/workbench/src/vs/workbench/contrib/testing/browser/explorerProjections/treeProjection.ts',
			'packages/workbench/src/vs/workbench/contrib/testing/browser/testCoverageBars.ts',
			'packages/workbench/src/vs/workbench/contrib/testing/browser/testExplorerActions.ts',
			'packages/workbench/src/vs/workbench/contrib/testing/browser/testingOutputPeek.ts',
			'packages/workbench/src/vs/workbench/contrib/testing/browser/testingProgressUiService.ts',
			'packages/workbench/src/vs/workbench/contrib/testing/browser/testResultsView/testResultsTree.ts',
			'packages/workbench/src/vs/workbench/contrib/testing/common/testCoverageService.ts',
			'packages/workbench/src/vs/workbench/contrib/testing/common/testResultService.ts',
			'packages/workbench/src/vs/workbench/contrib/testing/common/testingChatAgentTool.ts',
			'packages/workbench/src/vs/workbench/contrib/testing/test/browser/testObjectTree.ts',
			'packages/workbench/src/vs/workbench/contrib/themes/browser/themes.contribution.ts',
			'packages/workbench/src/vs/workbench/contrib/welcomeGettingStarted/browser/gettingStarted.contribution.ts',
			'packages/workbench/src/vs/workbench/services/environment/electron-browser/environmentService.ts',
			'packages/workbench/src/vs/workbench/services/keybinding/common/keybindingIO.ts',
			'packages/workbench/src/vs/workbench/services/preferences/common/preferencesValidation.ts',
			'packages/workbench/src/vs/workbench/services/remote/common/tunnelModel.ts',
			'packages/workbench/src/vs/workbench/services/search/common/textSearchManager.ts',
			'packages/workbench/src/vs/workbench/test/browser/workbenchTestServices.ts',
			'packages/workbench/src/vs/platform/agentHost/common/state/protocol/**',
			'packages/workbench/test/automation/src/playwrightDriver.ts',
			'.eslint-plugin-local/**/*',
		],
		rules: {
			'local/code-no-in-operator': 'warn',
		}
	},
	// Guard the agent host protocol `_meta` bag: no untyped field access or casts.
	{
		files: [
			'packages/workbench/src/vs/platform/agentHost/**/*.ts',
			'packages/workbench/src/vs/workbench/contrib/chat/browser/agentSessions/**/*.ts',
			'packages/workbench/src/vs/workbench/services/agentHost/**/*.ts',
			'packages/workbench/src/vs/workbench/contrib/sessions/**/*.ts',
			'packages/workbench/src/vs/workbench/contrib/sessionChanges/**/*.ts',
			'packages/workbench/src/vs/workbench/services/sessions/**/*.ts',
			'packages/workbench/src/vs/workbench/browser/parts/sessions/**/*.ts',
		],
		ignores: [
			// Tests assert on the raw `_meta` wire shape on purpose (verifying
			// producers); routing them through readers would weaken them.
			'**/test/**',
			'**/*.test.ts',
			'**/*.integrationTest.ts',
			// This directory is the validation boundary for typed metadata
			// readers. Callers elsewhere must consume those readers.
			'packages/workbench/src/vs/platform/agentHost/common/meta/**',
			// Copilot SDK metadata is already typed and is not an AHP `_meta`
			// bag. Keep its access isolated in one adapter.
			'packages/workbench/src/vs/platform/agentHost/node/copilot/copilotSdkMeta.ts',
			// Codex's own generated app-server protocol (not AHP `_meta`).
			'packages/workbench/src/vs/platform/agentHost/node/codex/protocol/**',
		],
		rules: {
			'local/code-no-untyped-meta-access': 'warn',
		}
	},
	// Strict no explicit `any`
	{
		files: [
			// Extensions
			'packages/workbench/extensions/git/src/**/*.ts',
			'packages/workbench/extensions/git-base/src/**/*.ts',
			'packages/workbench/extensions/github/src/**/*.ts',
			// vscode
			'packages/workbench/src/**/*.ts',
		],
		ignores: [
			// Extensions
			'packages/workbench/extensions/git/src/commands.ts',
			'packages/workbench/extensions/git/src/decorators.ts',
			'packages/workbench/extensions/git/src/git.ts',
			'packages/workbench/extensions/git/src/util.ts',
			'packages/workbench/extensions/git-base/src/decorators.ts',
			'packages/workbench/extensions/github/src/util.ts',
			// vscode d.ts
			'packages/workbench/src/vs/amdX.ts',
			'packages/workbench/src/vs/monaco.d.ts',
			'packages/workbench/src/vscode-dts/**',
			// Base
			'packages/workbench/src/vs/base/browser/dom.ts',
			'packages/workbench/src/vs/base/browser/mouseEvent.ts',
			'packages/workbench/src/vs/base/node/processes.ts',
			'packages/workbench/src/vs/base/common/arrays.ts',
			'packages/workbench/src/vs/base/common/async.ts',
			'packages/workbench/src/vs/base/common/console.ts',
			'packages/workbench/src/vs/base/common/decorators.ts',
			'packages/workbench/src/vs/base/common/errorMessage.ts',
			'packages/workbench/src/vs/base/common/errors.ts',
			'packages/workbench/src/vs/base/common/event.ts',
			'packages/workbench/src/vs/base/common/hotReload.ts',
			'packages/workbench/src/vs/base/common/hotReloadHelpers.ts',
			'packages/workbench/src/vs/base/common/json.ts',
			'packages/workbench/src/vs/base/common/jsonSchema.ts',
			'packages/workbench/src/vs/base/common/lifecycle.ts',
			'packages/workbench/src/vs/base/common/map.ts',
			'packages/workbench/src/vs/base/common/marshalling.ts',
			'packages/workbench/src/vs/base/common/objects.ts',
			'packages/workbench/src/vs/base/common/performance.ts',
			'packages/workbench/src/vs/base/common/platform.ts',
			'packages/workbench/src/vs/base/common/processes.ts',
			'packages/workbench/src/vs/base/common/types.ts',
			'packages/workbench/src/vs/base/common/uriIpc.ts',
			'packages/workbench/src/vs/base/common/verifier.ts',
			'packages/workbench/src/vs/base/common/observableInternal/base.ts',
			'packages/workbench/src/vs/base/common/observableInternal/changeTracker.ts',
			'packages/workbench/src/vs/base/common/observableInternal/set.ts',
			'packages/workbench/src/vs/base/common/observableInternal/transaction.ts',
			'packages/workbench/src/vs/base/common/worker/webWorkerBootstrap.ts',
			'packages/workbench/src/vs/base/test/common/mock.ts',
			'packages/workbench/src/vs/base/test/common/snapshot.ts',
			'packages/workbench/src/vs/base/test/common/timeTravelScheduler.ts',
			'packages/workbench/src/vs/base/test/common/troubleshooting.ts',
			'packages/workbench/src/vs/base/test/common/utils.ts',
			'packages/workbench/src/vs/base/browser/ui/breadcrumbs/breadcrumbsWidget.ts',
			'packages/workbench/src/vs/base/browser/ui/grid/grid.ts',
			'packages/workbench/src/vs/base/browser/ui/grid/gridview.ts',
			'packages/workbench/src/vs/base/browser/ui/list/listPaging.ts',
			'packages/workbench/src/vs/base/browser/ui/list/listView.ts',
			'packages/workbench/src/vs/base/browser/ui/list/listWidget.ts',
			'packages/workbench/src/vs/base/browser/ui/list/rowCache.ts',
			'packages/workbench/src/vs/base/browser/ui/sash/sash.ts',
			'packages/workbench/src/vs/base/browser/ui/table/tableWidget.ts',
			'packages/workbench/src/vs/base/parts/ipc/common/ipc.net.ts',
			'packages/workbench/src/vs/base/parts/ipc/common/ipc.ts',
			'packages/workbench/src/vs/base/parts/ipc/electron-main/ipcMain.ts',
			'packages/workbench/src/vs/base/parts/ipc/node/ipc.cp.ts',
			'packages/workbench/src/vs/base/common/observableInternal/experimental/reducer.ts',
			'packages/workbench/src/vs/base/common/observableInternal/experimental/utils.ts',
			'packages/workbench/src/vs/base/common/observableInternal/logging/consoleObservableLogger.ts',
			'packages/workbench/src/vs/base/common/observableInternal/logging/debugGetDependencyGraph.ts',
			'packages/workbench/src/vs/base/common/observableInternal/logging/logging.ts',
			'packages/workbench/src/vs/base/common/observableInternal/observables/baseObservable.ts',
			'packages/workbench/src/vs/base/common/observableInternal/observables/derived.ts',
			'packages/workbench/src/vs/base/common/observableInternal/observables/derivedImpl.ts',
			'packages/workbench/src/vs/base/common/observableInternal/observables/observableFromEvent.ts',
			'packages/workbench/src/vs/base/common/observableInternal/observables/observableSignalFromEvent.ts',
			'packages/workbench/src/vs/base/common/observableInternal/reactions/autorunImpl.ts',
			'packages/workbench/src/vs/base/common/observableInternal/utils/utils.ts',
			'packages/workbench/src/vs/base/common/observableInternal/utils/utilsCancellation.ts',
			'packages/workbench/src/vs/base/parts/ipc/test/node/testService.ts',
			'packages/workbench/src/vs/base/common/observableInternal/logging/debugger/debuggerRpc.ts',
			'packages/workbench/src/vs/base/common/observableInternal/logging/debugger/devToolsLogger.ts',
			'packages/workbench/src/vs/base/common/observableInternal/logging/debugger/rpc.ts',
			'packages/workbench/src/vs/base/test/browser/ui/grid/util.ts',
			// Platform
			'packages/workbench/src/vs/platform/commands/common/commands.ts',
			'packages/workbench/src/vs/platform/contextkey/browser/contextKeyService.ts',
			'packages/workbench/src/vs/platform/contextkey/common/contextkey.ts',
			'packages/workbench/src/vs/platform/contextview/browser/contextView.ts',
			'packages/workbench/src/vs/platform/debug/common/extensionHostDebugIpc.ts',
			'packages/workbench/src/vs/platform/debug/electron-main/extensionHostDebugIpc.ts',
			'packages/workbench/src/vs/platform/diagnostics/common/diagnostics.ts',
			'packages/workbench/src/vs/platform/download/common/downloadIpc.ts',
			'packages/workbench/src/vs/platform/extensions/common/extensions.ts',
			'packages/workbench/src/vs/platform/instantiation/common/descriptors.ts',
			'packages/workbench/src/vs/platform/instantiation/common/extensions.ts',
			'packages/workbench/src/vs/platform/instantiation/common/instantiation.ts',
			'packages/workbench/src/vs/platform/instantiation/common/instantiationService.ts',
			'packages/workbench/src/vs/platform/instantiation/common/serviceCollection.ts',
			'packages/workbench/src/vs/platform/keybinding/common/keybinding.ts',
			'packages/workbench/src/vs/platform/keybinding/common/keybindingResolver.ts',
			'packages/workbench/src/vs/platform/keybinding/common/keybindingsRegistry.ts',
			'packages/workbench/src/vs/platform/keybinding/common/resolvedKeybindingItem.ts',
			'packages/workbench/src/vs/platform/languagePacks/node/languagePacks.ts',
			'packages/workbench/src/vs/platform/list/browser/listService.ts',
			'packages/workbench/src/vs/platform/log/browser/log.ts',
			'packages/workbench/src/vs/platform/log/common/log.ts',
			'packages/workbench/src/vs/platform/log/common/logIpc.ts',
			'packages/workbench/src/vs/platform/log/electron-main/logIpc.ts',
			'packages/workbench/src/vs/platform/meteredConnection/electron-main/meteredConnectionChannel.ts',
			'packages/workbench/src/vs/platform/observable/common/wrapInHotClass.ts',
			'packages/workbench/src/vs/platform/observable/common/wrapInReloadableClass.ts',
			'packages/workbench/src/vs/platform/policy/common/policyIpc.ts',
			'packages/workbench/src/vs/platform/profiling/common/profilingTelemetrySpec.ts',
			'packages/workbench/src/vs/platform/quickinput/browser/quickInputActions.ts',
			'packages/workbench/src/vs/platform/quickinput/common/quickInput.ts',
			'packages/workbench/src/vs/platform/registry/common/platform.ts',
			'packages/workbench/src/vs/platform/remote/browser/browserSocketFactory.ts',
			'packages/workbench/src/vs/platform/remote/browser/remoteAuthorityResolverService.ts',
			'packages/workbench/src/vs/platform/remote/common/remoteAgentConnection.ts',
			'packages/workbench/src/vs/platform/remote/common/remoteAuthorityResolver.ts',
			'packages/workbench/src/vs/platform/remote/electron-browser/electronRemoteResourceLoader.ts',
			'packages/workbench/src/vs/platform/remote/electron-browser/remoteAuthorityResolverService.ts',
			'packages/workbench/src/vs/platform/remoteTunnel/node/remoteTunnelService.ts',
			'packages/workbench/src/vs/platform/request/common/request.ts',
			'packages/workbench/src/vs/platform/request/common/requestIpc.ts',
			'packages/workbench/src/vs/platform/request/electron-utility/requestService.ts',
			'packages/workbench/src/vs/platform/request/node/proxy.ts',
			'packages/workbench/src/vs/platform/telemetry/browser/errorTelemetry.ts',
			'packages/workbench/src/vs/platform/telemetry/common/errorTelemetry.ts',
			'packages/workbench/src/vs/platform/telemetry/common/remoteTelemetryChannel.ts',
			'packages/workbench/src/vs/platform/telemetry/node/errorTelemetry.ts',
			'packages/workbench/src/vs/platform/theme/common/iconRegistry.ts',
			'packages/workbench/src/vs/platform/theme/common/tokenClassificationRegistry.ts',
			'packages/workbench/src/vs/platform/update/common/updateIpc.ts',
			'packages/workbench/src/vs/platform/update/electron-main/updateService.snap.ts',
			'packages/workbench/src/vs/platform/url/common/urlIpc.ts',
			'packages/workbench/src/vs/platform/userDataProfile/common/userDataProfileIpc.ts',
			'packages/workbench/src/vs/platform/userDataProfile/electron-main/userDataProfileStorageIpc.ts',
			'packages/workbench/src/vs/platform/userDataSync/common/abstractSynchronizer.ts',
			'packages/workbench/src/vs/platform/userDataSync/common/extensionsMerge.ts',
			'packages/workbench/src/vs/platform/userDataSync/common/extensionsSync.ts',
			'packages/workbench/src/vs/platform/userDataSync/common/globalStateMerge.ts',
			'packages/workbench/src/vs/platform/userDataSync/common/globalStateSync.ts',
			'packages/workbench/src/vs/platform/userDataSync/common/settingsMerge.ts',
			'packages/workbench/src/vs/platform/userDataSync/common/settingsSync.ts',
			'packages/workbench/src/vs/platform/userDataSync/common/userDataSync.ts',
			'packages/workbench/src/vs/platform/userDataSync/common/userDataSyncIpc.ts',
			'packages/workbench/src/vs/platform/userDataSync/common/userDataSyncServiceIpc.ts',
			'packages/workbench/src/vs/platform/webview/common/webviewManagerService.ts',
			'packages/workbench/src/vs/platform/instantiation/test/common/instantiationServiceMock.ts',
			'packages/workbench/src/vs/platform/keybinding/test/common/mockKeybindingService.ts',
			// Editor
			'packages/workbench/src/vs/editor/standalone/browser/standaloneEditor.ts',
			'packages/workbench/src/vs/editor/standalone/browser/standaloneLanguages.ts',
			'packages/workbench/src/vs/editor/standalone/browser/standaloneServices.ts',
			'packages/workbench/src/vs/editor/test/browser/testCodeEditor.ts',
			'packages/workbench/src/vs/editor/test/common/testTextModel.ts',
			'packages/workbench/src/vs/editor/contrib/bracketMatching/browser/bracketMatching.ts',
			'packages/workbench/src/vs/editor/contrib/codeAction/browser/codeAction.ts',
			'packages/workbench/src/vs/editor/contrib/codeAction/browser/codeActionCommands.ts',
			'packages/workbench/src/vs/editor/contrib/codeAction/common/types.ts',
			'packages/workbench/src/vs/editor/contrib/colorPicker/browser/colorDetector.ts',
			'packages/workbench/src/vs/editor/contrib/diffEditorBreadcrumbs/browser/contribution.ts',
			'packages/workbench/src/vs/editor/contrib/dropOrPasteInto/browser/dropIntoEditorContribution.ts',
			'packages/workbench/src/vs/editor/contrib/find/browser/findController.ts',
			'packages/workbench/src/vs/editor/contrib/find/browser/findModel.ts',
			'packages/workbench/src/vs/editor/contrib/gotoSymbol/browser/goToCommands.ts',
			'packages/workbench/src/vs/editor/contrib/gotoSymbol/browser/symbolNavigation.ts',
			'packages/workbench/src/vs/editor/contrib/hover/browser/hoverActions.ts',
			'packages/workbench/src/vs/editor/contrib/inlineCompletions/browser/structuredLogger.ts',
			'packages/workbench/src/vs/editor/contrib/inlineCompletions/browser/utils.ts',
			'packages/workbench/src/vs/editor/contrib/smartSelect/browser/smartSelect.ts',
			'packages/workbench/src/vs/editor/contrib/stickyScroll/browser/stickyScrollModelProvider.ts',
			'packages/workbench/src/vs/editor/contrib/unicodeHighlighter/browser/unicodeHighlighter.ts',
			'packages/workbench/src/vs/editor/contrib/wordHighlighter/browser/wordHighlighter.ts',
			'packages/workbench/src/vs/editor/standalone/common/monarch/monarchCommon.ts',
			'packages/workbench/src/vs/editor/standalone/common/monarch/monarchCompile.ts',
			'packages/workbench/src/vs/editor/standalone/common/monarch/monarchLexer.ts',
			'packages/workbench/src/vs/editor/standalone/common/monarch/monarchTypes.ts',
			'packages/workbench/src/vs/editor/contrib/inlineCompletions/browser/controller/commands.ts',
			'packages/workbench/src/vs/editor/contrib/inlineCompletions/browser/model/inlineCompletionsModel.ts',
			'packages/workbench/src/vs/editor/contrib/inlineCompletions/browser/model/typingSpeed.ts',
			'packages/workbench/src/vs/editor/contrib/inlineCompletions/test/browser/utils.ts',
			'packages/workbench/src/vs/editor/contrib/inlineCompletions/browser/view/ghostText/ghostTextView.ts',
			'packages/workbench/src/vs/editor/contrib/inlineCompletions/browser/view/inlineEdits/components/gutterIndicatorView.ts',
			'packages/workbench/src/vs/editor/contrib/inlineCompletions/browser/view/inlineEdits/inlineEditsViews/debugVisualization.ts',
			'packages/workbench/src/vs/editor/contrib/inlineCompletions/browser/view/inlineEdits/utils/utils.ts',
			// Workbench
			'packages/workbench/src/vs/workbench/api/browser/mainThreadChatSessions.ts',
			'packages/workbench/src/vs/workbench/api/common/extHost.api.impl.ts',
			'packages/workbench/src/vs/workbench/api/common/extHost.protocol.ts',
			'packages/workbench/src/vs/workbench/api/common/extHostChatSessions.ts',
			'packages/workbench/src/vs/workbench/api/common/extHostCodeInsets.ts',
			'packages/workbench/src/vs/workbench/api/common/extHostCommands.ts',
			'packages/workbench/src/vs/workbench/api/common/extHostConsoleForwarder.ts',
			'packages/workbench/src/vs/workbench/api/common/extHostDataChannels.ts',
			'packages/workbench/src/vs/workbench/api/common/extHostDebugService.ts',
			'packages/workbench/src/vs/workbench/api/common/extHostExtensionActivator.ts',
			'packages/workbench/src/vs/workbench/api/common/extHostExtensionService.ts',
			'packages/workbench/src/vs/workbench/api/common/extHostFileSystemConsumer.ts',
			'packages/workbench/src/vs/workbench/api/common/extHostFileSystemEventService.ts',
			'packages/workbench/src/vs/workbench/api/common/extHostLanguageFeatures.ts',
			'packages/workbench/src/vs/workbench/api/common/extHostLanguageModelTools.ts',
			'packages/workbench/src/vs/workbench/api/common/extHostMcp.ts',
			'packages/workbench/src/vs/workbench/api/common/extHostMemento.ts',
			'packages/workbench/src/vs/workbench/api/common/extHostMessageService.ts',
			'packages/workbench/src/vs/workbench/api/common/extHostNotebookDocument.ts',
			'packages/workbench/src/vs/workbench/api/common/extHostNotebookDocumentSaveParticipant.ts',
			'packages/workbench/src/vs/workbench/api/common/extHostRequireInterceptor.ts',
			'packages/workbench/src/vs/workbench/api/common/extHostRpcService.ts',
			'packages/workbench/src/vs/workbench/api/common/extHostSCM.ts',
			'packages/workbench/src/vs/workbench/api/common/extHostSearch.ts',
			'packages/workbench/src/vs/workbench/api/common/extHostStatusBar.ts',
			'packages/workbench/src/vs/workbench/api/common/extHostStoragePaths.ts',
			'packages/workbench/src/vs/workbench/api/common/extHostTelemetry.ts',
			'packages/workbench/src/vs/workbench/api/common/extHostTesting.ts',
			'packages/workbench/src/vs/workbench/api/common/extHostTextEditor.ts',
			'packages/workbench/src/vs/workbench/api/common/extHostTimeline.ts',
			'packages/workbench/src/vs/workbench/api/common/extHostTreeViews.ts',
			'packages/workbench/src/vs/workbench/api/common/extHostTypeConverters.ts',
			'packages/workbench/src/vs/workbench/api/common/extHostTypes.ts',
			'packages/workbench/src/vs/workbench/api/common/extHostTypes/es5ClassCompat.ts',
			'packages/workbench/src/vs/workbench/api/common/extHostTypes/location.ts',
			'packages/workbench/src/vs/workbench/api/common/extHostWebview.ts',
			'packages/workbench/src/vs/workbench/api/common/extHostWebviewMessaging.ts',
			'packages/workbench/src/vs/workbench/api/common/extHostWebviewPanels.ts',
			'packages/workbench/src/vs/workbench/api/common/extHostWebviewView.ts',
			'packages/workbench/src/vs/workbench/api/common/extHostWorkspace.ts',
			'packages/workbench/src/vs/workbench/api/common/extensionHostMain.ts',
			'packages/workbench/src/vs/workbench/api/node/extHostAuthentication.ts',
			'packages/workbench/src/vs/workbench/api/node/extHostCLIServer.ts',
			'packages/workbench/src/vs/workbench/api/node/extHostConsoleForwarder.ts',
			'packages/workbench/src/vs/workbench/api/node/extHostDownloadService.ts',
			'packages/workbench/src/vs/workbench/api/node/extHostExtensionService.ts',
			'packages/workbench/src/vs/workbench/api/node/extHostMcpNode.ts',
			'packages/workbench/src/vs/workbench/api/node/extensionHostProcess.ts',
			'packages/workbench/src/vs/workbench/api/node/proxyResolver.ts',
			'packages/workbench/src/vs/workbench/api/test/common/testRPCProtocol.ts',
			'packages/workbench/src/vs/workbench/api/worker/extHostConsoleForwarder.ts',
			'packages/workbench/src/vs/workbench/api/worker/extHostExtensionService.ts',
			'packages/workbench/src/vs/workbench/api/worker/extensionHostWorker.ts',
			'packages/workbench/src/vs/workbench/contrib/accessibility/browser/accessibilityConfiguration.ts',
			'packages/workbench/src/vs/workbench/contrib/accessibilitySignals/browser/commands.ts',
			'packages/workbench/src/vs/workbench/contrib/authentication/browser/actions/manageTrustedMcpServersForAccountAction.ts',
			'packages/workbench/src/vs/workbench/contrib/bulkEdit/browser/bulkTextEdits.ts',
			'packages/workbench/src/vs/workbench/contrib/bulkEdit/browser/preview/bulkEditPane.ts',
			'packages/workbench/src/vs/workbench/contrib/bulkEdit/browser/preview/bulkEditPreview.ts',
			'packages/workbench/src/vs/workbench/contrib/codeEditor/browser/inspectEditorTokens/inspectEditorTokens.ts',
			'packages/workbench/src/vs/workbench/contrib/codeEditor/browser/outline/documentSymbolsOutline.ts',
			'packages/workbench/src/vs/workbench/contrib/codeEditor/electron-browser/selectionClipboard.ts',
			'packages/workbench/src/vs/workbench/contrib/commands/common/commands.contribution.ts',
			'packages/workbench/src/vs/workbench/contrib/comments/browser/commentsTreeViewer.ts',
			'packages/workbench/src/vs/workbench/contrib/comments/browser/commentsView.ts',
			'packages/workbench/src/vs/workbench/contrib/comments/browser/reactionsAction.ts',
			'packages/workbench/src/vs/workbench/contrib/customEditor/browser/customEditorInputFactory.ts',
			'packages/workbench/src/vs/workbench/contrib/customEditor/browser/customEditors.ts',
			'packages/workbench/src/vs/workbench/contrib/customEditor/common/customEditor.ts',
			'packages/workbench/src/vs/workbench/contrib/debug/browser/debugActionViewItems.ts',
			'packages/workbench/src/vs/workbench/contrib/debug/browser/debugAdapterManager.ts',
			'packages/workbench/src/vs/workbench/contrib/debug/browser/debugCommands.ts',
			'packages/workbench/src/vs/workbench/contrib/debug/browser/debugConfigurationManager.ts',
			'packages/workbench/src/vs/workbench/contrib/debug/browser/debugEditorActions.ts',
			'packages/workbench/src/vs/workbench/contrib/debug/browser/debugEditorContribution.ts',
			'packages/workbench/src/vs/workbench/contrib/debug/browser/debugHover.ts',
			'packages/workbench/src/vs/workbench/contrib/debug/browser/debugService.ts',
			'packages/workbench/src/vs/workbench/contrib/debug/browser/debugSession.ts',
			'packages/workbench/src/vs/workbench/contrib/debug/browser/rawDebugSession.ts',
			'packages/workbench/src/vs/workbench/contrib/debug/browser/repl.ts',
			'packages/workbench/src/vs/workbench/contrib/debug/browser/replViewer.ts',
			'packages/workbench/src/vs/workbench/contrib/debug/browser/variablesView.ts',
			'packages/workbench/src/vs/workbench/contrib/debug/browser/watchExpressionsView.ts',
			'packages/workbench/src/vs/workbench/contrib/debug/common/abstractDebugAdapter.ts',
			'packages/workbench/src/vs/workbench/contrib/debug/common/debugger.ts',
			'packages/workbench/src/vs/workbench/contrib/debug/common/replModel.ts',
			'packages/workbench/src/vs/workbench/contrib/debug/test/common/mockDebug.ts',
			'packages/workbench/src/vs/workbench/contrib/editSessions/common/workspaceStateSync.ts',
			'packages/workbench/src/vs/workbench/contrib/editTelemetry/browser/helpers/documentWithAnnotatedEdits.ts',
			'packages/workbench/src/vs/workbench/contrib/editTelemetry/browser/helpers/utils.ts',
			'packages/workbench/src/vs/workbench/contrib/editTelemetry/browser/telemetry/arcTelemetrySender.ts',
			'packages/workbench/src/vs/workbench/contrib/extensions/browser/extensionEditor.ts',
			'packages/workbench/src/vs/workbench/contrib/extensions/browser/extensionRecommendationNotificationService.ts',
			'packages/workbench/src/vs/workbench/contrib/extensions/browser/extensions.contribution.ts',
			'packages/workbench/src/vs/workbench/contrib/extensions/browser/extensionsActions.ts',
			'packages/workbench/src/vs/workbench/contrib/extensions/browser/extensionsActivationProgress.ts',
			'packages/workbench/src/vs/workbench/contrib/extensions/browser/extensionsViewer.ts',
			'packages/workbench/src/vs/workbench/contrib/extensions/browser/extensionsViews.ts',
			'packages/workbench/src/vs/workbench/contrib/extensions/browser/extensionsWorkbenchService.ts',
			'packages/workbench/src/vs/workbench/contrib/extensions/common/extensions.ts',
			'packages/workbench/src/vs/workbench/contrib/extensions/electron-browser/runtimeExtensionsEditor.ts',
			'packages/workbench/src/vs/workbench/contrib/inlineChat/browser/inlineChatActions.ts',
			'packages/workbench/src/vs/workbench/contrib/inlineChat/browser/inlineChatController.ts',
			'packages/workbench/src/vs/workbench/contrib/inlineChat/browser/inlineChatStrategies.ts',
			'packages/workbench/src/vs/workbench/contrib/markdown/browser/markdownDocumentRenderer.ts',
			'packages/workbench/src/vs/workbench/contrib/markers/browser/markers.contribution.ts',
			'packages/workbench/src/vs/workbench/contrib/markers/browser/markersView.ts',
			'packages/workbench/src/vs/workbench/contrib/mergeEditor/browser/commands/commands.ts',
			'packages/workbench/src/vs/workbench/contrib/mergeEditor/browser/utils.ts',
			'packages/workbench/src/vs/workbench/contrib/mergeEditor/browser/view/editorGutter.ts',
			'packages/workbench/src/vs/workbench/contrib/mergeEditor/browser/view/mergeEditor.ts',
			'packages/workbench/src/vs/workbench/contrib/notebook/browser/contrib/clipboard/notebookClipboard.ts',
			'packages/workbench/src/vs/workbench/contrib/notebook/browser/contrib/find/notebookFind.ts',
			'packages/workbench/src/vs/workbench/contrib/notebook/browser/contrib/layout/layoutActions.ts',
			'packages/workbench/src/vs/workbench/contrib/notebook/browser/contrib/profile/notebookProfile.ts',
			'packages/workbench/src/vs/workbench/contrib/notebook/browser/contrib/troubleshoot/layout.ts',
			'packages/workbench/src/vs/workbench/contrib/notebook/browser/controller/chat/cellChatActions.ts',
			'packages/workbench/src/vs/workbench/contrib/notebook/browser/controller/coreActions.ts',
			'packages/workbench/src/vs/workbench/contrib/notebook/browser/controller/editActions.ts',
			'packages/workbench/src/vs/workbench/contrib/notebook/browser/controller/notebookIndentationActions.ts',
			'packages/workbench/src/vs/workbench/contrib/notebook/browser/controller/sectionActions.ts',
			'packages/workbench/src/vs/workbench/contrib/notebook/browser/diff/diffComponents.ts',
			'packages/workbench/src/vs/workbench/contrib/notebook/browser/diff/inlineDiff/notebookDeletedCellDecorator.ts',
			'packages/workbench/src/vs/workbench/contrib/notebook/browser/notebookBrowser.ts',
			'packages/workbench/src/vs/workbench/contrib/notebook/browser/outputEditor/notebookOutputEditor.ts',
			'packages/workbench/src/vs/workbench/contrib/notebook/browser/services/notebookEditorServiceImpl.ts',
			'packages/workbench/src/vs/workbench/contrib/notebook/browser/view/notebookCellList.ts',
			'packages/workbench/src/vs/workbench/contrib/notebook/browser/view/renderers/backLayerWebView.ts',
			'packages/workbench/src/vs/workbench/contrib/notebook/browser/view/renderers/webviewMessages.ts',
			'packages/workbench/src/vs/workbench/contrib/notebook/browser/view/renderers/webviewPreloads.ts',
			'packages/workbench/src/vs/workbench/contrib/notebook/browser/viewModel/markupCellViewModel.ts',
			'packages/workbench/src/vs/workbench/contrib/notebook/browser/viewParts/notebookEditorStickyScroll.ts',
			'packages/workbench/src/vs/workbench/contrib/notebook/browser/viewParts/notebookHorizontalTracker.ts',
			'packages/workbench/src/vs/workbench/contrib/notebook/browser/viewParts/notebookKernelQuickPickStrategy.ts',
			'packages/workbench/src/vs/workbench/contrib/notebook/common/model/notebookCellTextModel.ts',
			'packages/workbench/src/vs/workbench/contrib/notebook/common/model/notebookMetadataTextModel.ts',
			'packages/workbench/src/vs/workbench/contrib/notebook/common/model/notebookTextModel.ts',
			'packages/workbench/src/vs/workbench/contrib/notebook/common/notebookCommon.ts',
			'packages/workbench/src/vs/workbench/contrib/notebook/common/notebookEditorModelResolverServiceImpl.ts',
			'packages/workbench/src/vs/workbench/contrib/notebook/test/browser/testNotebookEditor.ts',
			'packages/workbench/src/vs/workbench/contrib/performance/electron-browser/startupProfiler.ts',
			'packages/workbench/src/vs/workbench/contrib/preferences/browser/preferences.contribution.ts',
			'packages/workbench/src/vs/workbench/contrib/preferences/browser/preferencesRenderers.ts',
			'packages/workbench/src/vs/workbench/contrib/preferences/browser/settingsEditor2.ts',
			'packages/workbench/src/vs/workbench/contrib/preferences/browser/settingsTree.ts',
			'packages/workbench/src/vs/workbench/contrib/preferences/browser/settingsTreeModels.ts',
			'packages/workbench/src/vs/workbench/contrib/remote/browser/tunnelView.ts',
			'packages/workbench/src/vs/workbench/contrib/search/browser/AISearch/aiSearchModel.ts',
			'packages/workbench/src/vs/workbench/contrib/search/browser/AISearch/aiSearchModelBase.ts',
			'packages/workbench/src/vs/workbench/contrib/search/browser/notebookSearch/notebookSearchModel.ts',
			'packages/workbench/src/vs/workbench/contrib/search/browser/notebookSearch/notebookSearchModelBase.ts',
			'packages/workbench/src/vs/workbench/contrib/search/browser/notebookSearch/searchNotebookHelpers.ts',
			'packages/workbench/src/vs/workbench/contrib/search/browser/replace.ts',
			'packages/workbench/src/vs/workbench/contrib/search/browser/replaceService.ts',
			'packages/workbench/src/vs/workbench/contrib/search/browser/searchActionsCopy.ts',
			'packages/workbench/src/vs/workbench/contrib/search/browser/searchActionsBase.ts',
			'packages/workbench/src/vs/workbench/contrib/search/browser/searchActionsFind.ts',
			'packages/workbench/src/vs/workbench/contrib/search/browser/searchActionsNav.ts',
			'packages/workbench/src/vs/workbench/contrib/search/browser/searchActionsRemoveReplace.ts',
			'packages/workbench/src/vs/workbench/contrib/search/browser/searchActionsTextQuickAccess.ts',
			'packages/workbench/src/vs/workbench/contrib/search/browser/searchActionsTopBar.ts',
			'packages/workbench/src/vs/workbench/contrib/search/browser/searchMessage.ts',
			'packages/workbench/src/vs/workbench/contrib/search/browser/searchResultsView.ts',
			'packages/workbench/src/vs/workbench/contrib/search/browser/searchTreeModel/fileMatch.ts',
			'packages/workbench/src/vs/workbench/contrib/search/browser/searchTreeModel/folderMatch.ts',
			'packages/workbench/src/vs/workbench/contrib/search/browser/searchTreeModel/searchModel.ts',
			'packages/workbench/src/vs/workbench/contrib/search/browser/searchTreeModel/searchResult.ts',
			'packages/workbench/src/vs/workbench/contrib/search/browser/searchTreeModel/searchTreeCommon.ts',
			'packages/workbench/src/vs/workbench/contrib/search/browser/searchTreeModel/textSearchHeading.ts',
			'packages/workbench/src/vs/workbench/contrib/search/browser/searchView.ts',
			'packages/workbench/src/vs/workbench/contrib/search/test/browser/mockSearchTree.ts',
			'packages/workbench/src/vs/workbench/contrib/searchEditor/browser/searchEditor.contribution.ts',
			'packages/workbench/src/vs/workbench/contrib/searchEditor/browser/searchEditorActions.ts',
			'packages/workbench/src/vs/workbench/contrib/searchEditor/browser/searchEditorInput.ts',
			'packages/workbench/src/vs/workbench/contrib/snippets/browser/commands/configureSnippets.ts',
			'packages/workbench/src/vs/workbench/contrib/snippets/browser/commands/insertSnippet.ts',
			'packages/workbench/src/vs/workbench/contrib/snippets/browser/snippetsService.ts',
			'packages/workbench/src/vs/workbench/contrib/testing/common/storedValue.ts',
			'packages/workbench/src/vs/workbench/contrib/testing/test/browser/testObjectTree.ts',
			'packages/workbench/src/vs/workbench/contrib/typeHierarchy/browser/typeHierarchy.contribution.ts',
			'packages/workbench/src/vs/workbench/contrib/typeHierarchy/common/typeHierarchy.ts',
			'packages/workbench/src/vs/workbench/contrib/webview/browser/overlayWebview.ts',
			'packages/workbench/src/vs/workbench/contrib/webview/browser/webview.ts',
			'packages/workbench/src/vs/workbench/contrib/webview/browser/webviewElement.ts',
			'packages/workbench/src/vs/workbench/contrib/webviewPanel/browser/webviewEditor.ts',
			'packages/workbench/src/vs/workbench/contrib/webviewPanel/browser/webviewEditorInputSerializer.ts',
			'packages/workbench/src/vs/workbench/contrib/webviewPanel/browser/webviewWorkbenchService.ts',
			'packages/workbench/src/vs/workbench/contrib/welcomeGettingStarted/browser/gettingStartedService.ts',
			'packages/workbench/src/vs/workbench/contrib/welcomeWalkthrough/browser/walkThroughPart.ts',
			'packages/workbench/src/vs/workbench/services/authentication/common/authentication.ts',
			'packages/workbench/src/vs/workbench/services/authentication/test/browser/authenticationQueryServiceMocks.ts',
			'packages/workbench/src/vs/workbench/services/commands/common/commandService.ts',
			'packages/workbench/src/vs/workbench/services/configurationResolver/common/configurationResolver.ts',
			'packages/workbench/src/vs/workbench/services/configurationResolver/common/configurationResolverExpression.ts',
			'packages/workbench/src/vs/workbench/services/extensions/common/extensionHostManager.ts',
			'packages/workbench/src/vs/workbench/services/extensions/common/extensionsRegistry.ts',
			'packages/workbench/src/vs/workbench/services/extensions/common/lazyPromise.ts',
			'packages/workbench/src/vs/workbench/services/extensions/common/polyfillNestedWorker.protocol.ts',
			'packages/workbench/src/vs/workbench/services/extensions/common/rpcProtocol.ts',
			'packages/workbench/src/vs/workbench/services/extensions/worker/polyfillNestedWorker.ts',
			'packages/workbench/src/vs/workbench/services/keybinding/browser/keybindingService.ts',
			'packages/workbench/src/vs/workbench/services/keybinding/browser/keyboardLayoutService.ts',
			'packages/workbench/src/vs/workbench/services/keybinding/common/keybindingEditing.ts',
			'packages/workbench/src/vs/workbench/services/keybinding/common/keymapInfo.ts',
			'packages/workbench/src/vs/workbench/services/language/common/languageService.ts',
			'packages/workbench/src/vs/workbench/services/outline/browser/outline.ts',
			'packages/workbench/src/vs/workbench/services/outline/browser/outlineService.ts',
			'packages/workbench/src/vs/workbench/services/preferences/common/preferences.ts',
			'packages/workbench/src/vs/workbench/services/preferences/common/preferencesModels.ts',
			'packages/workbench/src/vs/workbench/services/preferences/common/preferencesValidation.ts',
			'packages/workbench/src/vs/workbench/services/remote/common/tunnelModel.ts',
			'packages/workbench/src/vs/workbench/services/search/common/replace.ts',
			'packages/workbench/src/vs/workbench/services/search/common/search.ts',
			'packages/workbench/src/vs/workbench/services/search/common/searchExtConversionTypes.ts',
			'packages/workbench/src/vs/workbench/services/search/common/searchExtTypes.ts',
			'packages/workbench/src/vs/workbench/services/search/node/fileSearch.ts',
			'packages/workbench/src/vs/workbench/services/search/node/rawSearchService.ts',
			'packages/workbench/src/vs/workbench/services/search/node/ripgrepTextSearchEngine.ts',
			'packages/workbench/src/vs/workbench/services/textMate/common/TMGrammarFactory.ts',
			'packages/workbench/src/vs/workbench/services/themes/browser/fileIconThemeData.ts',
			'packages/workbench/src/vs/workbench/services/themes/browser/productIconThemeData.ts',
			'packages/workbench/src/vs/workbench/services/themes/common/colorThemeData.ts',
			'packages/workbench/src/vs/workbench/services/themes/common/plistParser.ts',
			'packages/workbench/src/vs/workbench/services/themes/common/themeExtensionPoints.ts',
			'packages/workbench/src/vs/workbench/services/themes/common/workbenchThemeService.ts',
			'packages/workbench/src/vs/workbench/test/browser/workbenchTestServices.ts',
			'packages/workbench/src/vs/workbench/test/common/workbenchTestServices.ts',
			'packages/workbench/src/vs/workbench/test/electron-browser/workbenchTestServices.ts',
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
			'packages/workbench/src/vs/**/*.test.ts'
		],
		rules: {
			'local/code-ensure-no-disposables-leak-in-test': [
				'warn',
				{
					// Files should (only) be removed from the list they adopt the leak detector
					'exclude': [
						'packages/workbench/src/vs/workbench/services/userActivity/test/browser/domActivityTracker.test.ts',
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
			'packages/workbench/extensions/git/src/**/*.ts',
		],
		ignores: [
			'packages/workbench/extensions/git/src/api/git.constants.ts',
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
			'packages/workbench/src/**/{common,browser}/**/*.ts'
		],
		rules: {
			'local/code-amd-node-module': 'warn'
		}
	},
	// node/electron layer
	{
		files: [
			'packages/workbench/src/*.ts',
			'packages/workbench/src/**/{node,electron-main,electron-utility}/**/*.ts'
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
			'packages/workbench/src/vs/code/electron-main/**/*.ts',
			'packages/workbench/src/vs/code/node/**/*.ts',
			'packages/workbench/src/vs/platform/*/electron-main/**/*.ts',
			'packages/workbench/src/vs/platform/*/node/**/*.ts',
		],
		rules: {
			'local/code-no-static-node-module-import': [
				'error',
				// Files that run in separate processes, not on the electron-main startup path
				'packages/workbench/src/vs/platform/agentHost/node/**/*.ts',
				'packages/workbench/src/vs/platform/files/node/watcher/**/*.ts',
				'packages/workbench/src/vs/platform/terminal/node/**/*.ts',
				// Files that use small, safe modules
				'packages/workbench/src/vs/platform/environment/node/argv.ts',
			]
		}
	},
	// browser/electron-browser layer
	{
		files: [
			'packages/workbench/src/**/{browser,electron-browser}/**/*.ts'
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
			'packages/workbench/src/**/electron-utility/**/*.ts'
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
			'packages/workbench/src/**/*.ts'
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
				// e.g. 'packages/workbench/src/vs/base/~' will be expanded to:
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
				// layers that can be used e.g. 'packages/workbench/src/vs/base/electron-browser' will be able
				// to import '{common,browser,electron-sanbox}', etc.
				//
				// It is possible to use /~ in the restrictions property even without using it in
				// the target property by adding a layer property.
				{
					'target': 'packages/workbench/src/vs/base/~',
					'restrictions': [
						'vs/base/~'
					]
				},
				{
					'target': 'packages/workbench/src/vs/base/parts/*/~',
					'restrictions': [
						'vs/base/~',
						'vs/base/parts/*/~'
					]
				},
				{
					'target': 'packages/workbench/src/vs/platform/agentHost/node/diffWorkerMain.ts',
					'layer': 'node',
					'restrictions': [
						'vs/base/~',
						'vs/base/parts/*/~',
						'vs/platform/*/~',
						'vs/editor/common/diff/**', // diffing logic used by the agent host
					]
				},
				{
					'target': 'packages/workbench/src/vs/platform/agentHost/~',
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
					'target': 'packages/workbench/src/vs/platform/*/~',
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
					'target': 'packages/workbench/src/vs/editor/~',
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
					'target': 'packages/workbench/src/vs/editor/contrib/*/~',
					'restrictions': [
						'vs/base/~',
						'vs/base/parts/*/~',
						'vs/platform/*/~',
						'vs/editor/~',
						'vs/editor/contrib/*/~'
					]
				},
				{
					'target': 'packages/workbench/src/vs/editor/standalone/~',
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
					'target': 'packages/workbench/src/vs/editor/editor.all.ts',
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
					'target': 'packages/workbench/src/vs/editor/editor.worker.start.ts',
					'layer': 'worker',
					'restrictions': [
						'vs/base/~',
						'vs/base/parts/*/~',
						'vs/platform/*/~',
						'vs/editor/~'
					]
				},
				{
					'target': 'packages/workbench/src/vs/editor/{editor.api.ts,editor.main.ts}',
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
					// precede 'packages/workbench/src/vs/workbench/~', which also matches them; the first matching target
					// wins.
					'target': 'packages/workbench/src/vs/workbench/test/browser/componentFixtures/**',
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
					'target': 'packages/workbench/src/vs/workbench/~',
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
					'target': 'packages/workbench/src/vs/workbench/api/~',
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
					'target': 'packages/workbench/src/vs/workbench/services/*/~',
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
					'target': 'packages/workbench/src/vs/workbench/contrib/sessions/providers/*/~',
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
					'target': 'packages/workbench/src/vs/workbench/contrib/sessions/~',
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
					'target': 'packages/workbench/src/vs/workbench/contrib/*/~',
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
					'target': 'packages/workbench/src/vs/workbench/contrib/terminalContrib/*/~',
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
					'target': 'packages/workbench/src/vs/code/~',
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
					'target': 'packages/workbench/src/vs/workbench/contrib/terminal/terminal.all.ts',
					'layer': 'browser',
					'restrictions': [
						'vs/workbench/contrib/**'
					]
				},
				{
					'target': 'packages/workbench/src/vs/workbench/contrib/terminal/terminalContribChatExports.ts',
					'layer': 'browser',
					'restrictions': [
						'vs/workbench/contrib/terminalContrib/*/~'
					]
				},
				{
					'target': 'packages/workbench/src/vs/workbench/contrib/terminal/terminalContribExports.ts',
					'layer': 'browser',
					'restrictions': [
						'vs/platform/*/~',
						'vs/workbench/contrib/terminalContrib/*/~'
					]
				},
				{
					'target': 'packages/workbench/src/vs/workbench/workbench.common.main.ts',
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
					'target': 'packages/workbench/src/vs/workbench/workbench.desktop.main.ts',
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
					'target': 'packages/workbench/src/vs/amdX.ts',
					'restrictions': [
						'vs/base/common/*'
					]
				},
				{
					'target': 'packages/workbench/src/vs/{monaco.d.ts,nls.ts}',
					'restrictions': []
				},
				{
					'target': 'packages/workbench/src/vscode-dts/**',
					'restrictions': []
				},
				{
					'target': 'packages/workbench/src/vs/nls.ts',
					'restrictions': [
						'vs/*'
					]
				},
				{
					'target': 'packages/workbench/src/{bootstrap-cli.ts,bootstrap-esm.ts,bootstrap-fork.ts,bootstrap-import.ts,bootstrap-meta.ts,bootstrap-node.ts,bootstrap-server.ts,cli.ts,main.ts,mainImpl.ts}',
					'restrictions': [
						'vs/**/common/*',
						'vs/**/node/*',
						'vs/nls.js',
						'packages/workbench/src/*.js',
						'*' // node.js
					]
				},
			]
		}
	},
	{
		files: [
			'packages/workbench/test/**/*.ts'
		],
		rules: {
			'local/code-import-patterns': [
				'warn',
				{
					'target': 'packages/workbench/test/smoke/**',
					'restrictions': [
						'packages/workbench/test/automation',
						'packages/workbench/test/smoke/**',
						'@vscode/*',
						'@parcel/*',
						'@playwright/*',
						'*' // node modules
					]
				},
				{
					'target': 'packages/workbench/test/sanity/**',
					'restrictions': [
						'packages/workbench/test/sanity/**',
						'*' // node modules
					]
				},
				{
					'target': 'packages/workbench/test/automation/**',
					'restrictions': [
						'packages/workbench/test/automation/**',
						'@vscode/*',
						'@parcel/*',
						'playwright-core/**',
						'@playwright/*',
						'*' // node modules
					]
				},
				{
					'target': 'packages/workbench/test/integration/**',
					'restrictions': [
						'packages/workbench/test/integration/**',
						'@vscode/*',
						'@parcel/*',
						'@playwright/*',
						'*' // node modules
					]
				},
				{
					'target': 'packages/workbench/test/unit/**',
					'restrictions': [
						'packages/workbench/test/unit/**',
						'*' // node modules
					]
				},
				{
					'target': 'packages/workbench/test/monaco/**',
					'restrictions': [
						'packages/workbench/test/monaco/**',
						'@vscode/*',
						'@parcel/*',
						'@playwright/*',
						'*' // node modules
					]
				},
				{
					'target': 'packages/workbench/test/scenario/**',
					'restrictions': [
						'packages/workbench/test/automation',
						'packages/workbench/test/scenario/**',
						'@vscode/*',
						'@parcel/*',
						'@playwright/*',
						'*' // node modules
					]
				},
				{
					'target': 'packages/workbench/test/componentFixtures/playwright/**',
					'restrictions': [
						'packages/workbench/test/componentFixtures/playwright/**',
						'@playwright/*',
						'*' // node modules
					]
				}
			]
		}
	},
	{
		files: ['packages/workbench/src/vs/**/*.ts'],
		rules: {
			'local/code-no-legacy-notification-parsing': ['error', {
				allowedFiles: [
					'packages/workbench/src/vs/workbench/api/browser/mainThreadMessageService.ts',
					'packages/workbench/src/vs/workbench/api/browser/mainThreadProgress.ts',
					'packages/workbench/src/vs/platform/notification/test/common/notificationMessage.test.ts',
					'packages/workbench/src/vs/workbench/test/common/notifications.test.ts',
					'packages/workbench/src/vs/workbench/test/browser/notificationsList.test.ts',
					'packages/workbench/src/vs/workbench/services/progress/test/browser/progressService.test.ts',
				],
			}],
		},
	},
	{
		// `IAgentSessionsService` and the agent sessions model are provider-internal
		// to Copilot. Only the Copilot chat sessions provider may consume them; the
		// rest of the Agents window (sessions workbench) must stay provider-agnostic.
		files: [
			'packages/workbench/src/vs/workbench/contrib/sessions/**/*.ts',
			'packages/workbench/src/vs/workbench/contrib/sessionChanges/**/*.ts',
			'packages/workbench/src/vs/workbench/services/sessions/**/*.ts',
			'packages/workbench/src/vs/workbench/browser/parts/sessions/**/*.ts'
		],
		ignores: [
			'packages/workbench/src/vs/workbench/contrib/sessions/providers/copilotChatSessions/**/*.ts'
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
			'packages/workbench/src/vs/workbench/contrib/chat/**/*.ts'
		],
		ignores: [
			// Existing violations; remove entries as they are fixed (https://github.com/microsoft/vscode/issues/346756)
			'packages/workbench/src/vs/workbench/contrib/chat/browser/agentSessions/agentHost/agentHostCustomizationService.ts',
			'packages/workbench/src/vs/workbench/contrib/chat/browser/chatTipCatalog.ts',
			'packages/workbench/src/vs/workbench/contrib/chat/test/browser/chatTipService.test.ts',
			'packages/workbench/src/vs/workbench/contrib/chat/test/browser/widget/chatContentParts/chatToolAuthenticationSubPart.test.ts'
		],
		rules: {
			'local/code-no-restricted-path-imports': [
				'error',
				{
					'paths': [
						{
							'pattern': 'packages/workbench/src/vs/workbench/contrib/sessions/**',
							'message': 'contrib/chat must not import from contrib/sessions: Sessions depends on chat, never the reverse. See https://github.com/microsoft/vscode/issues/346756'
						}
					]
				}
			]
		}
	},
	{
		files: [
			'packages/workbench/src/vs/workbench/contrib/notebook/browser/view/renderers/*.ts'
		],
		rules: {
			'local/code-no-runtime-import': [
				'error',
				{
					'packages/workbench/src/vs/workbench/contrib/notebook/browser/view/renderers/webviewPreloads.ts': [
						'**/*'
					]
				}
			],
			'local/code-limited-top-functions': [
				'error',
				{
					'packages/workbench/src/vs/workbench/contrib/notebook/browser/view/renderers/webviewPreloads.ts': [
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
			'packages/workbench/src/vs/workbench/contrib/terminal/**/*.ts',
			'packages/workbench/src/vs/workbench/contrib/terminalContrib/**/*.ts',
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
			'packages/workbench/extensions/**/*.{ts,tsx}',
		],
		ignores: [
			'packages/workbench/extensions/**/*.test.ts',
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
			'packages/workbench/extensions/markdown-language-features/**/*.ts',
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
			'packages/workbench/extensions/markdown-language-features/src/**/*.ts',
			'packages/workbench/extensions/markdown-language-features/notebook/**/*.ts',
			'packages/workbench/extensions/markdown-language-features/preview-src/**/*.ts',
			'packages/workbench/extensions/mermaid-markdown-features/preview-src/chat/**/*.ts',
			'packages/workbench/extensions/mermaid-markdown-features/src/**/*.ts',
			'packages/workbench/extensions/simple-browser/**/*.ts',
			'packages/workbench/extensions/typescript-language-features/**/*.ts',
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
			'packages/workbench/src/**/test/**/*.ts',
			'packages/workbench/extensions/**/test/**/*.ts',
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
			'packages/workbench/src/vs/workbench/services/dshSurface/**/*.ts',
			'packages/workbench/src/vs/workbench/contrib/dsh/**/*.ts',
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
			'packages/workbench/src/vs/platform/dsh/**/*.ts',
			'packages/workbench/src/vs/workbench/contrib/dsh/**/*.ts',
			'packages/workbench/src/vs/workbench/services/dsh*/**/*.ts',
			// DSH product hooks that live beside a stock service (thin keybinding hook).
			'packages/workbench/src/vs/workbench/services/**/dsh*.ts',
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
	// `packages/workbench` and the root `src/` are the SAME side (§3.2 P1: the engine
	// stays at the root until P2 moves it into packages/workbench), so ide <-> src is
	// allowed and is deliberately not restricted here.
	// `packages/host/src/adapters/dsh-channel/paths.ts` is the protocol generated artifact and is
	// excluded from the host block.
	{
		name: 'dsh-ide-module-boundary-ide',
		files: [
			'packages/workbench/src/**/*.ts',
			'packages/workbench/src/**/*.tsx',
			'packages/workbench/src/**/*.mts',
			'packages/workbench/src/**/*.cts',
			'packages/workbench/**/*.ts',
			'packages/workbench/**/*.tsx',
			'packages/workbench/**/*.mts',
			'packages/workbench/**/*.cts',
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
		ignores: ['packages/host/src/adapters/dsh-channel/paths.ts'],
		rules: {
			'no-restricted-imports': [
				2,
				{
					'patterns': [
						{
							'group': ['**/src/vs/**', '**/src/**', '**/packages/workbench/**', 'vs/**', 'dsh-ide-workbench', 'dsh-ide-workbench/*', '@deepseek-ai/dsh-ide-workbench', '@deepseek-ai/dsh-ide-workbench/*'],
							'message': 'Host module must not import the IDE module (architecture §2.2). Cross the wire protocol in adapters/dsh-channel/paths.ts (generated from dshProtocol.ts) instead.'
						}
					]
				}
			],
			'local/code-no-restricted-path-imports': [
				'error',
				{
					'paths': [
						{
							'pattern': 'packages/workbench/src/**',
							'message': 'Host module must not import the IDE module by relative path (architecture §2.2 boundary 1 / T2 R-29).'
						},
						{
							'pattern': 'packages/workbench/**',
							'message': 'Host module must not import the IDE module by relative path (architecture §2.2 boundary 1 / T2 R-29).'
						}
					]
				}
			]
		},
	},
];
