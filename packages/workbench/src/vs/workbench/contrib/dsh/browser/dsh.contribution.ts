/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

// L6 product hosts only. Window runtime lives in services/dshSurface|dshShell|dshConnection.

import './chrome/dshChromeDefaults.contribution.js';
import './browser/dshBrowser.contribution.js';
import './docpreview/dshDocPreview.contribution.js';
import './chrome/dshThemeSync.js';
import './commands/dshCommands.js';
import './commands/dshSessionAi.js';
import './commands/dshCodeActions.contribution.js';
import './commands/dshIdeBus.js';
import './commands/dshDiffCommands.js';
import './commands/dshWelcomeBanner.js';
import './ai/dshInlineCompletions.contribution.js';
import './ai/dshSelectionAffordance.js';
import './capabilities/dshCapabilities.contribution.js';
import './capabilities/dshEditorContextBridge.js';
import './keybindings/dshKeybindings.contribution.js';
// Wave 1 (WB-Q22): surface-owned registrations are loaded by the assembly root
// (`vs/dsh/assembly`) only when the surface is installed + enabled. The four
// surface entries live in `vs/dsh/surfaces/<id>/index.ts` and import the host
// modules that used to be imported here:
//   conversation  -> hosts/dshViews.contribution, layout/dshViewLayoutContribution,
//                    chrome/dshStatusBar.contribution, keybindings toggle actions
//   settings      -> hosts/dshSettings.contribution
//   rightbar      -> hosts/dshSidebar.contribution
//   plugin-manager-> vs/dsh/surfaces/plugin-manager/index.ts
import './media/dshIcons.css';
import './media/dshCanvasHost.css';
// Inline-chat UI removed (R-22); DSH-owned contract + no-op service below.
import './stubs/dshInlineChatContract.js';
// R-22 left ITerminalChatService without a provider → terminal view cannot be created; DSH no-op stub.
import './stubs/dshTerminalChatServiceStub.js';
// Agents-window customization service removed; Null stub for leftover MCP / stock DI.
import '../../chat/browser/agentSessions/agentHost/agentHostCustomizationService.js';
// A3: stock MCP gallery Electron DI removed — unavailable stub for leftover marketplace inject.
import './stubs/nullMcpGalleryManifestService.js';
// Wave4: product customization marketplace Electron DI removed — inert stub for leftover inject.
import './stubs/nullCustomizationMarketplaceService.js';
// Stock QuickChat / Pet / Voice product DI → inert stubs (Conversation is DSH).
import './stubs/nullChatProductServices.js';
// W4.2 Q52: null owner for update/telemetry/customEndpoint DI tokens (Lazy registerSingleton).
import './stubs/dshNullProductServices.contribution.js';
// Wave 1: null/compat owner for removed stock Chat/AI entry-point singletons.
import './stubs/stockAiNullServices.js';
