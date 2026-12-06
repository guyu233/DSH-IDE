import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/**
 * Font settings registered into the General section item slot: the text
 * font-size row, whose disclosure button expands a region holding the font
 * row for each role and the code and terminal size rows. The region starts
 * collapsed on every mount.
 */
import { useCallback, useId, useState } from 'react';
import { FontFamilyRow } from "./FontFamilyRow.js";
import { FontSizeRow } from "./FontSizeRow.js";
import css from './FontSettingsGroup.module.css';
/**
 * Render one role's font-family row.
 * @param props - slot shares, the row's role, and the group's family write.
 * @returns the font-family row.
 */
function RoleFamilyRow({ shares, role, setFontFamily }) {
    const write = useCallback((value) => { setFontFamily(role, value); }, [role, setFontFamily]);
    return _jsx(FontFamilyRow, { ...shares, role: role, setFontFamily: write });
}
/**
 * Render one role's font-size row.
 * @param props - slot shares, the row's role, its expander, and the group's size write.
 * @returns the font-size row.
 */
function RoleSizeRow({ shares, role, expander, setFontSize }) {
    const write = useCallback((px) => { setFontSize(role, px); }, [role, setFontSize]);
    return _jsx(FontSizeRow, { ...shares, role: role, expander: expander, setFontSize: write });
}
/**
 * Render the text font-size row and its expandable font settings.
 * @param props - composed slot props.
 * @returns the text size row and, when expanded, the font rows.
 */
export function FontSettingsGroup({ setFontFamily, setFontSize, ...shared }) {
    const [open, setOpen] = useState(false);
    const regionId = useId();
    const family = (role) => (_jsx(RoleFamilyRow, { shares: shared, role: role, setFontFamily: setFontFamily }));
    const size = (role, expander) => (_jsx(RoleSizeRow, { shares: shared, role: role, expander: expander, setFontSize: setFontSize }));
    return (_jsxs("div", { className: css.group, children: [size('text', { open, controls: regionId, onToggle: () => { setOpen(value => !value); } }), open && (_jsxs("div", { id: regionId, children: [family('text'), family('code'), size('code'), family('terminal'), size('terminal')] }))] }));
}
//# sourceMappingURL=FontSettingsGroup.js.map