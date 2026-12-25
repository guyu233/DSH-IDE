/**
 * stock-ai-entry-peel — Phase 2 transform (35 §6/§4.1).
 *
 * Stock Chat/AI product entry points are removed from DSH-IDE (WB-Q14 / W1-CUT):
 * the Copilot local lint plugin, dictation, terminal chat/chatAgentTools contributions,
 * the agent-plugin search context key and four extension points that only stock chat
 * consumes. Each is a fixed line deletion at a stable upstream anchor.
 *
 * 2026-12-27 (batch28): the @agentPlugins extension-query filter, the agentPlugins
 * search command and the IssueSource.AgentsWindow reporter branch are peeled too.
 *
 * Absorbs 8 patches: 056, 727, 741, 786, 826, 738, 740, 751.
 */
const RULES = {
  'build/lib/oxlintConfig.ts': [
    ["\t'copilot-local': './extensions/copilot/.eslintplugin/index.ts',\n", ''],
  ],
  'src/vs/workbench/contrib/codeEditor/browser/codeEditor.contribution.ts': [
    ["import './dictation/editorDictation.js';\n", ''],
  ],
  'src/vs/workbench/contrib/terminal/terminal.all.ts': [
    ["import '../terminalContrib/chatAgentTools/browser/terminal.chatAgentTools.contribution.js';\n", ''],
    ["import '../terminalContrib/chat/browser/terminal.chat.contribution.js';\n", ''],
  ],
  'src/vs/workbench/contrib/extensions/common/extensions.ts': [
    ["export const SearchAgentPluginsContext = new RawContextKey<boolean>('searchAgentPlugins', false);\n", ''],
  ],
  'src/vs/workbench/services/extensions/common/extensionPoints.json': [
    ['\t"chatResources",\n', ''],
    ['\t"chatViewsWelcome",\n', ''],
    ['\t"mcpServerDefinitionProviders",\n', ''],
  ],
  // @agentPlugins is an agent-plugin marketplace filter; the query parser drops it.
  'src/vs/workbench/contrib/extensions/browser/extensionsViews.ts': [
    [' && !/@agentPlugins/i.test(query)', ''],
  ],
  'src/vs/workbench/contrib/extensions/common/extensionQuery.ts': [
    ["'agentPlugins', ", ''],
  ],
  // The internal issue reporter branch for the Agents window is gone in DSH-IDE.
  'src/vs/workbench/contrib/issue/browser/issueFormService.ts': [
    [' || issueSource === IssueSource.AgentsWindow', ''],
  ],
}

export function apply(rel, text) {
  const rules = RULES[String(rel).replace(/\\/g, '/')]
  if (!rules) return text
  let out = text
  for (const [from, to] of rules) out = out.split(from).join(to)
  return out
}

export default { apply }
