/**
 * Id of a Session's panel element, which the toggle names in `aria-controls`.
 * @param sessionId - Session that owns the panel.
 * @returns the element id.
 */
export function panelElementId(sessionId) {
    return `dsh-session-panel-${sessionId}`;
}
/**
 * Id of a Session's toggle, which receives focus when its overlay closes from the keyboard.
 * @param sessionId - Session whose header holds the toggle.
 * @returns the element id.
 */
export function toggleElementId(sessionId) {
    return `dsh-session-panel-toggle-${sessionId}`;
}
//# sourceMappingURL=element-ids.js.map