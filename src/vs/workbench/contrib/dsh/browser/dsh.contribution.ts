/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

// L6 product hosts only. Window runtime lives in services/dshSurface|dshShell|dshConnection.

import './chrome/dshChromeDefaults.contribution.js';
import './commands/dshCommands.js';
import './commands/dshWelcomeBanner.js';
import './keybindings/dshKeybindings.contribution.js';
import './hosts/dshViews.contribution.js';
import './hosts/dshSettings.contribution.js';
import './layout/dshViewLayoutContribution.js';
import './media/dshIcons.css';
// Inline-chat UI is stripped; keep a no-op IInlineChatSessionService for DI consumers.
import '../../inlineChat/browser/inlineChatSessionServiceStub.js';
// Agents-window customization service removed; Null stub for leftover MCP / stock DI.
import '../../chat/browser/agentSessions/agentHost/agentHostCustomizationService.js';
