/**
 * stock-ai-entry-peel — Phase 2 transform (35 §6/§4.1).
 *
 * Stock Chat/AI product entry points are removed from DSH-IDE (WB-Q14 / W1-CUT):
 * the Copilot local lint plugin, dictation, terminal chat/chatAgentTools contributions,
 * the agent-plugin search context key and four extension points that only stock chat
 * consumes. Each is a fixed line deletion at a stable upstream anchor.
 *
 * Absorbs 5 patches: 056, 727, 741, 786, 826.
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
}

export function apply(rel, text) {
  const rules = RULES[String(rel).replace(/\\/g, '/')]
  if (!rules) return text
  let out = text
  for (const [from, to] of rules) out = out.split(from).join(to)
  return out
}

export default { apply }
