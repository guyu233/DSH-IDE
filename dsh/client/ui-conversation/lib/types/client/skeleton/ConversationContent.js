import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useCallback, useEffect, useRef, useState } from 'react';
import clsx from 'clsx';
import { workspaceDisplayTitle } from '@deepseek-ai/dsh-api-workspace-controller/default-workspace';
import { isDshIdeShell } from '@deepseek-ai/dsh-client-ui-primitives/client';
import { HeroShell, WorkspaceChip, workspaceLabel } from './EmptyHero.js';
import css from './ConversationRoot.module.css';
function ConversationSessionView({ renderSlot }) {
    return renderSlot('conversation.session', {});
}
function NoConversationWidthControls() {
    return null;
}
/**
 * Render the shared Conversation body and its occurrence-selected local Components.
 * @param props - Factory input, standard Session sources, and Conversation seats.
 * @returns the Conversation view, Composer, and optional width controls.
 */
export function ConversationContent(props) {
    const { sessionId, phase, hero, useSession, useSessions, useSessionStatus, useWorkspaces, useInput, useComposerBlock, useWorkspaceMark, renderSlot, renderSlotChain, moveDraft, t, useFactorySlot, } = props;
    const session = useSession(snapshot => snapshot);
    const Views = useFactorySlot('views', ConversationSessionView);
    const WidthControls = useFactorySlot('widthControls', NoConversationWidthControls);
    const [body, setBody] = useState(null);
    const pendingInteraction = useSessionStatus(snapshot => sessionId === undefined ? undefined : snapshot.get(sessionId)?.pendingInteraction);
    const inputState = useInput(s => s);
    const cwd = useSessions(s => sessionId === undefined ? undefined : s.byId[sessionId]?.cwd);
    const workspaces = useWorkspaces(s => s);
    // A plugin this package cannot import (ui-model-selection) says this session cannot
    // send; its reason is already localized by whoever raised it.
    const composerBlock = useComposerBlock(block => block);
    const marked = useWorkspaceMark(registered => registered);
    const [pickerOpen, setPickerOpen] = useState(false);
    const [pendingWorkspaceId, setPendingWorkspaceId] = useState();
    const pickerAnchor = useRef(null);
    // G16: subscribe to `dsh-ide:workspace` so a late bridge push updates Hero (one-shot IIFE missed it).
    const [ideWorkspacePath, setIdeWorkspacePath] = useState(() => {
        try {
            const path = globalThis.__DSH_IDE__?.getWorkspace?.();
            return typeof path === 'string' && path.length > 0 ? path : undefined;
        }
        catch {
            return undefined;
        }
    });
    useEffect(() => {
        const sync = () => {
            try {
                const path = globalThis.__DSH_IDE__?.getWorkspace?.();
                setIdeWorkspacePath(typeof path === 'string' && path.length > 0 ? path : undefined);
            }
            catch {
                setIdeWorkspacePath(undefined);
            }
        };
        sync();
        window.addEventListener('dsh-ide:workspace', sync);
        return () => window.removeEventListener('dsh-ide:workspace', sync);
    }, []);
    const ideWorkspaceLocked = isDshIdeShell() || ideWorkspacePath !== undefined;
    // Publish viewport and composer sizes for floating controls. Include scrollport padding so the
    // derived inset cannot change its own input. Keep the ref stable across the first Session mount to
    // avoid replacing observers.
    const seatObserver = useRef(null);
    const seatResizeRef = useCallback((seat) => {
        seatObserver.current?.disconnect();
        seatObserver.current = null;
        const scroller = seat?.parentElement ?? null;
        if (seat === null || scroller === null)
            return;
        const content = scroller.closest('[data-conversation-content]');
        /* v8 ignore next -- the scroll body renders only inside the Conversation body. */
        if (content === null)
            return;
        let width;
        // Each measurement is written only when its own value changes: the observer
        // reports both boxes whenever either moves, and repeating a value would
        // restyle every inheritor of it for nothing.
        let seatHeight;
        let viewportHeight;
        seatObserver.current = new ResizeObserver(() => {
            if (seat.offsetHeight !== seatHeight) {
                seatHeight = seat.offsetHeight;
                scroller.style.setProperty('--dsh-composer-height', `${seatHeight}px`);
            }
            if (scroller.clientHeight !== viewportHeight) {
                viewportHeight = scroller.clientHeight;
                scroller.style.setProperty('--dsh-conversation-viewport-height', `${viewportHeight}px`);
            }
            // The body is an ancestor of the whole transcript: write its property only when the width changes,
            // not on every report of the composer's height.
            if (scroller.clientWidth === width)
                return;
            width = scroller.clientWidth;
            content.style.setProperty('--dsh-conversation-viewport-width', `${width}px`);
        });
        seatObserver.current.observe(seat);
        // The scrollport's border box: its end inset changes only the content box, and no published length depends on that.
        seatObserver.current.observe(scroller, { box: 'border-box' });
    }, []);
    const sessionWorkspace = sessionId === undefined
        ? undefined
        : workspaces.items.find(workspace => workspace.sessionIds.includes(sessionId));
    const pendingWorkspace = workspaces.items.find(workspace => workspace.workspaceId === pendingWorkspaceId);
    // Clear the pending pick once the session lands in it, or when the picked
    // workspace disappears from a ready list (deleted from the sidebar).
    useEffect(() => {
        if (pendingWorkspaceId === undefined)
            return;
        if (sessionWorkspace?.workspaceId === pendingWorkspaceId
            || (workspaces.phase === 'ready' && pendingWorkspace === undefined)) {
            setPendingWorkspaceId(undefined);
        }
    }, [pendingWorkspaceId, sessionWorkspace?.workspaceId, workspaces.phase, pendingWorkspace]);
    const zone = session === undefined || inputState === undefined ? undefined : { session, input: inputState };
    // Prefer a pending choice. Use the directory name only while workspace data loads. Once loaded, show
    // the placeholder for a missing workspace so a deleted name cannot reappear.
    const storedChipTitle = pendingWorkspace?.title
        ?? (sessionId === undefined
            ? undefined
            : sessionWorkspace?.title
                ?? (workspaces.phase === 'ready' || cwd === undefined || cwd === ''
                    ? undefined
                    : workspaceLabel(cwd)));
    const chipTitle = storedChipTitle === undefined
        ? undefined
        : workspaceDisplayTitle(storedChipTitle, t('workspace.defaultName'));
    const toggleWorkspacePicker = useCallback(() => {
        // IDE folders[0] locks Hero — change folder via IDE Open Folder, not Desktop switcher.
        if (ideWorkspaceLocked)
            return;
        setPickerOpen(open => !open);
    }, [ideWorkspaceLocked]);
    // DSH_IDE_SINGLE_WORKSPACE: IDE window = folders[0]; no Desktop workspace chip.
    const heroWorkspaceRow = (_jsxs("div", { className: css.heroWorkspaceRow, children: [!isDshIdeShell() && (_jsx(WorkspaceChip, { buttonRef: pickerAnchor, label: chipTitle ?? (ideWorkspacePath !== undefined ? workspaceLabel(ideWorkspacePath) : undefined), renderSlot: renderSlot, 
                // A mark describes this Session, so it shows only while the control names this Session's workspace: not on
                // the placeholder, and not while a picked workspace is waiting for its own Session.
                marked: marked && sessionId !== undefined && chipTitle !== undefined && pendingWorkspace === undefined, menuOpen: pickerOpen, onClick: toggleWorkspacePicker, t: t })), !isDshIdeShell() && renderSlot('conversation.hero.workspace', {
                open: pickerOpen && !ideWorkspaceLocked,
                anchorRef: pickerAnchor,
                selectedId: pendingWorkspaceId ?? sessionWorkspace?.workspaceId,
                onPick: (workspaceId) => {
                    setPickerOpen(false);
                    setPendingWorkspaceId(workspaceId);
                    void props.onWorkspaceSelected(workspaceId, moveDraft).catch(() => {
                        setPendingWorkspaceId(current => current === workspaceId ? undefined : current);
                    });
                },
                onClose: () => { setPickerOpen(false); },
            }), renderSlot('conversation.hero.agentPreset', {}), sessionId === undefined ? null : _jsx("div", { className: css.heroOptions, children: renderSlot('conversation.hero.options', {}) })] }));
    // The placeholder chip ("Choose workspace") and the Workspace-trigger input travel
    // together: no workspace picked yet (cold start, no session at all), or a
    // blank session whose workspace vanished (deleted from the sidebar). The
    // bar is ONE session-maybe slot rendered unconditionally — inert is a prop,
    // not a different tree, so the textarea DOM survives the transition.
    // IDE shell already owns the folder — do not treat missing Desktop workspace chip as inert.
    const inert = sessionId === undefined || (hero && chipTitle === undefined && !ideWorkspaceLocked);
    // A raised block is the same inert posture with the blocker's own reason:
    // one disabled textarea, never a second tree. The no-workspace state wins
    // when both hold — picking a workspace is the earlier prerequisite.
    const blocked = !inert && composerBlock !== undefined;
    const inputBar = renderSlot('conversation.composer.bar', {
        variant: hero ? 'hero' : 'composer',
        occurrence: props.variant,
        ...(inert
            ? {
                disabled: true,
                placeholder: t('placeholder.workspace'),
                workspacePickerOpen: pickerOpen,
                onRequestWorkspace: () => { setPickerOpen(true); },
            }
            : blocked
                // `blocked`, not `disabled`: the bar refuses input either way, but a
                // block keeps the model seat live because choosing a model is how the
                // user clears it.
                ? { blocked: composerBlock, placeholder: composerBlock.reason }
                : hero ? { placeholder: t('placeholder.hero') } : {}),
    });
    const composerBar = (_jsxs("div", { className: clsx(css.composerStack, hero && css.composerHero), children: [hero && _jsx(HeroShell, { t: t, renderSlot: renderSlot, headline: props.headline, standalone: props.variant !== 'embedded' }), hero && heroWorkspaceRow, zone !== undefined && renderSlot('conversation.input.dock', zone), inputBar] }));
    const composer = renderSlotChain('conversation.composer', { sessionId, session, pendingInteraction }, { fallback: composerBar, fallbackOnly: sessionId === undefined, overlay: true });
    // Sticky wraps the whole chain output (fallback + elected overlay), not
    // only `.composerStack`: overlay:true renders those as siblings, and sticky
    // on the fallback alone would leave a business-owned takeover at the content
    // end off-screen when the user is not pinned to the floor.
    const composerSeat = (_jsx("div", { ref: seatResizeRef, className: css.composerSeat, "data-composer-seat": "", "data-conversation-region": "composer", children: composer }));
    return (_jsxs("div", { ref: setBody, className: clsx(css.body, props.variant === 'embedded' && css.embeddedBody), "data-conversation-content": "", "data-conversation-variant": props.variant, "data-conversation-session": sessionId, "data-conversation-region": "chat", "data-content-phase": phase, children: [renderSlot('conversation.hero.frame', { hero: hero && props.variant !== 'embedded' }, {
                children: (_jsxs("div", { className: css.scrollBody, "data-conversation-scroll": "", children: [sessionId === undefined ? null : _jsx(Views, {}), composerSeat] })),
            }), _jsx(WidthControls, { container: body, phase: phase })] }));
}
//# sourceMappingURL=ConversationContent.js.map