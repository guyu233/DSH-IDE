import { jsx as _jsx } from "react/jsx-runtime";
import { WarningNotice } from "../WarningNotice.js";
/**
 * Show a warning while fonts are unavailable for the current preview.
 * @param props - missing font families, localized copy, and the document portal for the details.
 * @returns a warning button and its anchored details, or nothing when fonts are available.
 */
export function FontNotice({ fonts, t, Portal }) {
    if (fonts.length === 0)
        return null;
    return _jsx(WarningNotice, { items: fonts, triggerLabel: t('viewMissingFonts', { count: fonts.length }), title: t('missingFontsTitle'), description: t('missingFontsDescription'), countLabel: t('missingFontsCount', { count: fonts.length }), closeLabel: t('closeDetails'), marker: "office-font", Portal: Portal });
}
//# sourceMappingURL=FontNotice.js.map