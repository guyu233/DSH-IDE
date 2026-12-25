/**
 * stock-peel-deletions — Phase 2 transform (35 §6/§4.1).
 *
 * Fixed whole-line deletions at stable upstream anchors: stock Chat/AI/MCP entry
 * points, dead contribution registrations and stock-chat-only remnants that the
 * IDE shell no longer consumes (WB-Q14 / W1-CUT).
 *
 * Every line listed below is unique in its upstream file; apply() removes those
 * exact lines and leaves all other text untouched. Absorbs 12 patches:
 * 113, 249, 255, 342, 428, 456, 539, 545, 575, 785, 787, 789.
 */
const RULES = {
  "build/ripple/vscode.jsonc": [
    "\t\t\t// Inputs of the Dev Tunnels web bundle, which packaging builds, not the transpile step.",
    "\t\t\t\"!build/next/devTunnelsWebEntry.js\",",
    "\t\t\t\"!build/next/devTunnelsShims/**\",",
  ],
  "src/vs/workbench/api/common/extHost.common.services.ts": [
    "import { ExtHostBrowserTunnelProxy, IExtHostBrowserTunnelProxy } from './extHostBrowserTunnelProxy.js';",
    "import { ExtHostMcpService, IExtHostMpcService } from './extHostMcp.js';",
    "registerSingleton(IExtHostBrowserTunnelProxy, ExtHostBrowserTunnelProxy, InstantiationType.Eager);",
    "registerSingleton(IExtHostMpcService, ExtHostMcpService, InstantiationType.Eager);",
  ],
  "src/vs/workbench/api/node/extHost.node.services.ts": [
    "import { IExtHostMpcService } from '../common/extHostMcp.js';",
    "import { NodeExtHostMpcService } from './extHostMcpNode.js';",
    "import { IExtHostBrowserTunnelProxy } from '../common/extHostBrowserTunnelProxy.js';",
    "import { NodeExtHostBrowserTunnelProxy } from './extHostBrowserTunnelProxy.js';",
    "registerSingleton(IExtHostMpcService, NodeExtHostMpcService, InstantiationType.Eager);",
    "registerSingleton(IExtHostBrowserTunnelProxy, NodeExtHostBrowserTunnelProxy, InstantiationType.Eager);",
  ],
  "src/vs/workbench/contrib/chat/browser/chatPetAchievements.ts": [
    "\treadonly hasAnimatedPropeller?: boolean;",
    "\t\t\thasAnimatedPropeller: true,",
  ],
  "src/vs/workbench/contrib/chat/browser/widget/chatContentParts/media/chatPlanReview.css": [
    ".sessions-chat .interactive-session .chat-plan-review-container > .chat-confirmation-widget2.chat-plan-review,",
  ],
  "src/vs/workbench/contrib/chat/browser/widget/input/chatInputNotificationService.ts": [
    "\treadonly agentModelPolicyError?: string;",
    "\t/** Optional setup guidance appears between the first request and its response rather than in the composer. */",
    "\treadonly placement?: 'transcript';",
  ],
  "src/vs/workbench/contrib/chat/common/modelSelection.ts": [
    "\treadonly configurationIsTransient?: boolean;",
  ],
  "src/vs/workbench/contrib/chat/common/plugins/pluginInstallService.ts": [
    "\t/** The installed plugin location, including standalone local folders. */",
    "\treadonly installedUri?: URI;",
  ],
  "src/vs/workbench/contrib/chat/common/tools/terminalToolIds.ts": [
    " * `terminalContrib/chatAgentTools/browser/tools/toolIds.ts` re-exports this",
  ],
  "src/vs/workbench/contrib/terminal/electron-browser/terminal.contribution.ts": [
    "import { TerminalNativeContribution } from './terminalNativeContribution.js';",
    "import { registerAction2 } from '../../../../platform/actions/common/actions.js';",
    "import { isMacintosh } from '../../../../base/common/platform.js';",
    "import { InstallShellScriptWithCopilotAction, registerInstallShellScriptWithCopilotMenu } from './terminalInstallActions.js';",
    "registerWorkbenchContribution2(TerminalNativeContribution.ID, TerminalNativeContribution, WorkbenchPhase.AfterRestored);",
    "if (isMacintosh) {",
    "\tregisterAction2(InstallShellScriptWithCopilotAction);",
    "\tregisterInstallShellScriptWithCopilotMenu();",
    "}",
  ],
  "src/vs/workbench/contrib/terminal/terminalContribExports.ts": [
    "import { TerminalChatCommandId, TerminalChatContextKeyStrings } from '../terminalContrib/chat/browser/terminalChat.js';",
    "import { terminalChatAgentToolsConfiguration, TerminalChatAgentToolsSettingId } from '../terminalContrib/chatAgentTools/common/terminalChatAgentToolsConfiguration.js';",
    "\tOpenTerminalSettingsLink = TerminalChatCommandId.OpenTerminalSettingsLink,",
    "\tDisableSessionAutoApproval = TerminalChatCommandId.DisableSessionAutoApproval,",
    "\tFocusMostRecentChatTerminalOutput = TerminalChatCommandId.FocusMostRecentChatTerminalOutput,",
    "\tFocusMostRecentChatTerminal = TerminalChatCommandId.FocusMostRecentChatTerminal,",
    "\tToggleChatTerminalOutput = TerminalChatCommandId.ToggleChatTerminalOutput,",
    "\tFocusChatInstanceAction = TerminalChatCommandId.FocusChatInstanceAction,",
    "\tContinueInBackground = TerminalChatCommandId.ContinueInBackground,",
    "\tAutoApprove = TerminalChatAgentToolsSettingId.AutoApprove,",
    "\tEnableAutoApprove = TerminalChatAgentToolsSettingId.EnableAutoApprove,",
    "\tAutoApproveWorkspaceNpmScripts = TerminalChatAgentToolsSettingId.AutoApproveWorkspaceNpmScripts,",
    "\tIgnoreDefaultAutoApproveRules = TerminalChatAgentToolsSettingId.IgnoreDefaultAutoApproveRules,",
    "\tBlockDetectedFileWrites = TerminalChatAgentToolsSettingId.BlockDetectedFileWrites,",
    "\tShellIntegrationTimeout = TerminalChatAgentToolsSettingId.ShellIntegrationTimeout,",
    "\tOutputLocation = TerminalChatAgentToolsSettingId.OutputLocation,",
    "\tAgentSandboxLinuxFileSystem = TerminalChatAgentToolsSettingId.AgentSandboxLinuxFileSystem,",
    "\tAgentSandboxMacFileSystem = TerminalChatAgentToolsSettingId.AgentSandboxMacFileSystem,",
    "\tChatHasTerminals = TerminalChatContextKeyStrings.ChatHasTerminals,",
    "\tChatHasHiddenTerminals = TerminalChatContextKeyStrings.ChatHasHiddenTerminals,",
    "\t...terminalChatAgentToolsConfiguration,",
  ],
  "src/vs/workbench/contrib/terminalContrib/telemetry/browser/terminalProfileConfigurationTelemetry.ts": [
    "import { TerminalChatAgentToolsSettingId } from '../../chatAgentTools/common/terminalChatAgentToolsConfiguration.js';",
    "\t{ settingId: TerminalChatAgentToolsSettingId.TerminalProfileLinux, profileType: 'chat', os: 'linux' },",
    "\t{ settingId: TerminalChatAgentToolsSettingId.TerminalProfileMacOs, profileType: 'chat', os: 'osx' },",
    "\t{ settingId: TerminalChatAgentToolsSettingId.TerminalProfileWindows, profileType: 'chat', os: 'windows' },",
  ],
}

export function apply(rel, text) {
  const victims = RULES[String(rel).replace(/\\/g, '/')]
  if (!victims) return text
  const drop = new Set(victims)
  const out = text.split('\n').filter((line) => !drop.has(line))
  return out.join('\n')
}

export default { apply }
