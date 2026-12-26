# 上游登记表（机器生成，请勿手改）

> 由 `node scripts/gen-upstream-registry.mjs` 从 `dsh/upstream.lock.json`、`dsh/workbench-overlays/manifest.json`、
> `dsh/ide-overlays/client-overlays.json` 生成；门禁 G8 `registry-fresh` 用 `--check` 校验一致性。
> 任何改动请改声明（manifest / lock / 声明文件），再重新生成本表。

## 1. 上游指针（lock）

| 上游 | tag | commit | cache / source |
| --- | --- | --- | --- |
| microsoft/vscode (workbench) | 1.151.1 | 5333c1dd678257d8b3d71cbd683e0923ad2d3d0d | .build/vscode-upstream/1.151.1 |
| microsoft/vscode (完整源码) | 1.151.1 | 5333c1dd678257d8b3d71cbd683e0923ad2d3d0d | D:/vscode |
| deepseek-harness (client) | dsh-v0.4.0-alpha.2 | 22f5e5ba5fe4990824a6d5101e75d752763d9ac0 | dsh/client（overlay 24 包） |

## 2. Overlay 五桶与预算

| 桶 | 计数 | 说明 |
| --- | --- | --- |
| prune | 2137 globs | 整块裁掉的上游区域，上游改动自动忽略 |
| transform | 21 条 / 136 targets | 构建期确定性改写，命中数必须等于期望值 |
| new-files | （目录扫描） | 上游不存在的路径，天然零冲突 |
| patch | 374 文件 | 共 36351 行改动（+/-） |
| fork | 13 文件 | 整文件替换，单独限量 |

### 四条棘轮（只降不升）

| 轴 | 当前 | 上限 | 状态 |
| --- | --- | --- | --- |
| patch 覆盖的上游文件数 | 374 | 374 | ✅ 374 ≤ 374 |
| 高改动区 patch 数（chat / agentHost / agents） | 196 | 196 | ✅ 196 ≤ 196 |
| fork 文件数 | 13 | 13 | ✅ 13 ≤ 13 |
| patch 总行数 | 36351 | 36351 | ✅ 36351 ≤ 36351 |

出口目标：patch ≤ 40 文件、高改动区 patch ≤ 0。

## 3. patch 清单

| id | target | reason | owner | lastVerifiedTag |
| --- | --- | --- | --- | --- |
| 000 | build/.moduleignore | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 019 | build/checker/layersChecker.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 020 | build/checksums/electron.txt | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 026 | build/filters.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 027 | build/gulpfile.editor.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 028 | build/gulpfile.extensions.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 029 | build/gulpfile.hygiene.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 031 | build/gulpfile.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 032 | build/gulpfile.vscode.linux.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 033 | build/gulpfile.vscode.ts | local workbench customization (fat-fork migration seed) + node-pty 1.2 prebuilds layout: unpack win32-x64 prebuilds (.node/.dll/.exe) out of node_modules.asar (conpty.node LoadLibrary); paired with 000 narrowing .moduleignore so prebuilds/win32-x64 survives | dsh-ide | 1.151.1 |
| 034 | build/gulpfile.vscode.win32.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 035 | build/hygiene.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 039 | build/lib/changedFiles.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 041 | build/lib/compilation.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 044 | build/lib/electron.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 047 | build/lib/esbuild.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 049 | build/lib/extensions.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 052 | build/lib/gulp/facade.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 053 | build/lib/i18n.resources.json | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 054 | build/lib/i18n.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 061 | build/lib/stylelint/validateHasSelectors.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 079 | src/vs/workbench/services/workspaces/common/workspaceTrust.ts | workspace trust agent-host helpers: local inert stubs replacing pruned agentHost exports | dsh-ide | 1.151.1 |
| 084 | build/lib/tsb/transpiler.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 086 | build/lib/util.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 089 | build/next/build-fast.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 090 | build/next/index.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 092 | build/next/resources.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 093 | build/next/standalone.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 100 | build/next/transpile.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 103 | build/npm/dirs.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 106 | build/npm/pnpm/nativeBuildEnv.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 107 | build/npm/postinstall.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 108 | build/npm/preinstall.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 110 | build/oxlint.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 111 | build/package.json | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 112 | build/pnpm-lock.yaml | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 114 | build/stylelint.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 115 | build/vite/vite.config.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 116 | build/win32/code.iss | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 117 | extensions/debug-server-ready/src/extension.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 118 | extensions/git/src/main.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 119 | extensions/github-authentication/package.json | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 120 | extensions/github-authentication/src/extension.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 124 | extensions/microsoft-authentication/package.json | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 125 | extensions/microsoft-authentication/src/extension.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 128 | extensions/simple-browser/package.json | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 129 | extensions/simple-browser/src/extension.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 132 | extensions/theme-defaults/package.json | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 155 | src/bootstrap-esm.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 157 | src/mainImpl.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 159 | src/tsconfig.json | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 160 | src/tsec.exemptions.json | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 161 | src/vs/amdX.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 162 | src/vs/base/browser/ui/actionbar/actionbar.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 163 | src/vs/base/browser/ui/sash/sash.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 164 | src/vs/base/browser/ui/splitview/splitview.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 165 | src/vs/base/common/product.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 166 | src/vs/base/node/id.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 169 | src/vs/base/parts/sandbox/electron-browser/preload.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 172 | src/vs/code/electron-browser/workbench/workbench-dev.html | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 173 | src/vs/code/electron-browser/workbench/workbench.html | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 174 | src/vs/code/electron-main/app.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 175 | src/vs/code/electron-utility/sharedProcess/sharedProcessMain.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 176 | src/vs/code/node/cliProcessMain.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 177 | src/vs/editor/common/diff/externalLinesDiffComputer.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 179 | src/vs/platform/agentPlugins/common/pluginParsers.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 181 | src/vs/platform/chat/common/agentsWindowInvitation.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 182 | src/vs/platform/chat/common/chatSessionHistory.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 183 | src/vs/platform/chat/common/chatSettings.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 184 | src/vs/platform/customizationMarketplace/common/customizationMarketplaceSources.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 186 | src/vs/platform/customizationMarketplace/electron-browser/customizationMarketplaceService.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 190 | src/vs/platform/dialogs/electron-browser/dialog.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 191 | src/vs/platform/dnd/browser/dnd.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 196 | src/vs/platform/extensionManagement/common/extensionGalleryService.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 198 | src/vs/platform/extensionManagement/common/extensionsScannerService.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 200 | src/vs/platform/extensionResourceLoader/common/extensionResourceLoader.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 203 | src/vs/platform/extensions/common/extensionsApiProposals.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 206 | src/vs/platform/instantiation/common/extensions.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 209 | src/vs/platform/launch/electron-main/launchMainService.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 210 | src/vs/platform/localTranscription/node/localTranscriptionService.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 211 | src/vs/platform/mcp/common/allowedMcpServers.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 214 | src/vs/platform/mcp/common/mcpManagement.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 215 | src/vs/platform/mcp/common/mcpManagementService.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 216 | src/vs/platform/mcp/common/mcpPlatformTypes.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 217 | src/vs/platform/mcp/common/mcpResourceScannerService.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 224 | src/vs/platform/native/electron-main/auth.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 225 | src/vs/platform/native/electron-main/nativeHostMainService.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 226 | src/vs/platform/onboarding/electron-main/onboardingTryoutHandoff.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 228 | src/vs/platform/policy/node/nativePolicyService.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 229 | src/vs/platform/product/common/product.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 230 | src/vs/platform/protocol/electron-main/protocolMainService.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 236 | src/vs/platform/userDataSync/common/userDataSyncResourceProvider.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 240 | src/vs/platform/windows/electron-main/windows.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 241 | src/vs/platform/windows/electron-main/windowsMainService.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 242 | src/vs/platform/workspaces/electron-main/workspacesHistoryMainService.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 243 | src/vs/workbench/api/browser/extensionHost.contribution.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 244 | src/vs/workbench/api/browser/mainThreadAuthentication.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 247 | src/vs/workbench/api/browser/mainThreadEditorTabs.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 248 | src/vs/workbench/api/common/extHost.api.impl.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 250 | src/vs/workbench/api/common/extHost.protocol.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 254 | src/vs/workbench/api/common/extHostTypeConverters.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 259 | src/vs/workbench/browser/actions/helpActions.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 261 | src/vs/workbench/browser/actions/quickAccessActions.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 262 | src/vs/workbench/browser/layout.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 263 | src/vs/workbench/browser/media/floatingPanels.css | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 264 | src/vs/workbench/browser/parts/auxiliarybar/auxiliaryBarPart.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 265 | src/vs/workbench/browser/parts/editor/editorGroupWatermark.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 266 | src/vs/workbench/browser/parts/editor/editorPart.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 267 | src/vs/workbench/browser/parts/editor/media/editorgroupview.css | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 272 | src/vs/workbench/browser/parts/globalCompositeBar.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 273 | src/vs/workbench/browser/parts/media/globalCompositeBar.css | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 274 | src/vs/workbench/browser/parts/titlebar/commandCenterControl.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 275 | src/vs/workbench/browser/parts/titlebar/media/titlebarpart.css | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 276 | src/vs/workbench/browser/parts/titlebar/titlebarPart.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 277 | src/vs/workbench/browser/parts/titlebar/windowTitle.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 278 | src/vs/workbench/browser/parts/views/treeView.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 279 | src/vs/workbench/browser/workbench.contribution.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 280 | src/vs/workbench/browser/workbench.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 281 | src/vs/workbench/contrib/authentication/browser/actions/manageAccountsAction.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 282 | src/vs/workbench/contrib/authentication/browser/authentication.contribution.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 283 | src/vs/workbench/contrib/chat/browser/accessibility/chatAccessibilityProvider.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 285 | src/vs/workbench/contrib/chat/browser/actions/chatActions.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 287 | src/vs/workbench/contrib/chat/browser/actions/chatContext.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 289 | src/vs/workbench/contrib/chat/browser/actions/chatExecuteActions.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 290 | src/vs/workbench/contrib/chat/browser/actions/chatTitleActions.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 291 | src/vs/workbench/contrib/chat/browser/actions/chatToolPicker.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 294 | src/vs/workbench/contrib/chat/browser/agentSessions/agentHost/agentHostCustomizationService.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 301 | src/vs/workbench/contrib/chat/browser/attachments/chatAttachmentResolveService.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 302 | src/vs/workbench/contrib/chat/browser/attachments/chatAttachmentWidgetRegistry.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 303 | src/vs/workbench/contrib/chat/browser/attachments/chatAttachmentWidgets.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 304 | src/vs/workbench/contrib/chat/browser/attachments/chatDynamicVariables.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 305 | src/vs/workbench/contrib/chat/browser/attachments/chatImageGlyphSurface.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 306 | src/vs/workbench/contrib/chat/browser/attachments/chatImageReveal.css | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 307 | src/vs/workbench/contrib/chat/browser/attachments/chatImageReveal.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 308 | src/vs/workbench/contrib/chat/browser/attachments/chatImageTextures.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 309 | src/vs/workbench/contrib/chat/browser/attachments/chatImplicitContext.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 310 | src/vs/workbench/contrib/chat/browser/attachments/chatScreenshotContext.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 311 | src/vs/workbench/contrib/chat/browser/attachments/chatVariables.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 312 | src/vs/workbench/contrib/chat/browser/attachments/chatWidgetPasteTarget.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 313 | src/vs/workbench/contrib/chat/browser/attachments/implicitContextAttachment.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 316 | src/vs/workbench/contrib/chat/browser/chat.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 317 | src/vs/workbench/contrib/chat/browser/chatArtifactPillSource.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 319 | src/vs/workbench/contrib/chat/browser/chatEditing/chatEditingActions.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 324 | src/vs/workbench/contrib/chat/browser/chatEditing/chatEditingEditorContextKeys.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 335 | src/vs/workbench/contrib/chat/browser/chatImageCarouselService.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 336 | src/vs/workbench/contrib/chat/browser/chatImageUtils.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 339 | src/vs/workbench/contrib/chat/browser/chatOutline.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 340 | src/vs/workbench/contrib/chat/browser/chatOutputItemRenderer.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 345 | src/vs/workbench/contrib/chat/browser/chatRequestText.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 350 | src/vs/workbench/contrib/chat/browser/chatSubmitRequestHandlerService.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 351 | src/vs/workbench/contrib/chat/browser/chatTipCatalog.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 352 | src/vs/workbench/contrib/chat/browser/chatTipService.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 356 | src/vs/workbench/contrib/chat/browser/copilotCliEventsUri.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 357 | src/vs/workbench/contrib/chat/browser/editorChatResponseFileChangesService.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 361 | src/vs/workbench/contrib/chat/browser/planReviewFeedback/planReviewFeedbackService.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 365 | src/vs/workbench/contrib/chat/browser/promptSyntax/attachInstructionsAction.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 367 | src/vs/workbench/contrib/chat/browser/promptSyntax/newPromptFileActions.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 370 | src/vs/workbench/contrib/chat/browser/promptSyntax/promptFileRewriter.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 381 | src/vs/workbench/contrib/chat/browser/speechToText/chatSpeechToTextService.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 382 | src/vs/workbench/contrib/chat/browser/speechToText/dictationDownloadRing.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 383 | src/vs/workbench/contrib/chat/browser/speechToText/dictationSession.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 388 | src/vs/workbench/contrib/chat/browser/tools/toolSetsContribution.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 390 | src/vs/workbench/contrib/chat/browser/widget/chatClipboard.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 391 | src/vs/workbench/contrib/chat/browser/widget/chatContentMarkdownRenderer.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 392 | src/vs/workbench/contrib/chat/browser/widget/chatContentParts/chatAgentMergeContentPart.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 393 | src/vs/workbench/contrib/chat/browser/widget/chatContentParts/chatAnonymousRateLimitedPart.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 394 | src/vs/workbench/contrib/chat/browser/widget/chatContentParts/chatAttachmentsContentPart.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 395 | src/vs/workbench/contrib/chat/browser/widget/chatContentParts/chatAutoModeResolutionContentPart.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 396 | src/vs/workbench/contrib/chat/browser/widget/chatContentParts/chatChangesSummaryPart.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 397 | src/vs/workbench/contrib/chat/browser/widget/chatContentParts/chatConfirmationWidget.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 398 | src/vs/workbench/contrib/chat/browser/widget/chatContentParts/chatContentParts.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 399 | src/vs/workbench/contrib/chat/browser/widget/chatContentParts/chatElicitationContentPart.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 400 | src/vs/workbench/contrib/chat/browser/widget/chatContentParts/chatErrorContentPart.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 401 | src/vs/workbench/contrib/chat/browser/widget/chatContentParts/chatExternalEditContentPart.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 402 | src/vs/workbench/contrib/chat/browser/widget/chatContentParts/chatImageGenerationBatchPart.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 403 | src/vs/workbench/contrib/chat/browser/widget/chatContentParts/chatInlineAnchorWidget.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 404 | src/vs/workbench/contrib/chat/browser/widget/chatContentParts/chatMarkdownContentPart.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 405 | src/vs/workbench/contrib/chat/browser/widget/chatContentParts/chatMarkdownDecorationsRenderer.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 406 | src/vs/workbench/contrib/chat/browser/widget/chatContentParts/chatMarkdownTableScrolling.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 407 | src/vs/workbench/contrib/chat/browser/widget/chatContentParts/chatOutputPartStateCache.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 408 | src/vs/workbench/contrib/chat/browser/widget/chatContentParts/chatPlanReviewPart.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 409 | src/vs/workbench/contrib/chat/browser/widget/chatContentParts/chatProgressContentPart.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 410 | src/vs/workbench/contrib/chat/browser/widget/chatContentParts/chatQuestionCarouselPart.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 412 | src/vs/workbench/contrib/chat/browser/widget/chatContentParts/chatResourceGroupWidget.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 413 | src/vs/workbench/contrib/chat/browser/widget/chatContentParts/chatRichLink.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 414 | src/vs/workbench/contrib/chat/browser/widget/chatContentParts/chatSubagentContentPart.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 415 | src/vs/workbench/contrib/chat/browser/widget/chatContentParts/chatSubagentOpenChat.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 416 | src/vs/workbench/contrib/chat/browser/widget/chatContentParts/chatSuggestNextWidget.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 417 | src/vs/workbench/contrib/chat/browser/widget/chatContentParts/chatSystemNotificationContentPart.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 418 | src/vs/workbench/contrib/chat/browser/widget/chatContentParts/chatTextEditContentPart.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 419 | src/vs/workbench/contrib/chat/browser/widget/chatContentParts/chatThinkingContentPart.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 420 | src/vs/workbench/contrib/chat/browser/widget/chatContentParts/chatTipContentPart.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 421 | src/vs/workbench/contrib/chat/browser/widget/chatContentParts/chatToolGroupSummary.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 422 | src/vs/workbench/contrib/chat/browser/widget/chatContentParts/chatToolInputOutputContentPart.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 423 | src/vs/workbench/contrib/chat/browser/widget/chatContentParts/chatTurnPillsPart.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 425 | src/vs/workbench/contrib/chat/browser/widget/chatContentParts/media/chatAgentMergeContent.css | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 426 | src/vs/workbench/contrib/chat/browser/widget/chatContentParts/media/chatConfirmationWidget.css | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 427 | src/vs/workbench/contrib/chat/browser/widget/chatContentParts/media/chatImageGenerationBatchPart.css | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 429 | src/vs/workbench/contrib/chat/browser/widget/chatContentParts/media/chatQuestionCarousel.css | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 430 | src/vs/workbench/contrib/chat/browser/widget/chatContentParts/media/chatSubagentOpenChat.css | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 431 | src/vs/workbench/contrib/chat/browser/widget/chatContentParts/media/chatSystemNotificationContentPart.css | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 432 | src/vs/workbench/contrib/chat/browser/widget/chatContentParts/media/chatThinkingContent.css | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 433 | src/vs/workbench/contrib/chat/browser/widget/chatContentParts/media/chatTipContent.css | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 434 | src/vs/workbench/contrib/chat/browser/widget/chatContentParts/toolInvocationParts/abstractToolConfirmationSubPart.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 435 | src/vs/workbench/contrib/chat/browser/widget/chatContentParts/toolInvocationParts/chatAgentFeedbackReviewConfirmationSubPart.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 436 | src/vs/workbench/contrib/chat/browser/widget/chatContentParts/toolInvocationParts/chatExtensionsInstallToolSubPart.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 437 | src/vs/workbench/contrib/chat/browser/widget/chatContentParts/toolInvocationParts/chatImageGenerationProgressPart.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 438 | src/vs/workbench/contrib/chat/browser/widget/chatContentParts/toolInvocationParts/chatModifiedFilesConfirmationSubPart.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 440 | src/vs/workbench/contrib/chat/browser/widget/chatContentParts/toolInvocationParts/chatToolAuthenticationSubPart.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 441 | src/vs/workbench/contrib/chat/browser/widget/chatContentParts/toolInvocationParts/chatToolConfirmationCarouselPart.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 442 | src/vs/workbench/contrib/chat/browser/widget/chatContentParts/toolInvocationParts/chatToolConfirmationSubPart.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 443 | src/vs/workbench/contrib/chat/browser/widget/chatContentParts/toolInvocationParts/chatToolInvocationPart.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 444 | src/vs/workbench/contrib/chat/browser/widget/chatDragAndDrop.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 445 | src/vs/workbench/contrib/chat/browser/widget/chatFind/chatFindModel.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 446 | src/vs/workbench/contrib/chat/browser/widget/chatFind/chatFindWidget.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 447 | src/vs/workbench/contrib/chat/browser/widget/chatListRenderer.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 448 | src/vs/workbench/contrib/chat/browser/widget/chatListWidget.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 449 | src/vs/workbench/contrib/chat/browser/widget/chatReadOnlyBanner.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 450 | src/vs/workbench/contrib/chat/browser/widget/chatReferenceDrop.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 451 | src/vs/workbench/contrib/chat/browser/widget/chatTurnPills.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 452 | src/vs/workbench/contrib/chat/browser/widget/chatWidget.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 454 | src/vs/workbench/contrib/chat/browser/widget/input/chatInputModelSelectionController.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 455 | src/vs/workbench/contrib/chat/browser/widget/input/chatInputModelUtils.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 457 | src/vs/workbench/contrib/chat/browser/widget/input/chatInputNotificationWidget.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 458 | src/vs/workbench/contrib/chat/browser/widget/input/chatInputOnboardingHosts.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 459 | src/vs/workbench/contrib/chat/browser/widget/input/chatInputPart.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 460 | src/vs/workbench/contrib/chat/browser/widget/input/chatInputPickerActionItem.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 461 | src/vs/workbench/contrib/chat/browser/widget/input/chatInputPickerResponsiveLayout.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 462 | src/vs/workbench/contrib/chat/browser/widget/input/chatInputTipPresenter.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 464 | src/vs/workbench/contrib/chat/browser/widget/input/chatModelConfigurationStore.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 465 | src/vs/workbench/contrib/chat/browser/widget/input/chatPhoneInputPresenter.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 466 | src/vs/workbench/contrib/chat/browser/widget/input/chatSessionArchiveNudge.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 467 | src/vs/workbench/contrib/chat/browser/widget/input/chatSessionWorkingSet.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 468 | src/vs/workbench/contrib/chat/browser/widget/input/delegationSessionPickerActionItem.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 473 | src/vs/workbench/contrib/chat/browser/widget/input/editor/chatPasteProviders.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 474 | src/vs/workbench/contrib/chat/browser/widget/input/media/chatInputNotice.css | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 475 | src/vs/workbench/contrib/chat/browser/widget/input/media/chatInputNotificationWidget.css | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 476 | src/vs/workbench/contrib/chat/browser/widget/input/media/chatInputPicker.css | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 477 | src/vs/workbench/contrib/chat/browser/widget/input/modePickerActionItem.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 478 | src/vs/workbench/contrib/chat/browser/widget/input/modelPicker/media/modelPicker.css | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 479 | src/vs/workbench/contrib/chat/browser/widget/input/modelPicker/modelPickerActionItem.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 480 | src/vs/workbench/contrib/chat/browser/widget/input/modelPicker/modelPickerCard.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 481 | src/vs/workbench/contrib/chat/browser/widget/input/modelPicker/modelPickerComparison.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 482 | src/vs/workbench/contrib/chat/browser/widget/input/modelPicker/modelPickerItemPrimitives.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 483 | src/vs/workbench/contrib/chat/browser/widget/input/modelPicker/modelPickerItems.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 484 | src/vs/workbench/contrib/chat/browser/widget/input/modelPicker/modelPickerLineage.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 485 | src/vs/workbench/contrib/chat/browser/widget/input/modelPicker/modelPickerLocalModelCard.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 486 | src/vs/workbench/contrib/chat/browser/widget/input/modelPicker/modelPickerLocalModelItems.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 487 | src/vs/workbench/contrib/chat/browser/widget/input/modelPicker/modelPickerModelConfig.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 488 | src/vs/workbench/contrib/chat/browser/widget/input/modelPicker/modelPickerPresentation.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 489 | src/vs/workbench/contrib/chat/browser/widget/input/modelPicker/modelPickerTabbedWidget.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 490 | src/vs/workbench/contrib/chat/browser/widget/input/modelPicker/modelPickerTabs.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 491 | src/vs/workbench/contrib/chat/browser/widget/input/modelPicker/modelPickerWidget.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 492 | src/vs/workbench/contrib/chat/browser/widget/input/permissionPickerActionItem.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 493 | src/vs/workbench/contrib/chat/browser/widget/input/sessionTargetPickerActionItem.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 494 | src/vs/workbench/contrib/chat/browser/widget/media/chat.css | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 496 | src/vs/workbench/contrib/chat/browser/widget/media/chatReadOnlyBanner.css | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 497 | src/vs/workbench/contrib/chat/browser/widget/media/chatViewWelcome.css | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 499 | src/vs/workbench/contrib/chat/common/actions/chatContextKeys.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 500 | src/vs/workbench/contrib/chat/common/agentHostConfigPolicy.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 502 | src/vs/workbench/contrib/chat/common/aiCustomizationWorkspaceService.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 503 | src/vs/workbench/contrib/chat/common/attachments/chatVariableEntries.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 504 | src/vs/workbench/contrib/chat/common/automations/automation.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 505 | src/vs/workbench/contrib/chat/common/automations/automationBlueprint.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 507 | src/vs/workbench/contrib/chat/common/chat.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 508 | src/vs/workbench/contrib/chat/common/chatAutoModeExplainability.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 510 | src/vs/workbench/contrib/chat/common/chatImageExtraction.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 511 | src/vs/workbench/contrib/chat/common/chatModes.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 513 | src/vs/workbench/contrib/chat/common/chatProgressFormatting.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 514 | src/vs/workbench/contrib/chat/common/chatService/chatQuestionCarouselHelpers.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 515 | src/vs/workbench/contrib/chat/common/chatService/chatService.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 517 | src/vs/workbench/contrib/chat/common/chatService/chatServiceTelemetry.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 519 | src/vs/workbench/contrib/chat/common/chatSessionsService.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 520 | src/vs/workbench/contrib/chat/common/chatSideChatService.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 521 | src/vs/workbench/contrib/chat/common/chatUtilityModelService.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 522 | src/vs/workbench/contrib/chat/common/constants.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 523 | src/vs/workbench/contrib/chat/common/contextContrib/chatContext.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 524 | src/vs/workbench/contrib/chat/common/customizationHarnessService.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 525 | src/vs/workbench/contrib/chat/common/customizationMarketplaceInstallService.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 527 | src/vs/workbench/contrib/chat/common/editing/chatEditingService.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 528 | src/vs/workbench/contrib/chat/common/enablement.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 530 | src/vs/workbench/contrib/chat/common/languageModels.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 531 | src/vs/workbench/contrib/chat/common/model/chatModel.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 532 | src/vs/workbench/contrib/chat/common/model/chatModelStore.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 534 | src/vs/workbench/contrib/chat/common/model/chatProgressTypes/chatPlanReviewData.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 535 | src/vs/workbench/contrib/chat/common/model/chatProgressTypes/chatQuestionCarouselData.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 536 | src/vs/workbench/contrib/chat/common/model/chatProgressTypes/chatToolInvocation.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 538 | src/vs/workbench/contrib/chat/common/model/chatViewModel.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 541 | src/vs/workbench/contrib/chat/common/plugins/agentPluginEnablement.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 542 | src/vs/workbench/contrib/chat/common/plugins/agentPluginService.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 544 | src/vs/workbench/contrib/chat/common/plugins/marketplaceReference.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 546 | src/vs/workbench/contrib/chat/common/plugins/pluginMarketplaceService.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 547 | src/vs/workbench/contrib/chat/common/promptSyntax/hookCompatibility.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 548 | src/vs/workbench/contrib/chat/common/promptSyntax/hookSchema.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 549 | src/vs/workbench/contrib/chat/common/promptSyntax/hookTypes.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 553 | src/vs/workbench/contrib/chat/common/promptSyntax/languageProviders/promptFileAttributes.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 557 | src/vs/workbench/contrib/chat/common/promptSyntax/promptFileParser.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 558 | src/vs/workbench/contrib/chat/common/promptSyntax/service/customizationMigrationService.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 560 | src/vs/workbench/contrib/chat/common/promptSyntax/service/promptsService.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 561 | src/vs/workbench/contrib/chat/common/promptSyntax/service/promptsServiceImpl.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 562 | src/vs/workbench/contrib/chat/common/promptSyntax/utils/promptEditHelper.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 563 | src/vs/workbench/contrib/chat/common/promptSyntax/utils/promptFilesLocator.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 564 | src/vs/workbench/contrib/chat/common/promptSyntax/utils/promptsServiceUtils.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 565 | src/vs/workbench/contrib/chat/common/requestParser/chatParserTypes.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 566 | src/vs/workbench/contrib/chat/common/requestParser/chatRequestParser.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 571 | src/vs/workbench/contrib/chat/common/tools/builtinTools/runSubagentTool.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 572 | src/vs/workbench/contrib/chat/common/tools/builtinTools/tools.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 573 | src/vs/workbench/contrib/chat/common/tools/languageModelToolsConfirmationService.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 574 | src/vs/workbench/contrib/chat/common/tools/languageModelToolsService.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 576 | src/vs/workbench/contrib/chat/common/tools/toolInvocationSummary.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 577 | src/vs/workbench/contrib/chat/common/widget/annotations.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 578 | src/vs/workbench/contrib/chat/common/widget/chatColors.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 728 | src/vs/workbench/contrib/codeEditor/browser/emptyTextEditorHint/emptyEditorHintActions.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 729 | src/vs/workbench/contrib/codeEditor/browser/emptyTextEditorHint/emptyTextEditorHintController.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 735 | src/vs/workbench/contrib/extensions/browser/extensionRecommendationsService.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 736 | src/vs/workbench/contrib/extensions/browser/extensions.contribution.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 737 | src/vs/workbench/contrib/extensions/browser/extensionsViewlet.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 739 | src/vs/workbench/contrib/extensions/browser/extensionsWorkbenchService.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 746 | src/vs/workbench/contrib/files/browser/views/explorerViewer.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 748 | src/vs/workbench/contrib/inlineCompletions/browser/inlineCompletions.contribution.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 752 | src/vs/workbench/contrib/issue/browser/issueReporterOverlay.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 753 | src/vs/workbench/contrib/mcp/common/mcpRegistryTypes.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 754 | src/vs/workbench/contrib/mcp/common/mcpServerRequestHandler.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 755 | src/vs/workbench/contrib/mcp/common/mcpTypes.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 756 | src/vs/workbench/contrib/modernUI/browser/media/editorBorder.css | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 757 | src/vs/workbench/contrib/modernUI/browser/modernUI.contribution.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 767 | src/vs/workbench/contrib/onboarding/browser/onboardingTryoutService.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 769 | src/vs/workbench/contrib/preferences/browser/preferencesRenderers.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 771 | src/vs/workbench/contrib/preferences/browser/settingsLayout.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 772 | src/vs/workbench/contrib/quickaccess/browser/commandsQuickAccess.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 774 | src/vs/workbench/contrib/scm/browser/scm.contribution.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 775 | src/vs/workbench/contrib/scm/browser/scmInput.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 776 | src/vs/workbench/contrib/search/browser/anythingQuickAccess.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 777 | src/vs/workbench/contrib/telemetry/browser/telemetry.contribution.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 782 | src/vs/workbench/contrib/terminal/browser/terminalTabbedView.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 784 | src/vs/workbench/contrib/terminal/electron-browser/localTerminalBackend.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 793 | src/vs/workbench/contrib/userDataProfile/browser/userDataProfilesEditorModel.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 795 | src/vs/workbench/contrib/welcomeGettingStarted/browser/gettingStarted.contribution.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 796 | src/vs/workbench/contrib/welcomeGettingStarted/browser/gettingStarted.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 797 | src/vs/workbench/contrib/welcomeGettingStarted/browser/media/gettingStarted.css | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 798 | src/vs/workbench/contrib/welcomeGettingStarted/browser/startupPage.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 799 | src/vs/workbench/contrib/welcomeGettingStarted/common/gettingStartedContent.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 803 | src/vs/workbench/electron-browser/desktop.contribution.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 804 | src/vs/workbench/electron-browser/desktop.main.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 805 | src/vs/workbench/electron-browser/window.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 806 | src/vs/workbench/services/accounts/browser/defaultAccount.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 807 | src/vs/workbench/services/accounts/browser/managedSettings.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 813 | src/vs/workbench/services/authentication/browser/authenticationQueryService.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 814 | src/vs/workbench/services/authentication/common/authenticationQuery.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 817 | src/vs/workbench/services/chat/common/chatEntitlementService.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 818 | src/vs/workbench/services/configuration/browser/configurationService.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 820 | src/vs/workbench/services/extensionManagement/browser/extensionEnablementService.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 822 | src/vs/workbench/services/extensionManagement/electron-browser/extensionGalleryManifestService.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 825 | src/vs/workbench/services/extensions/common/abstractExtensionService.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 827 | src/vs/workbench/services/extensions/common/extensionsRegistry.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 830 | src/vs/workbench/services/keybinding/browser/keybindingService.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 831 | src/vs/workbench/services/mcp/common/mcpWorkbenchManagementService.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 833 | src/vs/workbench/services/sharedProcess/electron-browser/sharedProcessService.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 844 | src/vs/workbench/workbench.common.main.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 845 | src/vs/workbench/workbench.desktop.main.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 846 | src/vscode-dts/vscode.proposed.chatHooks.d.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 847 | src/vscode-dts/vscode.proposed.chatParticipantPrivate.d.ts | local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |
| 848 | src/vs/workbench/api/browser/mainThreadQuickDiff.ts | 1.151.1 upstream API/interface delta fixed for DSH-IDE product shape (stock AI peel: agentHost→chatContracts path, local structural stubs) | dsh-ide | 1.151.1 |
| 849 | src/vs/workbench/api/common/extHostDataChannels.ts | 1.151.1 upstream API/interface delta fixed for DSH-IDE product shape (stock AI peel: agentHost→chatContracts path, local structural stubs) | dsh-ide | 1.151.1 |
| 850 | src/vs/workbench/browser/parts/titlebar/commandCenterLabel.ts | 1.151.1 upstream API/interface delta fixed for DSH-IDE product shape (stock AI peel: agentHost→chatContracts path, local structural stubs) | dsh-ide | 1.151.1 |
| 851 | src/vs/workbench/contrib/aiToolUsage/common/aiToolFingerprints.ts | 1.151.1 upstream API/interface delta fixed for DSH-IDE product shape (stock AI peel: agentHost→chatContracts path, local structural stubs) | dsh-ide | 1.151.1 |
| 852 | src/vs/workbench/contrib/aiToolUsage/electron-browser/aiToolUsageCollectors.ts | 1.151.1 upstream API/interface delta fixed for DSH-IDE product shape (stock AI peel: agentHost→chatContracts path, local structural stubs) | dsh-ide | 1.151.1 |
| 854 | src/vs/workbench/contrib/chat/browser/agentSessions/agentHost/agentHostCheckoutBranchPicker.ts | 1.151.1 upstream API/interface delta fixed for DSH-IDE product shape (stock AI peel: agentHost→chatContracts path, local structural stubs) | dsh-ide | 1.151.1 |
| 887 | src/vs/workbench/contrib/chat/browser/widget/chatContentParts/chatModelRouterDecisionContentPart.ts | 1.151.1 upstream API/interface delta fixed for DSH-IDE product shape (stock AI peel: agentHost→chatContracts path, local structural stubs) | dsh-ide | 1.151.1 |
| 892 | src/vs/workbench/contrib/chat/browser/widget/input/modelPicker/modelProviderIcons.ts | 1.151.1 upstream API/interface delta fixed for DSH-IDE product shape (stock AI peel: agentHost→chatContracts path, local structural stubs) | dsh-ide | 1.151.1 |
| 893 | src/vs/workbench/contrib/chat/common/customizationHarness/customizationPluginOperations.ts | 1.151.1 upstream API/interface delta fixed for DSH-IDE product shape (stock AI peel: agentHost→chatContracts path, local structural stubs) | dsh-ide | 1.151.1 |
| 899 | src/vs/workbench/contrib/welcomeGettingStarted/browser/gettingStartedService.ts | 1.151.1 upstream API/interface delta fixed for DSH-IDE product shape (stock AI peel: agentHost→chatContracts path, local structural stubs) | dsh-ide | 1.151.1 |
| 901 | src/vs/workbench/services/agentsMode/browser/agentsModeService.ts | 1.151.1 upstream API/interface delta fixed for DSH-IDE product shape (stock AI peel: agentHost→chatContracts path, local structural stubs) | dsh-ide | 1.151.1 |
| 904 | src/vs/platform/windows/electron-main/windowImpl.ts | AO-17 P1: renderer crash auto-rebuild when globalThis.__DSH_IDE_RENDERER_RECOVERY__ is set (skip stock dialog, reopen same workspace after 500ms/1500ms/3000ms backoff, max 3 in 60s then stock dialog) + local workbench customization (fat-fork migration seed) | dsh-ide | 1.151.1 |

## 4. fork 清单

| id | target | reason |
| --- | --- | --- |
| fork-141 | resources/darwin/code.icns | binary asset differs from upstream; whole-file fork |
| fork-142 | resources/linux/code.png | binary asset differs from upstream; whole-file fork |
| fork-147 | resources/linux/rpm/code.xpm | Linux RPM XPM application icon replaced entirely by the DSH-IDE artwork (1,054,033 B; 0 of 1,116 lines shared with upstream) — whole-file replacement, moved from patch 147 to fork/ |
| fork-149 | resources/server/code-192.png | binary asset differs from upstream; whole-file fork |
| fork-150 | resources/server/code-512.png | binary asset differs from upstream; whole-file fork |
| fork-151 | resources/server/favicon.ico | binary asset differs from upstream; whole-file fork |
| fork-152 | resources/win32/code.ico | binary asset differs from upstream; whole-file fork |
| fork-153 | resources/win32/code_150x150.png | binary asset differs from upstream; whole-file fork |
| fork-154 | resources/win32/code_70x70.png | binary asset differs from upstream; whole-file fork |
| fork-268 | src/vs/workbench/browser/parts/editor/media/letterpress-dark.svg | brand artwork replaced entirely by the DSH-IDE whale letterpress SVG (was a whole-file patch; moved to fork because the file is fully replaced) |
| fork-269 | src/vs/workbench/browser/parts/editor/media/letterpress-hcDark.svg | brand artwork replaced entirely by the DSH-IDE whale letterpress SVG (was a whole-file patch; moved to fork because the file is fully replaced) |
| fork-270 | src/vs/workbench/browser/parts/editor/media/letterpress-hcLight.svg | brand artwork replaced entirely by the DSH-IDE whale letterpress SVG (was a whole-file patch; moved to fork because the file is fully replaced) |
| fork-271 | src/vs/workbench/browser/parts/editor/media/letterpress-light.svg | brand artwork replaced entirely by the DSH-IDE whale letterpress SVG (was a whole-file patch; moved to fork because the file is fully replaced) |

## 5. transform 清单

| id | targets | reason |
| --- | --- | --- |
| chatcontracts-agenthost-path | 17 | agentHost → chatContracts platform path alias (DSH-owned chatContracts replaces upstream agentHost); pure deterministic path rewrite |
| build-repo-root-depth | 26 | workbench moved under packages/workbench/ — build scripts derive repo root two levels deeper + repo-root-relative literals gain the packages/workbench/ prefix (pure deterministic rewrite; absorbs 12 path-prefix patches in batch17) |
| inlinechat-import-alias | 12 | stock inlineChat modules peeled; contract imports alias to dsh/browser/stubs/dshInlineChatContract.js (relative path computed per importing file; pure deterministic rewrite) |
| product-brand-string | 8 | product surface names itself DSH-IDE; upstream user-facing copy says "VS Code" (pure deterministic string rename on these files only) |
| eslint-directive-rename | 3 | repo lints with plain no-restricted-syntax; upstream eslint-js/-prefixed disable comments renamed (pure deterministic text change) |
| lazy-singleton-registration | 8 | W2.5 Q51 startup optimization: 6 upstream Delayed singletons registered Lazy (pure single-line rewrite with reason comment) |
| sourcemap-ignore | 3 | language-feature VSIX must not ship source maps: append **/*.js.map + **/*.css.map (pure insertion after **/*.tsbuildinfo) |
| stock-chat-peel-registrations | 4 | stock chat product entry points are peeled (W1-CUT): remove dead stock-chat context provider registrations/imports from 4 non-chat contributions (their implementation files are pruned by batch19) |
| stock-ai-entry-peel | 8 | stock Chat/AI product entries removed (WB-Q14/W1-CUT): copilot lint plugin, dictation, terminal chat contributions, agent-plugin search key, 4 chat-only extension points |
| product-brand-lines | 6 | product-surface copy: two pinned user-facing lines say VS Code → DSH-IDE (files mention VS Code elsewhere and keep upstream wording there) |
| theme-setting-keep-registered | 1 | color theme setting stays registered for DSH dshThemeSync writes (two explanation comments inserted at a fixed anchor; product UI commands/menus are peeled separately) |
| stock-peel-deletions | 12 | phase 2 peel: fixed whole-line deletions of stock Chat/AI/MCP entry points, dead contribution registrations and stock-chat-only remnants (WB-Q14 / W1-CUT); absorbs 12 single-purpose deletion patches |
| dsh-ipc-channel-whitelist | 2 | upstream's Electron IPC guards reject non-`vscode:` channels; DSH-IDE adds its own fixed channel whitelist (boot/launch/endpoint, browser guest lease, capability dispatcher, buffers snapshot) — pure single-line rewrite, absorbs patches 167/168 |
| stock-mcp-sync-peel | 2 | DSH owns MCP registration; the stock settings-sync MCP resource is peeled (SyncResource list loses Mcp, the factory stops importing/instantiating McpSynchroniser) — absorbs patches 235/237 |
| terminal-chat-context-peel | 2 | stock terminal-chat contribution is peeled, so ChatHasHiddenTerminals never becomes true; the two terminal gates are replaced with ContextKeyExpr.true() and the peeled re-export import is dropped — absorbs patches 781/783 |
| localization-rebrand | 3 | product surface names itself DSH-IDE: core NLS formatter, extension-NLS translator and extension-host localization service pass the message template through rebrandProductName (arguments stay untouched) — absorbs patches 178/197/253 |
| parent-pid-lifecycle | 7 | W2 D1/D3/D4 parent-PID watchdog for every spawned child (extension host, pty host, utility process, debug adapter; 1s poll; DSH_PARENT_PID mapped to VSCODE_PARENT_PID; child process reporting) + AO-17 P1 model B windowless keep-alive — absorbs patches 156/204/234/238/731/828/903 |
| dsh-argv-flags | 3 | DSH launcher argv flags (--dsh-parent-pid / --dsh-open-settings / --dsh-background / --dsh-restore-windows) and dev-mode argv never strips the folder positional for a DSH launch — absorbs patches 192/193/194 |
| color-theme-policy | 6 | DSH Appearance owns chrome colors: refuse theme-contributing extensions at install/canInstall, only the DSH allow-list enters the color theme registry, stock Color Theme picker commands peeled behind DSH_STOCK_COLOR_THEME_DISABLED — absorbs patches 195/199/202/791/821/835 |
| lazy-instantiation-support | 2 | W2.5 Q51 startup optimization: SyncDescriptor carries supportsLazyInstantiation and InstantiationService threads it (true lazy: cancel idle-time instantiation, instantiate on first use) — absorbs patches 205/207 |
| locale-setting-gate | 1 | AO-16: in the DSH-IDE shell the UI language is DSH locale.preference — the stock VS Code language-pack switch is gated off with a notice pointing at the DSH setting — absorbs patch 902 |

## 6. DSH client overlay（L1，DSH 侧）

基线：`dsh-v0.4.0-alpha.2` / `22f5e5ba5fe4990824a6d5101e75d752763d9ac0`

| 分类 | 文件数 |
| --- | --- |
| delete | 4 |
| fork | 7 |
| patch | 68 |
| **合计** | **24 包 / 79 文件** |

DSH 侧长期目标：patch / fork 清零（DSH-IDE 是 DSH 的插件，只消费公开服务、slot、事件）。
