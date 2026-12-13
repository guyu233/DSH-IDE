/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

// L6 product hosts only. Window runtime lives in services/dshSurface|dshShell|dshConnection.

import './chrome/dshChromeDefaults.contribution.js';
import './chrome/dshThemeSync.js';
import './chrome/dshStatusBar.contribution.js';
import './commands/dshCommands.js';
import './commands/dshSessionAi.js';
import './commands/dshCodeActions.contribution.js';
import './commands/dshIdeCommandBridge.js';
import './commands/dshDiffCommands.js';
import './commands/dshWelcomeBanner.js';
import './ai/dshInlineCompletions.contribution.js';
import './ai/dshSelectionAffordance.js';
import './capabilities/dshCapabilities.contribution.js';
import './capabilities/dshEditorContextBridge.js';
import './keybindings/dshKeybindings.contribution.js';
import './hosts/dshViews.contribution.js';
import './hosts/dshSettings.contribution.js';
import './hosts/dshSidebar.contribution.js';
import './layout/dshViewLayoutContribution.js';
import './media/dshIcons.css';
import './media/dshCanvasHost.css';
// Inline-chat UI is stripped; keep a no-op IInlineChatSessionService for DI consumers.
import '../../inlineChat/browser/inlineChatSessionServiceStub.js';
// Agents-window customization service removed; Null stub for leftover MCP / stock DI.
import '../../chat/browser/agentSessions/agentHost/agentHostCustomizationService.js';
// A3: stock MCP gallery Electron DI removed — unavailable stub for leftover marketplace inject.
import './stubs/nullMcpGalleryManifestService.js';
// Wave4: product customization marketplace Electron DI removed — inert stub for leftover inject.
import './stubs/nullCustomizationMarketplaceService.js';
// Stock QuickChat / Pet / Voice product DI → inert stubs (Conversation is DSH).
import './stubs/nullChatProductServices.js';
