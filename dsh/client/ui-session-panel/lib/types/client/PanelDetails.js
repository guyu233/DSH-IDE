import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { IconClockOutlineRegular, IconDatabaseOutlineRegular, StateDot } from '@deepseek-ai/dsh-client-ui-primitives/client';
import css from './PanelDetails.module.css';
const factIcons = {
    tokens: IconDatabaseOutlineRegular,
    duration: IconClockOutlineRegular,
};
/**
 * Render a row's details on the theme-following HoverCard surface:
 * title, state (icon, label, and optional time), description lines, optional
 * custom body, and optional usage measures. Absent or empty parts render nothing.
 * @param props - title, state, description lines, usage measures, and optional internal status glyph and body.
 * @returns the card body.
 */
export function PanelDetails({ title, status, lines = [], facts = [], statusIcon, body, }) {
    const leadingIcon = statusIcon ?? (status?.state === undefined ? undefined : _jsx(StateDot, { state: status.state }));
    return (_jsxs("div", { className: css.details, "data-session-panel-details": "", children: [title !== undefined && _jsx("div", { className: css.title, children: title }), status !== undefined && (_jsxs("div", { className: css.status, "data-panel-details-status": "", children: [leadingIcon !== undefined && _jsx("span", { className: css.statusIcon, "aria-hidden": "true", children: leadingIcon }), _jsx("span", { children: status.label }), status.time !== undefined && status.time !== '' && (_jsxs(_Fragment, { children: [_jsx("span", { className: css.statusSep, "aria-hidden": "true", children: "\u00B7" }), _jsx("span", { className: css.statusTime, children: status.time })] }))] })), lines.map((line, index) => _jsx("div", { className: css.line, children: line }, index)), body !== undefined && _jsx("div", { className: css.body, children: body }), facts.length > 0 && (_jsx("div", { className: css.facts, children: facts.map((fact) => {
                    const Icon = factIcons[fact.kind];
                    return (_jsxs("span", { className: css.fact, "data-fact": fact.kind, children: [_jsx("span", { className: css.factIcon, "aria-hidden": "true", children: _jsx(Icon, {}) }), fact.label] }, fact.kind));
                }) }))] }));
}
//# sourceMappingURL=PanelDetails.js.map