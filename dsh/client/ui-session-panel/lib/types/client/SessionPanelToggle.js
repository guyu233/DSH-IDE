import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/** Session header entry that shows or hides the Session panel. */
import { useId } from 'react';
import { Button, IconFlatListOutlineRegular, Tooltip } from '@deepseek-ai/dsh-client-ui-primitives/client';
import { panelElementId, toggleElementId } from "./element-ids.js";
import { presentationOf } from "./visibility.js";
import css from './SessionPanelToggle.module.css';
/**
 * Render the toggle. Its accessible name is the panel name followed by the
 * text of any indicator; the expanded state says whether the panel shows.
 * While no Chat View shows the Session, as in the trajectory View, the panel
 * has no place to show: the toggle is unavailable and its tooltip says so.
 * @param props - Session values, the room to dock, shared visibility, the toggle action, and copy.
 * @returns the header entry.
 */
export function SessionPanelToggle({ sessionId, useDockable, useVisibility, toggle, renderSlot, t, }) {
    const dockable = useDockable(entries => entries.get(sessionId));
    const shown = useVisibility(visibility => presentationOf(dockable === true, visibility, sessionId) !== 'hidden');
    const available = dockable !== undefined;
    const open = available && shown;
    const label = available ? t(open ? 'toggle.hide' : 'toggle.show') : t('toggle.unavailable');
    const nameId = useId();
    const indicatorsId = useId();
    return (_jsx(Tooltip, { label: label, side: "bottom", delayMs: 500, children: _jsxs(Button, { size: "sm", id: toggleElementId(sessionId), className: css.trigger, "aria-expanded": open, "aria-controls": open ? panelElementId(sessionId) : undefined, "aria-disabled": available ? undefined : true, "aria-labelledby": `${nameId} ${indicatorsId}`, "data-session-panel-toggle": "", onClick: () => { toggle(sessionId); }, children: [_jsx(IconFlatListOutlineRegular, { size: 16 }), _jsx("span", { id: nameId, className: css.name, children: t('panel.name') }), _jsx("span", { id: indicatorsId, className: css.indicators, children: renderSlot('conversation.session.panel.indicator', { panelShown: open }) })] }) }));
}
//# sourceMappingURL=SessionPanelToggle.js.map