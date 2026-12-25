/**
 * product-brand-lines — Phase 2 transform (35 §6/§4.1).
 *
 * Pinned product-surface copy: the product names itself DSH-IDE and has no
 * "Agents window" surface, but a few upstream files mention the old brand or window
 * wording next to other mentions that must keep the upstream text. Unlike
 * product-brand-string (whole-file replaceAll on files with no other mentions),
 * these lines are pinned to the exact text.
 *
 * Absorbs 5 patches: 742, 794, 743, 424, 770.
 */
const RULES = {
  'src/vs/workbench/contrib/extensions/common/extensionsFileTemplate.ts': [
    ['\\t// List of extensions recommended by VS Code that should not be recommended for users of this workspace.', '\\t// List of extensions recommended by DSH-IDE that should not be recommended for users of this workspace.'],
  ],
  'src/vs/workbench/contrib/webview/browser/pre/index.html': [
    ["throw new Error('An instance of the VS Code API has already been acquired');", "throw new Error('An instance of the DSH-IDE API has already been acquired');"],
  ],
  // policyDiagnosticsMarkdown: the report heading names the product; two localize() strings in the same
  // file deliberately keep upstream "VS Code" wording (checked in upstream), so only this line is pinned.
  'src/vs/workbench/browser/actions/policyDiagnosticsMarkdown.ts': [
    ["return '# VS Code Policy Diagnostics\\n\\n' +", "return '# DSH-IDE Policy Diagnostics\\n\\n' +"],
  ],
  // searchExtensionsTool: only the model description's product name is rewritten; the
  // userDescription localize string keeps upstream "VS Code extensions" wording.
  'src/vs/workbench/contrib/extensions/common/searchExtensionsTool.ts': [
    ['browsing Visual Studio Code Extensions Marketplace', 'browsing the DSH-IDE Extensions Marketplace'],
  ],
  // fusionPhasePillActionViewItem: the phase title names the DSH-IDE fusion surface.
  'src/vs/workbench/contrib/chat/browser/widget/chatContentParts/fusionPhasePillActionViewItem.ts': [
    ['"Copilot Fusion phase: {0}"', '"HydraFusion phase: {0}"'],
  ],
  // settingsEditorSettingIndicators: DSH-IDE has no Agents window; pinned to the three
  // user-facing strings that name it (other "window" wording stays upstream).
  'src/vs/workbench/contrib/preferences/browser/settingsEditorSettingIndicators.ts': [
    ['"Cannot be changed in Agents window"', '"Cannot be changed in this window"'],
    ['"This setting cannot be changed in the Agents window."', '"This setting cannot be changed in the current window."'],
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
