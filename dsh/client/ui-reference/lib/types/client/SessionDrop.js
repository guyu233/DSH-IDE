import { jsx as _jsx } from "react/jsx-runtime";
/** Composer drop targets that reference a Session row dragged from the Session list. */
import { useCallback, useEffect, useRef } from 'react';
import { DropZone, ReferenceIconRegular } from '@deepseek-ai/dsh-client-ui-primitives/client';
/**
 * Offer the composer this entry renders in to Session drags while it is mounted.
 * @param props - the composer's Session and the registration.
 * @returns a hidden element that locates the composer's card.
 */
export function ComposerDrop({ sessionId, registerComposer }) {
    const probe = useRef(null);
    useEffect(() => {
        const card = probe.current?.closest('[data-composer-card]');
        return card == null ? undefined : registerComposer(card, sessionId);
    }, [registerComposer, sessionId]);
    return _jsx("span", { ref: probe, hidden: true });
}
/**
 * Show a drop target over each composer that can reference the dragged Session row.
 * @param props - tracked drag, reference operation, and copy.
 * @returns the drop targets, or nothing outside a Session drag.
 */
export function SessionDropZone({ useSessionDrag, reference, t, useDocumentPortal }) {
    const Portal = useDocumentPortal();
    const drag = useSessionDrag(value => value);
    if (drag === undefined)
        return null;
    // A body portal stacks above the right Sidebar's drop target, which covers part of the composer while the Sidebar is collapsed.
    return _jsx(Portal, { children: drag.targets.map(target => (_jsx(ComposerDropTarget, { target: target, label: t('drop.reference'), dragged: drag.sessionId, reference: reference }, target.sessionId))) });
}
/** One composer's drop target bound to the dragged Session, so its drop handler keeps its identity between renders. */
function ComposerDropTarget({ target, label, dragged, reference }) {
    const drop = useCallback(() => { reference(target.sessionId, dragged); }, [reference, target.sessionId, dragged]);
    // Quiet: the composer keeps its draft readable until the pointer is over it.
    return (_jsx(DropZone, { rect: target, quiet: true, raised: true, icon: _jsx(ReferenceIconRegular, { kind: "session", size: 20 }), label: label, onDrop: drop }));
}
//# sourceMappingURL=SessionDrop.js.map