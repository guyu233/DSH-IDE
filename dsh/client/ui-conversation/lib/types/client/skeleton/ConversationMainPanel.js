import { jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useState } from 'react';
import { isDshIdeShell } from '@deepseek-ai/dsh-client-ui-primitives/client';
import { conversationPhase } from "../contract/snapshot.js";
import { ConversationWidthControls } from "./ConversationWidthControls.js";
import css from './ConversationRoot.module.css';
const CONTENT_SLOTS = { widthControls: ConversationWidthControls };
function readIdeWorkspacePath() {
    try {
        const path = globalThis.__DSH_IDE__?.getWorkspace?.();
        return typeof path === 'string' && path.trim().length > 0 ? path : undefined;
    }
    catch {
        return undefined;
    }
}
/**
 * Render the existing main Conversation frame around the extracted content.
 * @param props - the original `main.conversation` Slot props.
 * @returns the unchanged root, Header, content, and width-control subtree.
 */
export function ConversationMainPanel(props) {
    const { sessionId, useSession, useSessions, useConversation, renderSlot, renderFactorySlot, openWorkspace } = props;
    const session = useSession(s => s);
    const conversation = useConversation(s => s);
    const shellPhase = session === undefined || conversation === undefined
        ? 'blank'
        : conversationPhase(session, conversation);
    const openState = session?.openState;
    const summaryBlank = useSessions(s => sessionId === undefined ? undefined : s.byId[sessionId]?.blank);
    // IDE-DEF-26: folders[0] present without a Session is boot settling — never the
    // Desktop "pick a workspace / New Session" hero (composer would be inert).
    const [ideFolderOpen, setIdeFolderOpen] = useState(() => isDshIdeShell() && readIdeWorkspacePath() !== undefined);
    useEffect(() => {
        if (!isDshIdeShell())
            return;
        const sync = () => { setIdeFolderOpen(readIdeWorkspacePath() !== undefined); };
        sync();
        window.addEventListener('dsh-ide:workspace', sync);
        return () => window.removeEventListener('dsh-ide:workspace', sync);
    }, []);
    const awaitingIdeSession = sessionId === undefined && ideFolderOpen;
    // Hide the composer while replay could still switch between hero and docked layouts. A summary that
    // already establishes a blank Session can show the hero even before opening or after an open
    // failure.
    const settling = awaitingIdeSession
        || (sessionId !== undefined && shellPhase === 'blank' && openState === 'loading' && summaryBlank !== true);
    const hero = !awaitingIdeSession && (sessionId === undefined
        || (shellPhase === 'blank' && (openState === 'open' || summaryBlank === true)));
    const phase = settling ? 'settling' : hero ? 'hero' : 'active';
    return (_jsxs("div", { className: css.root, "data-phase": phase, children: [renderSlot('conversation.header', {}), renderFactorySlot('conversation.content', {
                variant: 'main',
                phase,
                hero,
                onWorkspaceSelected: openWorkspace,
            }, {
                slots: CONTENT_SLOTS,
            })] }));
}
//# sourceMappingURL=ConversationMainPanel.js.map