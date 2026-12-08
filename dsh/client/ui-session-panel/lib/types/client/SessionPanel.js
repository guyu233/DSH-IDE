import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
/** Floating Session panel in the Chat View's aside: section titles drawn from the section roster, bodies from the section slot. */
import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, } from 'react';
import { IconDragHandleOutlineRegular, isBehindModal, observeComposition, useRowDragPreview } from '@deepseek-ai/dsh-client-ui-primitives/client';
import { panelElementId, toggleElementId } from "./element-ids.js";
import { ENVIRONMENT_SECTION_ID } from "./sections.js";
import { presentationOf } from "./visibility.js";
import css from './SessionPanel.module.css';
/**
 * Close the overlay on Escape and on a pointerdown outside the panel. The
 * toggle and open menus, such as a row's context menu, count as inside; a
 * modal above the page and an input method composing text keep Escape, as
 * does a handler that already took it. Escape returns focus to the toggle
 * when focus was inside the panel.
 * @param panel - the overlay element.
 * @param open - whether the overlay shows; false detaches the listeners.
 * @param toggleId - id of the Session's toggle.
 * @param close - closes the overlay.
 */
function useOverlayDismissal(panel, open, toggleId, close) {
    useEffect(() => {
        if (!open)
            return;
        const composition = observeComposition(document);
        const inside = (target) => panel.current?.contains(target) === true
            || document.getElementById(toggleId)?.contains(target) === true
            || target.closest?.('[role="menu"]') != null;
        const onPointerDown = (event) => {
            if (!inside(event.target))
                close();
        };
        const onKeyDown = (event) => {
            if (event.key !== 'Escape' || composition.guards(event) || event.defaultPrevented || isBehindModal(panel.current))
                return;
            event.preventDefault();
            const focused = panel.current?.contains(document.activeElement) === true;
            close();
            if (focused)
                document.getElementById(toggleId)?.focus();
        };
        document.addEventListener('pointerdown', onPointerDown);
        document.addEventListener('keydown', onKeyDown);
        return () => {
            document.removeEventListener('pointerdown', onPointerDown);
            document.removeEventListener('keydown', onKeyDown);
            composition.dispose();
        };
    }, [panel, open, toggleId, close]);
}
/**
 * Hand focus to the toggle when the panel hides with the keyboard inside it,
 * as when a narrower gutter hides the docked panel: the focused control is
 * gone and the toggle is the control that brings it back.
 * @param hidden - whether the panel renders nothing.
 * @param toggleId - id of the Session's toggle.
 * @returns focus handlers for the panel element.
 */
function useFocusReturn(hidden, toggleId) {
    const inside = useRef(false);
    useEffect(() => {
        if (!hidden || !inside.current)
            return;
        inside.current = false;
        document.getElementById(toggleId)?.focus({ preventScroll: true });
    }, [hidden, toggleId]);
    return useMemo(() => ({
        onFocus: () => { inside.current = true; },
        onBlur: (event) => {
            // Removal can report no next target; only a move to another element leaves the panel.
            if (event.relatedTarget !== null && !event.currentTarget.contains(event.relatedTarget))
                inside.current = false;
        },
    }), []);
}
/** The half of a section the pointer is over, which is the side a dropped section lands on. */
function sectionHalf(event) {
    const rect = event.currentTarget.getBoundingClientRect();
    return event.clientY < rect.top + rect.height / 2 ? 'before' : 'after';
}
/**
 * Whether the reader can move a section: at least two of the sections that
 * show have a drag handle. With one, every place it could land is the place
 * it has, since a section always lands after Environment. CSS hides a
 * section whose body rendered nothing, so the answer is read from the page.
 * @param head - a section's title row.
 * @returns whether a drag can change the order.
 */
function canReorder(head) {
    const panel = head.closest('[data-session-panel]');
    /* v8 ignore next -- a title row renders only inside the panel. */
    if (panel === null)
        return false;
    let movable = 0;
    for (const section of panel.querySelectorAll('[data-session-panel-section]')) {
        if (section.querySelector('[data-session-panel-grip]') !== null && getComputedStyle(section).display !== 'none')
            movable += 1;
    }
    return movable >= 2;
}
/**
 * Decide the motion for a change in what the panel shows. The panel plays
 * its entrance or exit only when the reader's press shows or hides it: the
 * toggle, or a press that closes the overlay. A change in the room to dock
 * shows or hides the panel at once, as when a panel mounts and learns its
 * room, on a switch to another Session, or when the window resizes. Nothing
 * plays for a reader who asked for reduced motion.
 * @param motion - what the panel showed at its last render.
 * @param presentation - how the panel shows now.
 * @param fits - whether the panel has room to dock now.
 * @param reducedMotion - whether the reader asks for reduced motion now.
 * @returns the state for this render.
 */
function motionAfter(motion, presentation, fits, reducedMotion) {
    const before = motion.presentation;
    if ((before === 'hidden') === (presentation === 'hidden'))
        return { ...motion, presentation, fits };
    if (motion.fits !== fits || reducedMotion)
        return { presentation, fits };
    return before === 'hidden' ? { presentation, fits, phase: 'enter' } : { presentation, fits, phase: 'exit', leaving: before };
}
/**
 * Let the reader reorder the sections by dragging a section's title row onto
 * another section. The drag is the browser's own, with an offscreen copy of
 * the title row as its image, and a drop moves the section through
 * `moveSection`: to the side of the target the pointer's half names, and
 * always after Environment, whose own title row is no drag source. A drag
 * does not start while fewer than two shown sections can move.
 * @param moveSection - moves a section beside another.
 * @returns the section being dragged, where it would land, and the handlers for a section and its title row.
 */
function useSectionReorder(moveSection) {
    const preview = useRowDragPreview(css.dragPreview);
    const [dragged, setDragged] = useState();
    const [target, setTarget] = useState();
    const end = () => {
        setDragged(undefined);
        setTarget(undefined);
    };
    const placementOver = (id, event) => id === ENVIRONMENT_SECTION_ID ? 'after' : sectionHalf(event);
    return {
        dragged,
        target,
        section: (id) => ({
            onDragOver: (event) => {
                if (dragged === undefined)
                    return;
                event.preventDefault();
                event.dataTransfer.dropEffect = 'move';
                const placement = placementOver(id, event);
                setTarget(current => dragged === id
                    ? undefined
                    : current?.id === id && current.placement === placement ? current : { id, placement });
            },
            onDragLeave: (event) => {
                // Leaving a child for another part of the section also reports a leave, and browsers name no next
                // target for it; the pointer's position says whether the drag left the section.
                const rect = event.currentTarget.getBoundingClientRect();
                const inside = event.clientX >= rect.left && event.clientX < rect.right && event.clientY >= rect.top && event.clientY < rect.bottom;
                if (!inside)
                    setTarget(current => current?.id === id ? undefined : current);
            },
            onDrop: (event) => {
                if (dragged === undefined)
                    return;
                event.preventDefault();
                moveSection(dragged, id, placementOver(id, event));
                end();
            },
        }),
        head: (id) => id === ENVIRONMENT_SECTION_ID
            ? {}
            : {
                draggable: true,
                onDragStart: (event) => {
                    if (!canReorder(event.currentTarget)) {
                        event.preventDefault();
                        return;
                    }
                    event.dataTransfer.effectAllowed = 'move';
                    event.dataTransfer.setData('application/x-dsh-session-panel-section', id);
                    setDragged(id);
                    preview.start(event);
                },
                onDragEnd: () => {
                    if (preview.clear())
                        end();
                },
            },
    };
}
/**
 * Render the panel while it docks or shows as an overlay, and always its
 * dock probe. Each section keeps its title row and body; CSS hides a section
 * whose body rendered nothing. The overlay closes on Escape and on an
 * outside pointerdown. CSS sizes the docked panel from the Chat View's end
 * gutter and makes the probe 1px wide while the panel has room to dock: that
 * gutter holds it, or the transcript can move aside to leave it. The plugin
 * observes the probe, so the panel renders again only when the docking
 * decision flips. While the docking preference is on, the probe carries the
 * mark that has the Conversation body keep the panel's room free. A press
 * that shows or hides the panel plays its entrance or exit, and the probe
 * then carries the mark that makes the Conversation scrollport's padding and
 * the Chat aside layer's end margin move over the same time; a leaving panel
 * stays until its exit ends. A panel that
 * shows or hides for its room, as on a switch to another Session or a resized
 * window, does so at once. The title row of every section but
 * Environment is draggable, which reorders the sections, and holds a drag
 * handle that its stylesheet shows on hover.
 * @param props - Session values, shared visibility, sections and their move action, the dock probes and their ref factory, and copy.
 * @returns the dock probe and, unless hidden, the panel.
 */
export function SessionPanel({ sessionId, useVisibility, useSections, useProbes, createProbeRef, closeOverlay, moveSection, renderSlot, useMediaQuery, t, }) {
    const probe = useId();
    // One ref lifecycle for this mounted panel: the entry remounts with its Session, so the Session is fixed.
    const [probeRef] = useState(() => createProbeRef(sessionId, probe));
    const fits = useProbes(probes => probes.get(probe) === true);
    const presentation = useVisibility(visibility => presentationOf(fits, visibility, sessionId));
    const docks = useVisibility(visibility => visibility.pinned);
    const sections = useSections(entries => entries);
    const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)');
    const panel = useRef(null);
    const dismissOverlay = useCallback(() => { closeOverlay(sessionId); }, [closeOverlay, sessionId]);
    const [motion, setMotion] = useState({ presentation, fits });
    useLayoutEffect(() => {
        setMotion(current => {
            if (current.presentation === presentation && current.fits === fits)
                return current;
            return motionAfter(current, presentation, fits, reducedMotion);
        });
    }, [presentation, fits, reducedMotion]);
    const rendered = presentation === 'hidden' && motion.leaving !== undefined ? motion.leaving : presentation;
    const owner = useMemo(() => rendered === 'hidden'
        ? undefined
        : { presentation: rendered, dismissOverlay }, [rendered, dismissOverlay]);
    useOverlayDismissal(panel, presentation === 'overlay', toggleElementId(sessionId), dismissOverlay);
    const focus = useFocusReturn(presentation === 'hidden', toggleElementId(sessionId));
    const reorder = useSectionReorder(moveSection);
    const endMotion = useCallback((event) => {
        // Rows animate too, and their events bubble; only the panel's own animation ends its entrance or exit.
        if (event.target === event.currentTarget)
            setMotion(current => ({ presentation: current.presentation, fits: current.fits }));
    }, []);
    return (_jsxs(_Fragment, { children: [_jsx("span", { ref: probeRef, className: css.dockProbe, "data-session-panel-probe": "", "data-session-panel-reserve": docks ? '' : undefined, "data-session-panel-moving": motion.phase === undefined ? undefined : '' }), owner !== undefined && (_jsx("aside", { id: panelElementId(sessionId), className: css.panel, "aria-label": t('panel.name'), ref: panel, onFocus: focus.onFocus, onBlur: focus.onBlur, onAnimationEnd: endMotion, "data-session-panel": owner.presentation, "data-session-panel-motion": motion.phase, children: sections.map((section) => {
                    const titleId = `${panelElementId(sessionId)}-${section.id}`;
                    return (_jsxs("section", { className: css.section, "aria-labelledby": titleId, "data-session-panel-section": section.id, "data-dragging": reorder.dragged === section.id ? '' : undefined, "data-drop-target": reorder.target?.id === section.id ? reorder.target.placement : undefined, ...reorder.section(section.id), children: [_jsxs("div", { className: css.head, ...reorder.head(section.id), children: [_jsx("h2", { id: titleId, className: css.title, children: section.label }), _jsx("div", { className: css.actions, children: renderSlot('conversation.session.panel.section.actions', {}, { entryKey: section.id }) }), section.id !== ENVIRONMENT_SECTION_ID && (_jsx("span", { className: css.grip, "aria-hidden": "true", "data-session-panel-grip": "", children: _jsx(IconDragHandleOutlineRegular, { size: 14 }) }))] }), _jsx("div", { className: css.body, children: renderSlot('conversation.session.panel.section', owner, { only: section.id }) })] }, section.id));
                }) }))] }));
}
//# sourceMappingURL=SessionPanel.js.map