/**
 * localization-rebrand — Phase 2 transform (35 §6/§4.1).
 *
 * Product surface names itself DSH-IDE: messages formatted through the core NLS
 * formatter, the extension-NLS translator and the extension-host localization
 * service pass their message template through `rebrandProductName` so stock
 * "VS Code" wording never reaches the UI. Arguments (file names, workspace names,
 * URLs) stay untouched.
 *
 * Absorbs 3 patches: 178 (src/vs/nls.ts), 197 (extensionNls.ts), 253 (extHostLocalizationService.ts).
 */
const RULES = {
  "src/vs/nls.ts": [
    ["/*---------------------------------------------------------------------------------------------\n *  Copyright (c) Microsoft Corporation. All rights reserved.\n *  Licensed under the MIT License. See License.txt in the project root for license information.\n *--------------------------------------------------------------------------------------------*/\n\nexport function getNLSMessages", "/*---------------------------------------------------------------------------------------------\n *  Copyright (c) Microsoft Corporation. All rights reserved.\n *  Licensed under the MIT License. See License.txt in the project root for license information.\n *--------------------------------------------------------------------------------------------*/\n\nimport { rebrandProductName } from './base/common/productBrand.js';\n\nexport function getNLSMessages"],
    ["function _format(message: string, args: (string | number | boolean | undefined | null)[]): string {\n\tlet result: string;", "function _format(message: string, args: (string | number | boolean | undefined | null)[]): string {\n\t// Rebrand only the message template. Arguments can be user data (file names,\n\t// workspace names, URLs) and must never be rewritten.\n\tmessage = rebrandProductName(message);\n\n\tlet result: string;"],
  ],
  "src/vs/platform/extensionManagement/common/extensionNls.ts": [
    ["import { ILocalizedString } from '../../action/common/action.js';\n", "import { rebrandProductName } from '../../../base/common/productBrand.js';\nimport { ILocalizedString } from '../../action/common/action.js';\n"],
    ["const message: string | undefined = typeof translated === 'string' ? translated : translated?.message;", "const message: string | undefined = rebrandProductName(typeof translated === 'string' ? translated : translated?.message ?? '');"],
    ["const originalMessage: string | undefined = typeof original === 'string' ? original : original?.message;", "const originalMessage: string | undefined = rebrandProductName(typeof original === 'string' ? original : original?.message ?? '');"],
  ],
  "src/vs/workbench/api/common/extHostLocalizationService.ts": [
    ["import { LANGUAGE_DEFAULT } from '../../../base/common/platform.js';\nimport { format2 } from '../../../base/common/strings.js';\n", "import { LANGUAGE_DEFAULT } from '../../../base/common/platform.js';\nimport { rebrandProductName } from '../../../base/common/productBrand.js';\nimport { format2 } from '../../../base/common/strings.js';\n"],
    ["return format2(message, (args ?? {}));", "return rebrandProductName(format2(message, (args ?? {})));"],
    ["return format2(str ?? message, (args ?? {}));", "return rebrandProductName(format2(str ?? message, (args ?? {})));"],
  ],
}

export function apply(rel, text) {
  const rules = RULES[String(rel).replace(/\\/g, '/')]
  if (!rules) return text
  if (text.includes('rebrandProductName')) return text
  let out = text
  for (const [from, to] of rules) {
    if (out.includes(from)) out = out.split(from).join(to)
  }
  return out
}

export default { apply }
