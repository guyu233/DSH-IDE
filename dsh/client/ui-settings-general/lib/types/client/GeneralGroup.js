/** @param props - authorized legacy item renderer. @returns the default preferences. */
export function GeneralGroup({ renderSlot }) {
    return renderSlot('settings.general.item', {});
}
/** @param props - authorized display renderer. @returns the session display preferences. */
export function DisplayGroup({ renderSlot }) {
    return renderSlot('settings.general.group.display.item', {});
}
/** @param props - authorized interaction renderer. @returns the interaction preferences. */
export function InteractionGroup({ renderSlot }) {
    return renderSlot('settings.general.group.interaction.item', {});
}
/** @param props - authorized notifications renderer. @returns the available notification preferences. */
export function NotificationsGroup({ renderSlot }) {
    return renderSlot('settings.general.group.notifications.item', {});
}
/** @param props - authorized data renderer. @returns the data preferences. */
export function DataGroup({ renderSlot }) {
    return renderSlot('settings.general.group.data.item', {});
}
/** @param props - authorized updates renderer. @returns release and update preferences. */
export function UpdatesGroup({ renderSlot }) {
    return renderSlot('settings.general.group.updates.item', {});
}
//# sourceMappingURL=GeneralGroup.js.map