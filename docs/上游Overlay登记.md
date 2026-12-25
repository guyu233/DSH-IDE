# 上游 Overlay 登记（机器生成）

> **本文件由 `node scripts/gen-overlay-registry.mjs` 生成，请勿手改。**
> 真源：`dsh/upstream.lock.json` + `dsh/workbench-overlays/**`（manifest / prune.globs / patches / fork / new-files / transforms）。
> 校验：`node scripts/gen-overlay-registry.mjs --check`（`dsh:overlay:registry:check`）。

## 1. 上游锁

| 项 | 值 |
|---|---|
| workbench (microsoft/vscode) | `1.151.1` · distro `9dc951d85c19…` · cache `.build/vscode-upstream/1.151.1` |
| dshClient | `dsh-v0.4.0-alpha.1` · commit `e018ed8b99ec…` |
| overlay 根 | `dsh/workbench-overlays` |
| electronTarget | `44.11.5`（沿用 DSH Desktop 借用） |

## 2. 规模与预算

| 桶 | 当前 | 预算 | 达标 |
|---|---|---|---|
| patches（上游文件） | **443** | ≤ 40 | 否 |
| chat 目录直接 patch | **203** | = 0 | 否 |
| forks（整文件替换） | 8 | 极少（不得藏大量改动） | — |
| new-files（产品自有） | 550 | 上游不得同名 | — |
| transforms | 10 条 / 78 targets | — | — |
| prune.globs 行 | 2096 | 无泄漏 | — |

## 3. transforms

| id | targets | reason |
|---|---|---|
| `chatcontracts-agenthost-path` | 14 | agentHost → chatContracts platform path alias (DSH-owned chatContracts replaces upstream agentHost); pure deterministic path rewrite |
| `build-repo-root-depth` | 25 | workbench moved under packages/workbench/ — build scripts derive repo root two levels deeper + repo-root-relative literals gain the packages |
| `inlinechat-import-alias` | 10 | stock inlineChat modules peeled; contract imports alias to dsh/browser/stubs/dshInlineChatContract.js (relative path computed per importing  |
| `product-brand-string` | 6 | product surface names itself DSH-IDE; upstream user-facing copy says "VS Code" (pure deterministic string rename on these files only) |
| `eslint-directive-rename` | 3 | repo lints with plain no-restricted-syntax; upstream eslint-js/-prefixed disable comments renamed (pure deterministic text change) |
| `lazy-singleton-registration` | 6 | W2.5 Q51 startup optimization: 6 upstream Delayed singletons registered Lazy (pure single-line rewrite with reason comment) |
| `sourcemap-ignore` | 3 | language-feature VSIX must not ship source maps: append **/*.js.map + **/*.css.map (pure insertion after **/*.tsbuildinfo) |
| `stock-chat-peel-registrations` | 4 | stock chat product entry points are peeled (W1-CUT): remove dead stock-chat context provider registrations/imports from 4 non-chat contribut |
| `stock-ai-entry-peel` | 5 | stock Chat/AI product entries removed (WB-Q14/W1-CUT): copilot lint plugin, dictation, terminal chat contributions, agent-plugin search key, |
| `product-brand-lines` | 2 | product-surface copy: two pinned user-facing lines say VS Code → DSH-IDE (files mention VS Code elsewhere and keep upstream wording there) |

## 4. patches（443 条；按 id 排序）

| id | target | owner | tests | reason | verified |
|---|---|---|---|---|---|
| 000 | `build/.moduleignore` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 019 | `build/checker/layersChecker.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 020 | `build/checksums/electron.txt` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 026 | `build/filters.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 027 | `build/gulpfile.editor.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 028 | `build/gulpfile.extensions.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 029 | `build/gulpfile.hygiene.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 031 | `build/gulpfile.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 032 | `build/gulpfile.vscode.linux.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 033 | `build/gulpfile.vscode.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 034 | `build/gulpfile.vscode.win32.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 035 | `build/hygiene.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 039 | `build/lib/changedFiles.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 041 | `build/lib/compilation.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 044 | `build/lib/electron.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 047 | `build/lib/esbuild.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 049 | `build/lib/extensions.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 052 | `build/lib/gulp/facade.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 053 | `build/lib/i18n.resources.json` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 054 | `build/lib/i18n.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 061 | `build/lib/stylelint/validateHasSelectors.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 079 | `src/vs/workbench/services/workspaces/common/workspaceTrust.ts` | dsh-ide | — | workspace trust agent-host helpers: local inert stubs replacing pruned agentHost exports | 1.151.1 |
| 084 | `build/lib/tsb/transpiler.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 086 | `build/lib/util.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 089 | `build/next/build-fast.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 090 | `build/next/index.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 092 | `build/next/resources.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 093 | `build/next/standalone.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 100 | `build/next/transpile.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 103 | `build/npm/dirs.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 106 | `build/npm/pnpm/nativeBuildEnv.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 107 | `build/npm/postinstall.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 108 | `build/npm/preinstall.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 110 | `build/oxlint.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 111 | `build/package.json` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 112 | `build/pnpm-lock.yaml` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 113 | `build/ripple/vscode.jsonc` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 114 | `build/stylelint.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 115 | `build/vite/vite.config.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 116 | `build/win32/code.iss` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 117 | `extensions/debug-server-ready/src/extension.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 118 | `extensions/git/src/main.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 119 | `extensions/github-authentication/package.json` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 120 | `extensions/github-authentication/src/extension.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 124 | `extensions/microsoft-authentication/package.json` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 125 | `extensions/microsoft-authentication/src/extension.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 128 | `extensions/simple-browser/package.json` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 129 | `extensions/simple-browser/src/extension.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 132 | `extensions/theme-defaults/package.json` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 147 | `resources/linux/rpm/code.xpm` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 155 | `src/bootstrap-esm.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 156 | `src/bootstrap-fork.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 157 | `src/mainImpl.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 158 | `src/tsconfig.base.json` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 159 | `src/tsconfig.json` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 160 | `src/tsec.exemptions.json` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 161 | `src/vs/amdX.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 162 | `src/vs/base/browser/ui/actionbar/actionbar.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 163 | `src/vs/base/browser/ui/sash/sash.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 164 | `src/vs/base/browser/ui/splitview/splitview.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 165 | `src/vs/base/common/product.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 166 | `src/vs/base/node/id.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 167 | `src/vs/base/parts/ipc/electron-main/ipcMain.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 168 | `src/vs/base/parts/sandbox/electron-browser/preload-aux.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 169 | `src/vs/base/parts/sandbox/electron-browser/preload.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 172 | `src/vs/code/electron-browser/workbench/workbench-dev.html` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 173 | `src/vs/code/electron-browser/workbench/workbench.html` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 174 | `src/vs/code/electron-main/app.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 175 | `src/vs/code/electron-utility/sharedProcess/sharedProcessMain.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 176 | `src/vs/code/node/cliProcessMain.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 177 | `src/vs/editor/common/diff/externalLinesDiffComputer.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 178 | `src/vs/nls.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 179 | `src/vs/platform/agentPlugins/common/pluginParsers.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 181 | `src/vs/platform/chat/common/agentsWindowInvitation.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 182 | `src/vs/platform/chat/common/chatSessionHistory.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 183 | `src/vs/platform/chat/common/chatSettings.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 184 | `src/vs/platform/customizationMarketplace/common/customizationMarketplaceSources.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 185 | `src/vs/platform/customizationMarketplace/common/mcpGalleryMarketplaceProvider.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 186 | `src/vs/platform/customizationMarketplace/electron-browser/customizationMarketplaceService.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 190 | `src/vs/platform/dialogs/electron-browser/dialog.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 191 | `src/vs/platform/dnd/browser/dnd.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 192 | `src/vs/platform/environment/common/argv.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 193 | `src/vs/platform/environment/node/argv.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 194 | `src/vs/platform/environment/node/argvHelper.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 195 | `src/vs/platform/extensionManagement/common/abstractExtensionManagementService.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 196 | `src/vs/platform/extensionManagement/common/extensionGalleryService.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 197 | `src/vs/platform/extensionManagement/common/extensionNls.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 198 | `src/vs/platform/extensionManagement/common/extensionsScannerService.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 199 | `src/vs/platform/extensionManagement/node/extensionManagementService.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 200 | `src/vs/platform/extensionResourceLoader/common/extensionResourceLoader.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 202 | `src/vs/platform/extensions/common/extensions.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 203 | `src/vs/platform/extensions/common/extensionsApiProposals.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 204 | `src/vs/platform/extensions/electron-main/extensionHostStarter.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 205 | `src/vs/platform/instantiation/common/descriptors.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 206 | `src/vs/platform/instantiation/common/extensions.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 207 | `src/vs/platform/instantiation/common/instantiationService.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 208 | `src/vs/platform/ipc/electron-browser/services.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 209 | `src/vs/platform/launch/electron-main/launchMainService.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 210 | `src/vs/platform/localTranscription/node/localTranscriptionService.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 211 | `src/vs/platform/mcp/common/allowedMcpServers.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 212 | `src/vs/platform/mcp/common/allowedMcpServersService.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 213 | `src/vs/platform/mcp/common/mcpGalleryService.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 214 | `src/vs/platform/mcp/common/mcpManagement.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 215 | `src/vs/platform/mcp/common/mcpManagementService.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 216 | `src/vs/platform/mcp/common/mcpPlatformTypes.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 217 | `src/vs/platform/mcp/common/mcpResourceScannerService.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 218 | `src/vs/platform/mcp/common/modelContextProtocolApps.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 224 | `src/vs/platform/native/electron-main/auth.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 225 | `src/vs/platform/native/electron-main/nativeHostMainService.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 226 | `src/vs/platform/onboarding/electron-main/onboardingTryoutHandoff.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 228 | `src/vs/platform/policy/node/nativePolicyService.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 229 | `src/vs/platform/product/common/product.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 230 | `src/vs/platform/protocol/electron-main/protocolMainService.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 234 | `src/vs/platform/terminal/electron-main/electronPtyHostStarter.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 235 | `src/vs/platform/userDataSync/common/userDataSync.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 236 | `src/vs/platform/userDataSync/common/userDataSyncResourceProvider.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 237 | `src/vs/platform/userDataSync/common/userDataSyncService.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 238 | `src/vs/platform/utilityProcess/electron-main/utilityProcess.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 239 | `src/vs/platform/windows/electron-main/windowImpl.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 240 | `src/vs/platform/windows/electron-main/windows.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 241 | `src/vs/platform/windows/electron-main/windowsMainService.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 242 | `src/vs/platform/workspaces/electron-main/workspacesHistoryMainService.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 243 | `src/vs/workbench/api/browser/extensionHost.contribution.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 244 | `src/vs/workbench/api/browser/mainThreadAuthentication.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 247 | `src/vs/workbench/api/browser/mainThreadEditorTabs.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 248 | `src/vs/workbench/api/common/extHost.api.impl.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 249 | `src/vs/workbench/api/common/extHost.common.services.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 250 | `src/vs/workbench/api/common/extHost.protocol.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 253 | `src/vs/workbench/api/common/extHostLocalizationService.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 254 | `src/vs/workbench/api/common/extHostTypeConverters.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 255 | `src/vs/workbench/api/node/extHost.node.services.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 258 | `src/vs/workbench/browser/actions/developerActions.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 259 | `src/vs/workbench/browser/actions/helpActions.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 260 | `src/vs/workbench/browser/actions/policyDiagnosticsMarkdown.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 261 | `src/vs/workbench/browser/actions/quickAccessActions.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 262 | `src/vs/workbench/browser/layout.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 263 | `src/vs/workbench/browser/media/floatingPanels.css` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 264 | `src/vs/workbench/browser/parts/auxiliarybar/auxiliaryBarPart.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 265 | `src/vs/workbench/browser/parts/editor/editorGroupWatermark.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 266 | `src/vs/workbench/browser/parts/editor/editorPart.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 267 | `src/vs/workbench/browser/parts/editor/media/editorgroupview.css` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 268 | `src/vs/workbench/browser/parts/editor/media/letterpress-dark.svg` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 269 | `src/vs/workbench/browser/parts/editor/media/letterpress-hcDark.svg` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 270 | `src/vs/workbench/browser/parts/editor/media/letterpress-hcLight.svg` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 271 | `src/vs/workbench/browser/parts/editor/media/letterpress-light.svg` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 272 | `src/vs/workbench/browser/parts/globalCompositeBar.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 273 | `src/vs/workbench/browser/parts/media/globalCompositeBar.css` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 274 | `src/vs/workbench/browser/parts/titlebar/commandCenterControl.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 275 | `src/vs/workbench/browser/parts/titlebar/media/titlebarpart.css` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 276 | `src/vs/workbench/browser/parts/titlebar/titlebarPart.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 277 | `src/vs/workbench/browser/parts/titlebar/windowTitle.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 278 | `src/vs/workbench/browser/parts/views/treeView.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 279 | `src/vs/workbench/browser/workbench.contribution.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 280 | `src/vs/workbench/browser/workbench.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 281 | `src/vs/workbench/contrib/authentication/browser/actions/manageAccountsAction.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 282 | `src/vs/workbench/contrib/authentication/browser/authentication.contribution.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 283 | `src/vs/workbench/contrib/chat/browser/accessibility/chatAccessibilityProvider.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 285 | `src/vs/workbench/contrib/chat/browser/actions/chatActions.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 287 | `src/vs/workbench/contrib/chat/browser/actions/chatContext.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 289 | `src/vs/workbench/contrib/chat/browser/actions/chatExecuteActions.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 290 | `src/vs/workbench/contrib/chat/browser/actions/chatTitleActions.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 291 | `src/vs/workbench/contrib/chat/browser/actions/chatToolPicker.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 294 | `src/vs/workbench/contrib/chat/browser/agentSessions/agentHost/agentHostCustomizationService.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 301 | `src/vs/workbench/contrib/chat/browser/attachments/chatAttachmentResolveService.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 302 | `src/vs/workbench/contrib/chat/browser/attachments/chatAttachmentWidgetRegistry.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 303 | `src/vs/workbench/contrib/chat/browser/attachments/chatAttachmentWidgets.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 304 | `src/vs/workbench/contrib/chat/browser/attachments/chatDynamicVariables.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 305 | `src/vs/workbench/contrib/chat/browser/attachments/chatImageGlyphSurface.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 306 | `src/vs/workbench/contrib/chat/browser/attachments/chatImageReveal.css` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 307 | `src/vs/workbench/contrib/chat/browser/attachments/chatImageReveal.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 308 | `src/vs/workbench/contrib/chat/browser/attachments/chatImageTextures.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 309 | `src/vs/workbench/contrib/chat/browser/attachments/chatImplicitContext.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 310 | `src/vs/workbench/contrib/chat/browser/attachments/chatScreenshotContext.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 311 | `src/vs/workbench/contrib/chat/browser/attachments/chatVariables.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 312 | `src/vs/workbench/contrib/chat/browser/attachments/chatWidgetPasteTarget.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 313 | `src/vs/workbench/contrib/chat/browser/attachments/implicitContextAttachment.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 316 | `src/vs/workbench/contrib/chat/browser/chat.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 317 | `src/vs/workbench/contrib/chat/browser/chatArtifactPillSource.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 319 | `src/vs/workbench/contrib/chat/browser/chatEditing/chatEditingActions.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 324 | `src/vs/workbench/contrib/chat/browser/chatEditing/chatEditingEditorContextKeys.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 335 | `src/vs/workbench/contrib/chat/browser/chatImageCarouselService.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 336 | `src/vs/workbench/contrib/chat/browser/chatImageUtils.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 339 | `src/vs/workbench/contrib/chat/browser/chatOutline.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 340 | `src/vs/workbench/contrib/chat/browser/chatOutputItemRenderer.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 342 | `src/vs/workbench/contrib/chat/browser/chatPetAchievements.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 345 | `src/vs/workbench/contrib/chat/browser/chatRequestText.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 350 | `src/vs/workbench/contrib/chat/browser/chatSubmitRequestHandlerService.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 351 | `src/vs/workbench/contrib/chat/browser/chatTipCatalog.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 352 | `src/vs/workbench/contrib/chat/browser/chatTipService.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 356 | `src/vs/workbench/contrib/chat/browser/copilotCliEventsUri.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 357 | `src/vs/workbench/contrib/chat/browser/editorChatResponseFileChangesService.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 361 | `src/vs/workbench/contrib/chat/browser/planReviewFeedback/planReviewFeedbackService.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 365 | `src/vs/workbench/contrib/chat/browser/promptSyntax/attachInstructionsAction.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 367 | `src/vs/workbench/contrib/chat/browser/promptSyntax/newPromptFileActions.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 370 | `src/vs/workbench/contrib/chat/browser/promptSyntax/promptFileRewriter.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 381 | `src/vs/workbench/contrib/chat/browser/speechToText/chatSpeechToTextService.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 382 | `src/vs/workbench/contrib/chat/browser/speechToText/dictationDownloadRing.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 383 | `src/vs/workbench/contrib/chat/browser/speechToText/dictationSession.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 388 | `src/vs/workbench/contrib/chat/browser/tools/toolSetsContribution.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 390 | `src/vs/workbench/contrib/chat/browser/widget/chatClipboard.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 391 | `src/vs/workbench/contrib/chat/browser/widget/chatContentMarkdownRenderer.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 392 | `src/vs/workbench/contrib/chat/browser/widget/chatContentParts/chatAgentMergeContentPart.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 393 | `src/vs/workbench/contrib/chat/browser/widget/chatContentParts/chatAnonymousRateLimitedPart.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 394 | `src/vs/workbench/contrib/chat/browser/widget/chatContentParts/chatAttachmentsContentPart.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 395 | `src/vs/workbench/contrib/chat/browser/widget/chatContentParts/chatAutoModeResolutionContentPart.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 396 | `src/vs/workbench/contrib/chat/browser/widget/chatContentParts/chatChangesSummaryPart.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 397 | `src/vs/workbench/contrib/chat/browser/widget/chatContentParts/chatConfirmationWidget.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 398 | `src/vs/workbench/contrib/chat/browser/widget/chatContentParts/chatContentParts.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 399 | `src/vs/workbench/contrib/chat/browser/widget/chatContentParts/chatElicitationContentPart.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 400 | `src/vs/workbench/contrib/chat/browser/widget/chatContentParts/chatErrorContentPart.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 401 | `src/vs/workbench/contrib/chat/browser/widget/chatContentParts/chatExternalEditContentPart.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 402 | `src/vs/workbench/contrib/chat/browser/widget/chatContentParts/chatImageGenerationBatchPart.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 403 | `src/vs/workbench/contrib/chat/browser/widget/chatContentParts/chatInlineAnchorWidget.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 404 | `src/vs/workbench/contrib/chat/browser/widget/chatContentParts/chatMarkdownContentPart.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 405 | `src/vs/workbench/contrib/chat/browser/widget/chatContentParts/chatMarkdownDecorationsRenderer.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 406 | `src/vs/workbench/contrib/chat/browser/widget/chatContentParts/chatMarkdownTableScrolling.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 407 | `src/vs/workbench/contrib/chat/browser/widget/chatContentParts/chatOutputPartStateCache.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 408 | `src/vs/workbench/contrib/chat/browser/widget/chatContentParts/chatPlanReviewPart.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 409 | `src/vs/workbench/contrib/chat/browser/widget/chatContentParts/chatProgressContentPart.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 410 | `src/vs/workbench/contrib/chat/browser/widget/chatContentParts/chatQuestionCarouselPart.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 412 | `src/vs/workbench/contrib/chat/browser/widget/chatContentParts/chatResourceGroupWidget.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 413 | `src/vs/workbench/contrib/chat/browser/widget/chatContentParts/chatRichLink.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 414 | `src/vs/workbench/contrib/chat/browser/widget/chatContentParts/chatSubagentContentPart.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 415 | `src/vs/workbench/contrib/chat/browser/widget/chatContentParts/chatSubagentOpenChat.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 416 | `src/vs/workbench/contrib/chat/browser/widget/chatContentParts/chatSuggestNextWidget.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 417 | `src/vs/workbench/contrib/chat/browser/widget/chatContentParts/chatSystemNotificationContentPart.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 418 | `src/vs/workbench/contrib/chat/browser/widget/chatContentParts/chatTextEditContentPart.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 419 | `src/vs/workbench/contrib/chat/browser/widget/chatContentParts/chatThinkingContentPart.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 420 | `src/vs/workbench/contrib/chat/browser/widget/chatContentParts/chatTipContentPart.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 421 | `src/vs/workbench/contrib/chat/browser/widget/chatContentParts/chatToolGroupSummary.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 422 | `src/vs/workbench/contrib/chat/browser/widget/chatContentParts/chatToolInputOutputContentPart.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 423 | `src/vs/workbench/contrib/chat/browser/widget/chatContentParts/chatTurnPillsPart.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 424 | `src/vs/workbench/contrib/chat/browser/widget/chatContentParts/fusionPhasePillActionViewItem.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 425 | `src/vs/workbench/contrib/chat/browser/widget/chatContentParts/media/chatAgentMergeContent.css` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 426 | `src/vs/workbench/contrib/chat/browser/widget/chatContentParts/media/chatConfirmationWidget.css` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 427 | `src/vs/workbench/contrib/chat/browser/widget/chatContentParts/media/chatImageGenerationBatchPart.css` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 428 | `src/vs/workbench/contrib/chat/browser/widget/chatContentParts/media/chatPlanReview.css` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 429 | `src/vs/workbench/contrib/chat/browser/widget/chatContentParts/media/chatQuestionCarousel.css` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 430 | `src/vs/workbench/contrib/chat/browser/widget/chatContentParts/media/chatSubagentOpenChat.css` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 431 | `src/vs/workbench/contrib/chat/browser/widget/chatContentParts/media/chatSystemNotificationContentPart.css` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 432 | `src/vs/workbench/contrib/chat/browser/widget/chatContentParts/media/chatThinkingContent.css` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 433 | `src/vs/workbench/contrib/chat/browser/widget/chatContentParts/media/chatTipContent.css` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 434 | `src/vs/workbench/contrib/chat/browser/widget/chatContentParts/toolInvocationParts/abstractToolConfirmationSubPart.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 435 | `src/vs/workbench/contrib/chat/browser/widget/chatContentParts/toolInvocationParts/chatAgentFeedbackReviewConfirmationSubPart.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 436 | `src/vs/workbench/contrib/chat/browser/widget/chatContentParts/toolInvocationParts/chatExtensionsInstallToolSubPart.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 437 | `src/vs/workbench/contrib/chat/browser/widget/chatContentParts/toolInvocationParts/chatImageGenerationProgressPart.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 438 | `src/vs/workbench/contrib/chat/browser/widget/chatContentParts/toolInvocationParts/chatModifiedFilesConfirmationSubPart.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 440 | `src/vs/workbench/contrib/chat/browser/widget/chatContentParts/toolInvocationParts/chatToolAuthenticationSubPart.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 441 | `src/vs/workbench/contrib/chat/browser/widget/chatContentParts/toolInvocationParts/chatToolConfirmationCarouselPart.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 442 | `src/vs/workbench/contrib/chat/browser/widget/chatContentParts/toolInvocationParts/chatToolConfirmationSubPart.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 443 | `src/vs/workbench/contrib/chat/browser/widget/chatContentParts/toolInvocationParts/chatToolInvocationPart.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 444 | `src/vs/workbench/contrib/chat/browser/widget/chatDragAndDrop.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 445 | `src/vs/workbench/contrib/chat/browser/widget/chatFind/chatFindModel.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 446 | `src/vs/workbench/contrib/chat/browser/widget/chatFind/chatFindWidget.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 447 | `src/vs/workbench/contrib/chat/browser/widget/chatListRenderer.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 448 | `src/vs/workbench/contrib/chat/browser/widget/chatListWidget.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 449 | `src/vs/workbench/contrib/chat/browser/widget/chatReadOnlyBanner.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 450 | `src/vs/workbench/contrib/chat/browser/widget/chatReferenceDrop.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 451 | `src/vs/workbench/contrib/chat/browser/widget/chatTurnPills.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 452 | `src/vs/workbench/contrib/chat/browser/widget/chatWidget.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 454 | `src/vs/workbench/contrib/chat/browser/widget/input/chatInputModelSelectionController.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 455 | `src/vs/workbench/contrib/chat/browser/widget/input/chatInputModelUtils.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 456 | `src/vs/workbench/contrib/chat/browser/widget/input/chatInputNotificationService.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 457 | `src/vs/workbench/contrib/chat/browser/widget/input/chatInputNotificationWidget.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 458 | `src/vs/workbench/contrib/chat/browser/widget/input/chatInputOnboardingHosts.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 459 | `src/vs/workbench/contrib/chat/browser/widget/input/chatInputPart.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 460 | `src/vs/workbench/contrib/chat/browser/widget/input/chatInputPickerActionItem.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 461 | `src/vs/workbench/contrib/chat/browser/widget/input/chatInputPickerResponsiveLayout.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 462 | `src/vs/workbench/contrib/chat/browser/widget/input/chatInputTipPresenter.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 464 | `src/vs/workbench/contrib/chat/browser/widget/input/chatModelConfigurationStore.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 465 | `src/vs/workbench/contrib/chat/browser/widget/input/chatPhoneInputPresenter.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 466 | `src/vs/workbench/contrib/chat/browser/widget/input/chatSessionArchiveNudge.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 467 | `src/vs/workbench/contrib/chat/browser/widget/input/chatSessionWorkingSet.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 468 | `src/vs/workbench/contrib/chat/browser/widget/input/delegationSessionPickerActionItem.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 473 | `src/vs/workbench/contrib/chat/browser/widget/input/editor/chatPasteProviders.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 474 | `src/vs/workbench/contrib/chat/browser/widget/input/media/chatInputNotice.css` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 475 | `src/vs/workbench/contrib/chat/browser/widget/input/media/chatInputNotificationWidget.css` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 476 | `src/vs/workbench/contrib/chat/browser/widget/input/media/chatInputPicker.css` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 477 | `src/vs/workbench/contrib/chat/browser/widget/input/modePickerActionItem.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 478 | `src/vs/workbench/contrib/chat/browser/widget/input/modelPicker/media/modelPicker.css` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 479 | `src/vs/workbench/contrib/chat/browser/widget/input/modelPicker/modelPickerActionItem.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 480 | `src/vs/workbench/contrib/chat/browser/widget/input/modelPicker/modelPickerCard.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 481 | `src/vs/workbench/contrib/chat/browser/widget/input/modelPicker/modelPickerComparison.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 482 | `src/vs/workbench/contrib/chat/browser/widget/input/modelPicker/modelPickerItemPrimitives.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 483 | `src/vs/workbench/contrib/chat/browser/widget/input/modelPicker/modelPickerItems.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 484 | `src/vs/workbench/contrib/chat/browser/widget/input/modelPicker/modelPickerLineage.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 485 | `src/vs/workbench/contrib/chat/browser/widget/input/modelPicker/modelPickerLocalModelCard.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 486 | `src/vs/workbench/contrib/chat/browser/widget/input/modelPicker/modelPickerLocalModelItems.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 487 | `src/vs/workbench/contrib/chat/browser/widget/input/modelPicker/modelPickerModelConfig.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 488 | `src/vs/workbench/contrib/chat/browser/widget/input/modelPicker/modelPickerPresentation.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 489 | `src/vs/workbench/contrib/chat/browser/widget/input/modelPicker/modelPickerTabbedWidget.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 490 | `src/vs/workbench/contrib/chat/browser/widget/input/modelPicker/modelPickerTabs.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 491 | `src/vs/workbench/contrib/chat/browser/widget/input/modelPicker/modelPickerWidget.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 492 | `src/vs/workbench/contrib/chat/browser/widget/input/permissionPickerActionItem.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 493 | `src/vs/workbench/contrib/chat/browser/widget/input/sessionTargetPickerActionItem.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 494 | `src/vs/workbench/contrib/chat/browser/widget/media/chat.css` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 496 | `src/vs/workbench/contrib/chat/browser/widget/media/chatReadOnlyBanner.css` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 497 | `src/vs/workbench/contrib/chat/browser/widget/media/chatViewWelcome.css` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 499 | `src/vs/workbench/contrib/chat/common/actions/chatContextKeys.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 500 | `src/vs/workbench/contrib/chat/common/agentHostConfigPolicy.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 502 | `src/vs/workbench/contrib/chat/common/aiCustomizationWorkspaceService.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 503 | `src/vs/workbench/contrib/chat/common/attachments/chatVariableEntries.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 504 | `src/vs/workbench/contrib/chat/common/automations/automation.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 505 | `src/vs/workbench/contrib/chat/common/automations/automationBlueprint.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 507 | `src/vs/workbench/contrib/chat/common/chat.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 508 | `src/vs/workbench/contrib/chat/common/chatAutoModeExplainability.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 510 | `src/vs/workbench/contrib/chat/common/chatImageExtraction.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 511 | `src/vs/workbench/contrib/chat/common/chatModes.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 513 | `src/vs/workbench/contrib/chat/common/chatProgressFormatting.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 514 | `src/vs/workbench/contrib/chat/common/chatService/chatQuestionCarouselHelpers.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 515 | `src/vs/workbench/contrib/chat/common/chatService/chatService.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 517 | `src/vs/workbench/contrib/chat/common/chatService/chatServiceTelemetry.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 519 | `src/vs/workbench/contrib/chat/common/chatSessionsService.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 520 | `src/vs/workbench/contrib/chat/common/chatSideChatService.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 521 | `src/vs/workbench/contrib/chat/common/chatUtilityModelService.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 522 | `src/vs/workbench/contrib/chat/common/constants.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 523 | `src/vs/workbench/contrib/chat/common/contextContrib/chatContext.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 524 | `src/vs/workbench/contrib/chat/common/customizationHarnessService.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 525 | `src/vs/workbench/contrib/chat/common/customizationMarketplaceInstallService.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 527 | `src/vs/workbench/contrib/chat/common/editing/chatEditingService.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 528 | `src/vs/workbench/contrib/chat/common/enablement.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 530 | `src/vs/workbench/contrib/chat/common/languageModels.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 531 | `src/vs/workbench/contrib/chat/common/model/chatModel.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 532 | `src/vs/workbench/contrib/chat/common/model/chatModelStore.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 534 | `src/vs/workbench/contrib/chat/common/model/chatProgressTypes/chatPlanReviewData.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 535 | `src/vs/workbench/contrib/chat/common/model/chatProgressTypes/chatQuestionCarouselData.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 536 | `src/vs/workbench/contrib/chat/common/model/chatProgressTypes/chatToolInvocation.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 538 | `src/vs/workbench/contrib/chat/common/model/chatViewModel.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 539 | `src/vs/workbench/contrib/chat/common/modelSelection.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 541 | `src/vs/workbench/contrib/chat/common/plugins/agentPluginEnablement.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 542 | `src/vs/workbench/contrib/chat/common/plugins/agentPluginService.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 544 | `src/vs/workbench/contrib/chat/common/plugins/marketplaceReference.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 545 | `src/vs/workbench/contrib/chat/common/plugins/pluginInstallService.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 546 | `src/vs/workbench/contrib/chat/common/plugins/pluginMarketplaceService.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 547 | `src/vs/workbench/contrib/chat/common/promptSyntax/hookCompatibility.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 548 | `src/vs/workbench/contrib/chat/common/promptSyntax/hookSchema.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 549 | `src/vs/workbench/contrib/chat/common/promptSyntax/hookTypes.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 553 | `src/vs/workbench/contrib/chat/common/promptSyntax/languageProviders/promptFileAttributes.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 557 | `src/vs/workbench/contrib/chat/common/promptSyntax/promptFileParser.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 558 | `src/vs/workbench/contrib/chat/common/promptSyntax/service/customizationMigrationService.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 560 | `src/vs/workbench/contrib/chat/common/promptSyntax/service/promptsService.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 561 | `src/vs/workbench/contrib/chat/common/promptSyntax/service/promptsServiceImpl.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 562 | `src/vs/workbench/contrib/chat/common/promptSyntax/utils/promptEditHelper.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 563 | `src/vs/workbench/contrib/chat/common/promptSyntax/utils/promptFilesLocator.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 564 | `src/vs/workbench/contrib/chat/common/promptSyntax/utils/promptsServiceUtils.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 565 | `src/vs/workbench/contrib/chat/common/requestParser/chatParserTypes.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 566 | `src/vs/workbench/contrib/chat/common/requestParser/chatRequestParser.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 571 | `src/vs/workbench/contrib/chat/common/tools/builtinTools/runSubagentTool.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 572 | `src/vs/workbench/contrib/chat/common/tools/builtinTools/tools.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 573 | `src/vs/workbench/contrib/chat/common/tools/languageModelToolsConfirmationService.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 574 | `src/vs/workbench/contrib/chat/common/tools/languageModelToolsService.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 575 | `src/vs/workbench/contrib/chat/common/tools/terminalToolIds.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 576 | `src/vs/workbench/contrib/chat/common/tools/toolInvocationSummary.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 577 | `src/vs/workbench/contrib/chat/common/widget/annotations.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 578 | `src/vs/workbench/contrib/chat/common/widget/chatColors.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 728 | `src/vs/workbench/contrib/codeEditor/browser/emptyTextEditorHint/emptyEditorHintActions.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 729 | `src/vs/workbench/contrib/codeEditor/browser/emptyTextEditorHint/emptyTextEditorHintController.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 731 | `src/vs/workbench/contrib/debug/node/debugAdapter.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 735 | `src/vs/workbench/contrib/extensions/browser/extensionRecommendationsService.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 736 | `src/vs/workbench/contrib/extensions/browser/extensions.contribution.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 737 | `src/vs/workbench/contrib/extensions/browser/extensionsViewlet.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 738 | `src/vs/workbench/contrib/extensions/browser/extensionsViews.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 739 | `src/vs/workbench/contrib/extensions/browser/extensionsWorkbenchService.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 740 | `src/vs/workbench/contrib/extensions/common/extensionQuery.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 743 | `src/vs/workbench/contrib/extensions/common/searchExtensionsTool.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 746 | `src/vs/workbench/contrib/files/browser/views/explorerViewer.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 748 | `src/vs/workbench/contrib/inlineCompletions/browser/inlineCompletions.contribution.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 751 | `src/vs/workbench/contrib/issue/browser/issueFormService.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 752 | `src/vs/workbench/contrib/issue/browser/issueReporterOverlay.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 753 | `src/vs/workbench/contrib/mcp/common/mcpRegistryTypes.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 754 | `src/vs/workbench/contrib/mcp/common/mcpServerRequestHandler.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 755 | `src/vs/workbench/contrib/mcp/common/mcpTypes.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 756 | `src/vs/workbench/contrib/modernUI/browser/media/editorBorder.css` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 757 | `src/vs/workbench/contrib/modernUI/browser/modernUI.contribution.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 761 | `src/vs/workbench/contrib/notebook/browser/controller/chat/cellChatActions.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 762 | `src/vs/workbench/contrib/notebook/browser/controller/editActions.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 767 | `src/vs/workbench/contrib/onboarding/browser/onboardingTryoutService.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 769 | `src/vs/workbench/contrib/preferences/browser/preferencesRenderers.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 770 | `src/vs/workbench/contrib/preferences/browser/settingsEditorSettingIndicators.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 771 | `src/vs/workbench/contrib/preferences/browser/settingsLayout.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 772 | `src/vs/workbench/contrib/quickaccess/browser/commandsQuickAccess.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 774 | `src/vs/workbench/contrib/scm/browser/scm.contribution.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 775 | `src/vs/workbench/contrib/scm/browser/scmInput.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 776 | `src/vs/workbench/contrib/search/browser/anythingQuickAccess.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 777 | `src/vs/workbench/contrib/telemetry/browser/telemetry.contribution.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 781 | `src/vs/workbench/contrib/terminal/browser/terminalMenus.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 782 | `src/vs/workbench/contrib/terminal/browser/terminalTabbedView.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 783 | `src/vs/workbench/contrib/terminal/common/terminalContextKey.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 784 | `src/vs/workbench/contrib/terminal/electron-browser/localTerminalBackend.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 785 | `src/vs/workbench/contrib/terminal/electron-browser/terminal.contribution.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 787 | `src/vs/workbench/contrib/terminal/terminalContribExports.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 789 | `src/vs/workbench/contrib/terminalContrib/telemetry/browser/terminalProfileConfigurationTelemetry.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 791 | `src/vs/workbench/contrib/themes/browser/themes.contribution.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 793 | `src/vs/workbench/contrib/userDataProfile/browser/userDataProfilesEditorModel.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 795 | `src/vs/workbench/contrib/welcomeGettingStarted/browser/gettingStarted.contribution.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 796 | `src/vs/workbench/contrib/welcomeGettingStarted/browser/gettingStarted.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 797 | `src/vs/workbench/contrib/welcomeGettingStarted/browser/media/gettingStarted.css` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 798 | `src/vs/workbench/contrib/welcomeGettingStarted/browser/startupPage.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 799 | `src/vs/workbench/contrib/welcomeGettingStarted/common/gettingStartedContent.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 800 | `src/vs/workbench/contrib/welcomeWalkthrough/browser/editor/vs_code_editor_walkthrough.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 803 | `src/vs/workbench/electron-browser/desktop.contribution.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 804 | `src/vs/workbench/electron-browser/desktop.main.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 805 | `src/vs/workbench/electron-browser/window.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 806 | `src/vs/workbench/services/accounts/browser/defaultAccount.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 807 | `src/vs/workbench/services/accounts/browser/managedSettings.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 810 | `src/vs/workbench/services/agentHost/common/agentHostFileSystemService.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 813 | `src/vs/workbench/services/authentication/browser/authenticationQueryService.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 814 | `src/vs/workbench/services/authentication/common/authenticationQuery.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 817 | `src/vs/workbench/services/chat/common/chatEntitlementService.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 818 | `src/vs/workbench/services/configuration/browser/configurationService.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 820 | `src/vs/workbench/services/extensionManagement/browser/extensionEnablementService.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 821 | `src/vs/workbench/services/extensionManagement/common/extensionManagementService.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 822 | `src/vs/workbench/services/extensionManagement/electron-browser/extensionGalleryManifestService.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 825 | `src/vs/workbench/services/extensions/common/abstractExtensionService.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 827 | `src/vs/workbench/services/extensions/common/extensionsRegistry.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 828 | `src/vs/workbench/services/extensions/electron-browser/localProcessExtensionHost.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 830 | `src/vs/workbench/services/keybinding/browser/keybindingService.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 831 | `src/vs/workbench/services/mcp/common/mcpWorkbenchManagementService.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 833 | `src/vs/workbench/services/sharedProcess/electron-browser/sharedProcessService.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 834 | `src/vs/workbench/services/themes/common/themeConfiguration.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 835 | `src/vs/workbench/services/themes/common/themeExtensionPoints.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 837 | `src/vs/workbench/services/userDataSync/browser/userDataSyncWorkbenchService.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 844 | `src/vs/workbench/workbench.common.main.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 845 | `src/vs/workbench/workbench.desktop.main.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 846 | `src/vscode-dts/vscode.proposed.chatHooks.d.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 847 | `src/vscode-dts/vscode.proposed.chatParticipantPrivate.d.ts` | dsh-ide | — | local workbench customization (fat-fork migration seed) | 1.151.1 |
| 848 | `src/vs/workbench/api/browser/mainThreadQuickDiff.ts` | dsh-ide | — | 1.151.1 upstream API/interface delta fixed for DSH-IDE product shape (stock AI peel: agentHost→chatC | 1.151.1 |
| 849 | `src/vs/workbench/api/common/extHostDataChannels.ts` | dsh-ide | — | 1.151.1 upstream API/interface delta fixed for DSH-IDE product shape (stock AI peel: agentHost→chatC | 1.151.1 |
| 850 | `src/vs/workbench/browser/parts/titlebar/commandCenterLabel.ts` | dsh-ide | — | 1.151.1 upstream API/interface delta fixed for DSH-IDE product shape (stock AI peel: agentHost→chatC | 1.151.1 |
| 851 | `src/vs/workbench/contrib/aiToolUsage/common/aiToolFingerprints.ts` | dsh-ide | — | 1.151.1 upstream API/interface delta fixed for DSH-IDE product shape (stock AI peel: agentHost→chatC | 1.151.1 |
| 852 | `src/vs/workbench/contrib/aiToolUsage/electron-browser/aiToolUsageCollectors.ts` | dsh-ide | — | 1.151.1 upstream API/interface delta fixed for DSH-IDE product shape (stock AI peel: agentHost→chatC | 1.151.1 |
| 854 | `src/vs/workbench/contrib/chat/browser/agentSessions/agentHost/agentHostCheckoutBranchPicker.ts` | dsh-ide | — | 1.151.1 upstream API/interface delta fixed for DSH-IDE product shape (stock AI peel: agentHost→chatC | 1.151.1 |
| 887 | `src/vs/workbench/contrib/chat/browser/widget/chatContentParts/chatModelRouterDecisionContentPart.ts` | dsh-ide | — | 1.151.1 upstream API/interface delta fixed for DSH-IDE product shape (stock AI peel: agentHost→chatC | 1.151.1 |
| 892 | `src/vs/workbench/contrib/chat/browser/widget/input/modelPicker/modelProviderIcons.ts` | dsh-ide | — | 1.151.1 upstream API/interface delta fixed for DSH-IDE product shape (stock AI peel: agentHost→chatC | 1.151.1 |
| 893 | `src/vs/workbench/contrib/chat/common/customizationHarness/customizationPluginOperations.ts` | dsh-ide | — | 1.151.1 upstream API/interface delta fixed for DSH-IDE product shape (stock AI peel: agentHost→chatC | 1.151.1 |
| 897 | `src/vs/workbench/contrib/mcp/common/mcpTelemetry.ts` | dsh-ide | — | 1.151.1 upstream API/interface delta fixed for DSH-IDE product shape (stock AI peel: agentHost→chatC | 1.151.1 |
| 899 | `src/vs/workbench/contrib/welcomeGettingStarted/browser/gettingStartedService.ts` | dsh-ide | — | 1.151.1 upstream API/interface delta fixed for DSH-IDE product shape (stock AI peel: agentHost→chatC | 1.151.1 |
| 900 | `src/vs/workbench/services/agentHost/common/agentHostSandboxSource.ts` | dsh-ide | — | 1.151.1 upstream API/interface delta fixed for DSH-IDE product shape (stock AI peel: agentHost→chatC | 1.151.1 |
| 901 | `src/vs/workbench/services/agentsMode/browser/agentsModeService.ts` | dsh-ide | — | 1.151.1 upstream API/interface delta fixed for DSH-IDE product shape (stock AI peel: agentHost→chatC | 1.151.1 |
| 902 | `src/vs/workbench/contrib/localization/common/localizationsActions.ts` | dsh-ide | — | AO-16: workbench.action.configureLocale is gated in the DSH-IDE shell — language is owned by DSH loc | 1.151.1 |
| 903 | `src/vs/platform/lifecycle/electron-main/lifecycleMainService.ts` | dsh-ide | — | AO-17 P1 (model B): window-all-closed keeps the IDE main alive windowless while the background core  | 1.151.1 |
| 904 | `src/vs/platform/windows/electron-main/windowImpl.ts` | dsh-ide | — | AO-17 P1: renderer crash auto-rebuild when globalThis.__DSH_IDE_RENDERER_RECOVERY__ is set (skip sto | 1.151.1 |
| 905 | `build/gulpfile.vscode.ts` | dsh-ide | — | node-pty 1.2 prebuilds layout: unpack win32-x64 prebuilds (.node/.dll/.exe) out of node_modules.asar | 1.151.1 |

## 5. forks

- `resources/darwin/code.icns`
- `resources/linux/code.png`
- `resources/server/code-192.png`
- `resources/server/code-512.png`
- `resources/server/favicon.ico`
- `resources/win32/code_150x150.png`
- `resources/win32/code_70x70.png`
- `resources/win32/code.ico`

## 6. 复现命令

```powershell
node scripts/fetch-vscode-upstream.mjs              # 上游缓存（tag 取自 lock）
node scripts/dsh-upstream-materialize.mjs           # 生成 packages/workbench
node scripts/dsh-upstream-verify.mjs                # 生成树逐字节对账 + 碰撞检查
node scripts/dsh-upstream-verify.mjs --budget       # 加 patch budget 判定（超限 exit 1）
node scripts/dsh-upstream-doctor.mjs                # 账本汇总
node scripts/gen-overlay-registry.mjs --check       # 本文件是否最新
```
