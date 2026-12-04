import { jsx as _jsx, Fragment as _Fragment, jsxs as _jsxs } from "react/jsx-runtime";
/** Header row of a program call: its description and sub-call count above the rows it discloses. */
import { useMemo } from 'react';
import clsx from 'clsx';
import { DisclosureRow, IconHubOutlineRegular, TextShimmer } from '@deepseek-ai/dsh-client-ui-primitives/client';
import { localizeAutoReviewDenial } from "../models/auto-review-denial.js";
import { toolRowModel } from "../models/tool-call-model.js";
import { stateStatus } from "./ToolRow.js";
import rowCss from './ToolRow.module.css';
import css from './ProgramCallRow.module.css';
const PROGRAM_ICON = _jsx(IconHubOutlineRegular, { size: 14 });
/**
 * Render the row that names a program call by its description and discloses its nested rows.
 * The count of dispatched sub-calls follows the description; a failed or interrupted call shows
 * that state there instead, and an Auto-denied call the denial. An Auto-denied call and a call
 * whose description has not arrived show the generic tool title. Preparation has no disclosure.
 * @param props - Program call stage, open state, and the nested rows.
 * @returns The header row with its nested rows while open.
 */
export function ProgramCallRow({ t, toolName, block, expanded, onToggle, children }) {
    const model = useMemo(() => toolRowModel(toolName, block), [toolName, block]);
    const { state } = model;
    const denial = model.autoReviewDenial === null ? null : localizeAutoReviewDenial(model.autoReviewDenial, t);
    // A denied call shows no argument, which includes the description.
    const title = denial !== null || model.summary === '' ? t('tool.title.generic') : model.summary;
    const subCallCount = block.subCalls.length;
    let detail = null;
    if (state === 'error') {
        detail = denial?.summary ?? t('row.failed');
    }
    else if (state === 'stopped') {
        detail = t('row.stopped');
    }
    else if (subCallCount > 0) {
        detail = subCallCount === 1 ? t('row.subCall') : t('row.subCalls', { count: subCallCount });
    }
    // The settled states are visible text; the others are animation only.
    const status = state === 'error' || state === 'stopped' ? null : stateStatus(state, t);
    const expandable = state !== 'preparing';
    return (_jsxs("div", { className: css.root, "data-program-call": toolName, "data-state": state, children: [status !== null && _jsx("span", { className: rowCss.visuallyHidden, children: status }), _jsx(DisclosureRow, { titleClassName: css.description, icon: PROGRAM_ICON, title: title, running: state === 'running' || state === 'preparing', open: expanded && expandable, expandable: expandable, expandOnRowClick: true, keepContentWhenOpen: true, onToggle: onToggle, collapsedContent: detail !== null && (_jsxs(_Fragment, { children: [_jsx("span", { className: rowCss.sep, "data-shimmer-decoration": true, "aria-hidden": true }), _jsx(TextShimmer, { className: clsx(css.detail, state === 'error' && rowCss.errorSummary, state === 'stopped' && rowCss.stoppedSummary), children: detail })] })), children: children })] }));
}
//# sourceMappingURL=ProgramCallRow.js.map