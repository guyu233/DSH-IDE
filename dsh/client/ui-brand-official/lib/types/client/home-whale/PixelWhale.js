import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/** Home frame layer: a decorative canvas below the Conversation content, played by clicks on blank home space. */
import { useCallback, useEffect, useRef } from 'react';
import atlasUrl from '../assets/breach-atlas.webp';
import { WHALE_ARTWORK } from "./artwork.js";
import { attachPixelWhale } from "./renderer.js";
import css from './PixelWhale.module.css';
/** Interactive descendants whose clicks belong to the control, not to blank home space. */
const CONTROLS = 'button, a, input, textarea, select, label, [contenteditable], [role="button"], [role="dialog"], [role="menu"], [role="listbox"], [data-composer-card]';
/**
 * Classify a click that bubbled to the frame. React bubbles portaled overlays through their React parent, so a
 * target outside the frame's DOM subtree is excluded. A click that ends a text selection made inside the frame is
 * not a blank click; a selection elsewhere in the document does not block playback.
 * @param event - the click observed on the frame.
 * @returns whether the click is a primary click on blank home space.
 */
function isBlankClick(event) {
    // React reports element targets; text-node targets resolve to their parent element.
    const target = event.target;
    const frame = event.currentTarget;
    const selection = window.getSelection();
    return event.button === 0
        && frame.contains(target)
        && target.closest(CONTROLS) === null
        && !(selection !== null && !selection.isCollapsed && frame.contains(selection.anchorNode));
}
/**
 * Wrap the Conversation scroll body; while the home is shown, paint the whale canvas below the Conversation content.
 * The canvas takes its ink from its computed color, so a theme switch or token override change repaints it.
 * @param props - the home state, the theme hook, and the wrapped scroll body.
 * @returns a layout-neutral frame around the children.
 */
export function PixelWhale({ hero, useTheme, children }) {
    const whale = useRef(undefined);
    // A new `active` object marks a theme switch or a token override layer change.
    const palette = useTheme(theme => theme.active);
    const canvasRef = useCallback((canvas) => {
        whale.current?.dispose();
        whale.current = canvas === null ? undefined : attachPixelWhale(canvas, WHALE_ARTWORK, atlasUrl);
    }, []);
    useEffect(() => { whale.current?.redraw(); }, [palette]);
    const onClick = (event) => {
        if (whale.current !== undefined && isBlankClick(event))
            whale.current.play();
    };
    return (_jsxs("div", { className: css.layer, onClick: onClick, children: [hero && _jsx("canvas", { ref: canvasRef, className: css.canvas, "data-home-whale": "", "aria-hidden": "true" }), children] }));
}
//# sourceMappingURL=PixelWhale.js.map