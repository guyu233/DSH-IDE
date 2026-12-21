import { jsx as _jsx } from "react/jsx-runtime";
/** Window-chrome controls for the fully hidden sidebar (frame shell.leading seat). */
import { IconNewChatOutlineRegular, Tooltip, } from '@deepseek-ai/dsh-client-ui-primitives/client';
import css from './HeaderLeadingControls.module.css';
/**
 * New Session control in the frame's window-chrome seat.
 * The frame mounts this seat for hidden sidebars and owns its placement.
 * Web leaves this seat empty; Desktop retains New Session.
 * @param props - Injected sidebar actions, the global access Hook, and the sidebar locale seat.
 * @returns New Session on Desktop while access allows `session/create`.
*/
export function HeaderLeadingControls({ startSession, trackEntryClick, useRemoteAccess, useShortcuts, t, }) {
    // A page whose access snapshot excludes session/create leaves this seat empty.
    const canStartSession = useRemoteAccess('session/create');
    const desktop = document.documentElement.hasAttribute('data-platform');
    const newShortcut = useShortcuts(rows => rows.find(row => row.id === 'session.new'));
    return (_jsx("div", { className: css.controls, children: desktop && canStartSession && (_jsx(Tooltip, { label: t('session.new.label'), shortcutKeys: newShortcut?.keys, delayMs: 500, children: _jsx("button", { type: "button", className: css.iconButton, "aria-label": t('session.new.label'), "aria-keyshortcuts": newShortcut?.aria, onClick: () => {
                    trackEntryClick({ menu_name: 'new_session', position: 'titlebar' });
                    startSession();
                }, children: _jsx(IconNewChatOutlineRegular, { size: 16 }) }) })) }));
}
//# sourceMappingURL=HeaderLeadingControls.js.map