import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/** General Settings renders registered groups with shared headings and cards. */
import { useId } from 'react';
import css from './GeneralSection.module.css';
/**
 * Render the registered groups with uniform title, card, and spacing treatments.
 * @param props - page title, ordered group identities, and authorized group renderer.
 * @returns the General Settings page.
 */
export function GeneralSection({ renderSlot, useGroups, t }) {
    const groups = useGroups(value => value);
    const headingId = useId();
    return (_jsxs("div", { className: css.section, children: [_jsx("h2", { className: css.title, children: t('general.nav') }), groups.map((group) => {
                const id = `${headingId}-${encodeURIComponent(group.id)}`;
                return (_jsxs("section", { className: css.group, "aria-labelledby": id, children: [_jsx("h3", { id: id, className: css.groupTitle, children: group.label }), _jsx("div", { className: css.card, children: renderSlot('settings.general.group', {}, { only: group.id }) })] }, group.id));
            })] }));
}
//# sourceMappingURL=GeneralSection.js.map