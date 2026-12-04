import { jsx as _jsx } from "react/jsx-runtime";
import css from './dockkit.module.css';
/** The chip stylesheet fades the trailing edge without measuring the title. */
export function TabTitle({ children }) {
    return _jsx("span", { className: css.tabTitle, "data-dockkit-tab-title": true, children: children });
}
//# sourceMappingURL=TabTitle.js.map