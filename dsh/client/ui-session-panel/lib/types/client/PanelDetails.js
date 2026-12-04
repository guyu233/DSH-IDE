import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { IconClockOutlineRegular, IconDatabaseOutlineRegular, StateDot } from '@deepseek-ai/dsh-client-ui-primitives/client';
import css from './PanelDetails.module.css';
const factIcons = {
    tokens: IconDatabaseOutlineRegular,
    duration: IconClockOutlineRegular,
};
/**
 * Render a row's details on the HoverCard's dark surface in both themes: the
 * title, secondary lines, the state after its dot, and the measures on one
 * line, each after the 14px icon of its kind. Absent or empty parts render
 * nothing.
 * @param props - title, lines, state, and measures.
 * @returns the card body.
 */
export function PanelDetails({ title, lines = [], status, facts = [], }) {
    return (_jsxs("div", { className: css.details, "data-session-panel-details": "", children: [title !== undefined && _jsx("div", { className: css.title, children: title }), lines.map((line, index) => _jsx("div", { className: css.line, children: line }, index)), status !== undefined && (_jsxs("div", { className: css.status, children: [_jsx(StateDot, { state: status.state }), _jsx("span", { children: status.label })] })), facts.length > 0 && (_jsx("div", { className: css.facts, children: facts.map((fact) => {
                    const Icon = factIcons[fact.kind];
                    return (_jsxs("span", { className: css.fact, "data-fact": fact.kind, children: [_jsx("span", { className: css.factIcon, "aria-hidden": "true", children: _jsx(Icon, {}) }), fact.label] }, fact.kind));
                }) }))] }));
}
//# sourceMappingURL=PanelDetails.js.map