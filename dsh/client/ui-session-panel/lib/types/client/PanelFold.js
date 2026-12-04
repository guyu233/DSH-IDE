import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { IconChevronDownOutlineRegular, IconChevronUpOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives/client';
import css from './SessionPanel.module.css';
/**
 * Render the fold control as a panel row whose body is the button: a chevron
 * in the icon column, down while rows are held back and up once they all
 * show, and the label where the row names start.
 * @param props - whether the list shows every row, the copy for that state, and the toggle.
 * @returns the row.
 */
export function PanelFold({ expanded, label, name, onToggle }) {
    return (_jsx("div", { className: css.fold, "data-session-panel-row": "fold", children: _jsxs("button", { type: "button", "data-row-part": "body", "aria-expanded": expanded, "aria-label": name, onClick: onToggle, children: [_jsx("span", { "data-row-part": "icon", "aria-hidden": "true", children: expanded ? _jsx(IconChevronUpOutlineRegular, { size: 14 }) : _jsx(IconChevronDownOutlineRegular, { size: 14 }) }), _jsx("span", { "data-row-part": "content", children: label })] }) }));
}
//# sourceMappingURL=PanelFold.js.map