import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/**
 * A titled part of a provider editor that folds: the model catalog and the
 * advanced settings. The owner holds whether it is open, so the owner can
 * unfold it to show a field a refused save names. The body stays mounted while
 * folded, so a draft, an unfolded model row, or a request in flight inside it
 * survives the fold. The heading row and the notice under it stay in view
 * while folded, so an action in the heading row reports its outcome there.
 */
import { useId } from 'react';
import { IconChevronDownOutlineRegular, IconChevronRightOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives/client';
import styles from './ModelsSection.module.css';
/**
 * Render a section under a heading row that can fold it. The heading carries
 * the chevron the model rows use: right while folded, down while unfolded.
 * @param props - heading, state, heading-row content, and the body.
 * @returns the section.
 */
export function FoldSection(props) {
    const body = useId();
    const shown = props.collapsible === false || props.open;
    return (_jsxs("section", { className: styles['fold'], "aria-label": props.title, children: [_jsxs("div", { className: styles['foldHead'], children: [props.collapsible === false
                        ? _jsx("span", { className: styles['foldTitle'], children: props.title })
                        : (_jsxs("button", { type: "button", className: styles['foldToggle'], "aria-expanded": props.open, "aria-controls": body, onClick: () => { props.onToggle(!props.open); }, children: [props.title, props.open ? _jsx(IconChevronDownOutlineRegular, {}) : _jsx(IconChevronRightOutlineRegular, {})] })), props.status, props.actions === undefined ? null : _jsx("span", { className: styles['foldActions'], children: props.actions })] }), props.notice, _jsx("div", { id: body, className: styles['foldBody'], hidden: !shown, children: props.children })] }));
}
//# sourceMappingURL=FoldSection.js.map