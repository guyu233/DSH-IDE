import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/**
 * Visual body of one inline reference chip: the DecoratorNode's React
 * face. Pure display — identity, invalidation, and lifecycle live on the
 * ReferenceChipNode; this component renders whatever the node carries.
 */
import clsx from 'clsx';
import { ReferenceIconRegular } from '@deepseek-ai/dsh-client-ui-primitives/client';
import css from './ReferenceChip.module.css';
import referenceCss from './composer-editor.module.css';
/**
 * Render one inline reference chip.
 * @param props - label, optional domain glyph, and the invalid bit.
 * @returns the chip body (icon + truncating label).
 */
export function ReferenceChip({ source, reference, label, appearance, invalid, renderSlot }) {
    const fallback = appearance === undefined
        ? _jsx("span", { className: css.marker, "aria-hidden": true, children: "@" })
        : _jsx(ReferenceIconRegular, { kind: appearance, size: 14, className: css.icon });
    return (_jsxs("span", { className: clsx(referenceCss.reference, css.chip, (appearance === 'file' || appearance === 'browser-tab') && !invalid && referenceCss.openable, invalid && css.invalid), title: label, children: [invalid ? fallback : renderSlot('conversation.input.reference.icon', { reference, size: 14, className: css.icon }, { entryKey: source, fallback }), _jsx("span", { className: css.label, children: label })] }));
}
//# sourceMappingURL=ReferenceChip.js.map