/**
 * product-brand-lines — Phase 2 transform (35 §6/§4.1).
 *
 * Two upstream lines name the product "VS Code" in copy the product surface rewrites
 * to DSH-IDE. Unlike product-brand-string (whole-file replaceAll on files that have
 * no other VS Code mentions), these two files mention "VS Code" elsewhere and must
 * keep upstream wording there, so the rewrite is pinned to the exact lines.
 *
 * Absorbs 2 patches: 742, 794.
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
}

export function apply(rel, text) {
  const rules = RULES[String(rel).replace(/\\/g, '/')]
  if (!rules) return text
  let out = text
  for (const [from, to] of rules) out = out.split(from).join(to)
  return out
}

export default { apply }
