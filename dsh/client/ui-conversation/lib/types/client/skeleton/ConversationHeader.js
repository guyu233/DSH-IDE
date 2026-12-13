import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/** Resident conversation navigation and Session-specific header content. */
import clsx from 'clsx';
import { Button, IconPanelLeftOutlineRegular, isDshIdeShell, } from '@deepseek-ai/dsh-client-ui-primitives/client';
import { conversationPhase } from "../contract/snapshot.js";
import css from './ConversationRoot.module.css';
/**
 * IDE empty/home header: Host only mounts `[data-sidebar-right-expand]` on a
 * Session header corner. Compose-shell redirects that glyph to the Sessions
 * ViewPane — without a Session the affordance vanished. Keep one here.
 */
function IdeSessionsSidebarExpand() {
    return (_jsx(Button, { size: "sm", className: css.ideSidebarExpand, "aria-label": "Open conversation sidebar", "data-sidebar-right-expand": true, children: _jsx(IconPanelLeftOutlineRegular, { className: css.ideSidebarExpandIcon }) }));
}
/**
 * Keeps global navigation available before a Session exists.
 * @param props - Optional Session sources and authorized header slots.
 * @returns The persistent header with any selected Session's title and views.
 */
export function ConversationHeader({ sessionId, useSession, useConversation, renderSlot }) {
    const session = useSession(s => s);
    const conversation = useConversation(s => s);
    const blank = session === undefined || conversation === undefined
        || (session.blank && conversationPhase(session, conversation) === 'blank');
    const ideEmptyCorner = sessionId === undefined && isDshIdeShell();
    return (_jsxs("header", { className: clsx(css.header, blank && css.headerBlank), "data-window-drag": true, children: [_jsx("div", { className: css.headerLeading, "data-conversation-header-leading": "", children: renderSlot('conversation.header.leading', {}) }), sessionId === undefined
                // The empty title row keeps the blank-Session header height, so the
                // Hero centers its input card at the same offset before a Session exists.
                // IDE: keep the Sessions-sidebar expand glyph (compose-shell → ViewPane).
                ? (_jsx("div", { className: css.titleRow, children: ideEmptyCorner ? (_jsx("div", { className: css.headerCorner, "data-conversation-header-corner": "", children: _jsx(IdeSessionsSidebarExpand, {}) })) : null }))
                : renderSlot('conversation.session.header', { hideChrome: blank })] }));
}
//# sourceMappingURL=ConversationHeader.js.map