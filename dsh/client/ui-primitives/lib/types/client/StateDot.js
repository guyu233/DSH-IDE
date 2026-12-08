import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import clsx from 'clsx';
import { useRef } from 'react';
import css from './StateDot.module.css';
import { useOngoingLoaderClock } from './useOngoingLoaderClock.js';
import { IconCheckOutlineRegular } from './icons/index.js';
/**
 * Render the ongoing loader: a static track behind one arc that turns once per
 * 1.5 seconds while both of its ends breathe.
 *
 * The three animations are compositor-driven CSS transforms. OngoingLoaderClock
 * gives each visible loader the same frame-aligned negative animation-delay,
 * so loaders that appear at different moments rotate in phase.
 * @param props.edge - outer diameter in px.
 * @param props.className - extra class for layout placement.
 * @returns the loader, which is `aria-hidden`.
 */
function OngoingLoader({ edge, className }) {
    const root = useRef(null);
    useOngoingLoaderClock(root);
    // The loader's stroke and its inset keep the spinner SVG's 24-unit
    // proportions, where the stroke is 2 and the ring's outer edge 10.5.
    const spinnerStyle = {
        width: edge,
        height: edge,
        '--dsh-state-dot-stroke': `${edge / 12}px`,
        '--dsh-state-dot-inset': `${edge / 16}px`,
    };
    return (_jsxs("span", { ref: root, className: clsx(css.spinner, className), "data-state": "ongoing", style: spinnerStyle, "aria-hidden": "true", children: [_jsx("span", { className: css.spinnerTrack }), _jsxs("span", { className: css.spinnerRotor, children: [_jsx("span", { className: css.spinnerClip, "data-side": "left", children: _jsx("span", { className: css.spinnerArc }) }), _jsx("span", { className: css.spinnerClip, "data-side": "right", children: _jsx("span", { className: css.spinnerArc }) })] })] }));
}
/**
 * Render a state dot.
 * @param props.state - which of `done`, `warning`, `ongoing`, `error`, or `idle` to show.
 * @param props.size - outer diameter in px; defaults to 14 for ongoing and 10 for solid states.
 * @param props.className - extra class for layout placement.
 * @param props.appearance - compact dot by default; step uses a filled check or hollow pending circle.
 * @returns the dot element (aria-hidden; pair with text for accessibility).
 */
export function StateDot({ state, size, className, appearance = 'dot' }) {
    const edge = size ?? (state === 'ongoing' ? 14 : 10);
    if (state === 'ongoing')
        return _jsx(OngoingLoader, { edge: edge, className: className });
    return (_jsx("span", { className: clsx(appearance === 'step' ? css.step : css.dot, className), "data-state": state, style: { width: edge, height: edge }, "aria-hidden": "true", children: appearance === 'step' && state === 'done' && _jsx(IconCheckOutlineRegular, { size: edge - 2 }) }));
}
//# sourceMappingURL=StateDot.js.map