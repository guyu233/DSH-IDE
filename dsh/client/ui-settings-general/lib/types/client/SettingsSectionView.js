/**
 * Render the requested entry with the caller's leave action.
 * @param props - the caller's entry id and leave action, plus the declared child render share.
 * @returns the entry, or nothing when no entry has that id.
 */
export function SettingsSectionView({ id, close, renderSlot }) {
    return renderSlot('settings.section', { close }, { only: id });
}
//# sourceMappingURL=SettingsSectionView.js.map