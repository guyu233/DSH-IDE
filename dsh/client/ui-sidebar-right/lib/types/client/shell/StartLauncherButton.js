import { jsx as _jsx } from "react/jsx-runtime";
/** IDE conversation-header compass: opens the Start/rightbar guide editor tab. */
import { useCallback } from 'react';
import { Button, Tooltip, isDshIdeShell } from '@deepseek-ai/dsh-client-ui-primitives/client';
import { CompassGlyph } from "../tabs/guide/GuideTitle.js";
import css from './StartLauncherButton.module.css';
/** Directly open/reveal the Start tab in the IDE shell; no launcher card. */
export function StartLauncherButton({ openTab, t }) {
    const ide = isDshIdeShell();
    const onClick = useCallback(() => {
        if (ide)
            openTab('guide', { revealIfOpened: true });
    }, [ide, openTab]);
    if (!ide)
        return null;
    const label = t('tab.guide.title');
    return (_jsx("div", { className: css.anchor, children: _jsx(Tooltip, { label: label, side: "bottom", delayMs: 500, children: _jsx(Button, { size: "sm", className: css.button, "aria-label": label, "data-sidebar-right-start-launcher": "", onClick: onClick, children: _jsx(CompassGlyph, { size: 15, className: css.icon }) }) }) }));
}
//# sourceMappingURL=StartLauncherButton.js.map