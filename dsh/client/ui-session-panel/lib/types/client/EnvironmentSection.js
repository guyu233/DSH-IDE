/**
 * Render the Environment rows with the section's owner values. The rows render
 * straight into the section body, so a section without rows renders nothing
 * and the panel hides it.
 * @param props - the section's owner values and child renderer.
 * @returns the row outlet.
 */
export function EnvironmentSection({ presentation, dismissOverlay, renderSlot }) {
    return renderSlot('conversation.session.panel.environment.row', { presentation, dismissOverlay });
}
//# sourceMappingURL=EnvironmentSection.js.map