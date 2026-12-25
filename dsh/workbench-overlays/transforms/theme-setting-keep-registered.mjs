/**
 * theme-setting-keep-registered — Phase 2 transform (35 §6/§4.1).
 *
 * Upstream registers the color-theme setting; DSH-IDE keeps the key registered (DSH's
 * dshThemeSync writes to it, and product UI commands/menus are peeled separately).
 * Two explanation comments are inserted before the closing brace of
 * `colorThemeSettingSchema`, anchored on the `errorMessage` line. Pure insertion.
 *
 * Absorbs 1 patch: 834.
 */
const REL = 'src/vs/workbench/services/themes/common/themeConfiguration.ts'
const FROM = "\terrorMessage: nls.localize('colorThemeError', \"Theme is unknown or not installed.\"),\n};\nconst preferredDarkThemeSettingSchema"
const TO = "\terrorMessage: nls.localize('colorThemeError', \"Theme is unknown or not installed.\"),\n\t// DSH-IDE: keep registered for dshThemeSync writes; product UI is peeled (commands/menus).\n\t// Do NOT set included:false — that unregisters the key and breaks USER updates.\n};\nconst preferredDarkThemeSettingSchema"

export function apply(rel, text) {
  if (String(rel).replace(/\\/g, '/') !== REL) return text
  return text.split(FROM).join(TO)
}

export default { apply }
