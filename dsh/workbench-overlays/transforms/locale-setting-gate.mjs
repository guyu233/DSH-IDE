/**
 * locale-setting-gate — Phase 2 transform (35 §6/§4.1).
 *
 * AO-16: in the DSH-IDE shell the UI language is DSH `locale.preference` (Host-mirrored
 * to `--locale`) — the stock VS Code language-pack switch is gated off with a notice
 * that points at the DSH setting. Fixed anchor rewrite in the configure-language action.
 *
 * Absorbs 1 patch: 902 (localizationsActions.ts).
 */
const RULES = {
  "src/vs/workbench/contrib/localization/common/localizationsActions.ts": [
    ["import { ILanguagePackItem, ILanguagePackService } from '../../../../platform/languagePacks/common/languagePacks.js';\nimport { ILocaleService } from '../../../services/localization/common/locale.js';\nimport { IExtensionsWorkbenchService } from '../../extensions/common/extensions.js';\n\nexport class ConfigureDisplayLanguageAction extends Action2 {\n\tpublic static readonly ID = 'workbench.action.configureLocale';", "import { ILanguagePackItem, ILanguagePackService } from '../../../../platform/languagePacks/common/languagePacks.js';\nimport { ILocaleService } from '../../../services/localization/common/locale.js';\nimport { IExtensionsWorkbenchService } from '../../extensions/common/extensions.js';\nimport { getDshThemeBridge } from '../../../services/dshShell/common/dshThemeBridge.js';\nimport { INotificationService } from '../../../../platform/notification/common/notification.js';\n\nexport class ConfigureDisplayLanguageAction extends Action2 {\n\tpublic static readonly ID = 'workbench.action.configureLocale';"],
    ["\t\tconst localeService: ILocaleService = accessor.get(ILocaleService);\n\t\tconst extensionWorkbenchService: IExtensionsWorkbenchService = accessor.get(IExtensionsWorkbenchService);\n\n\t\tconst installedLanguages = await languagePackService.getInstalledLanguages();\n\n\t\tconst disposables = new DisposableStore();\n", "\t\tconst localeService: ILocaleService = accessor.get(ILocaleService);\n\t\tconst extensionWorkbenchService: IExtensionsWorkbenchService = accessor.get(IExtensionsWorkbenchService);\n\n\t\t// AO-16 gate: in the DSH-IDE shell the UI language is DSH's locale.preference (Host-mirrored\n\t\t// to VS Code --locale), never a second VS Code language-pack switch.\n\t\tif (getDshThemeBridge() !== undefined) {\n\t\t\taccessor.get(INotificationService).info(localize('dshConfigureLocale', \"界面语言由 DSH 设置统一管理：请在 DeepSeek Harness 设置 → 通用 → 语言 中切换，IDE 会随语言包重启并恢复窗口。\"));\n\t\t\treturn;\n\t\t}\n\n\t\tconst installedLanguages = await languagePackService.getInstalledLanguages();\n\n\t\tconst disposables = new DisposableStore();\n"],
  ],
}

export function apply(rel, text) {
  const rules = RULES[String(rel).replace(/\\/g, '/')]
  if (!rules) return text
  let out = text
  for (const [from, to] of rules) {
    if (out.includes(from)) out = out.split(from).join(to)
  }
  return out
}

export default { apply }
