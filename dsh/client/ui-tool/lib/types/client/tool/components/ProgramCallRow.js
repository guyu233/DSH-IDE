import { jsx as _jsx, Fragment as _Fragment, jsxs as _jsxs } from "react/jsx-runtime";
/** Header row of a program call: what its sub-calls do, their count, and its description, above the rows it discloses. */
import { useMemo } from 'react';
import clsx from 'clsx';
import { DisclosureRow, IconAgentsOutlineRegular, IconApiOutlineRegular, IconBranchOutlineRegular, IconBrowseOutlineRegular, IconChecklistOutlineRegular, IconClockOutlineRegular, IconCordisPluginOutlineRegular, IconCursorOutlineRegular, IconDeliverDocRegular, IconEditOutlineRegular, IconGlobeOutlineRegular, IconHubOutlineRegular, IconQuestionOutlineRegular, IconSearchOutlineRegular, IconSkillOutlineRegular, IconSparkleRegular, TextShimmer, } from '@deepseek-ai/dsh-client-ui-primitives/client';
import { localizeAutoReviewDenial } from "../models/auto-review-denial.js";
import { sharedSubCallActivity } from "../models/sub-call-activity.js";
import { toolRowModel } from "../models/tool-call-model.js";
import { stateStatus } from "./ToolRow.js";
import rowCss from './ToolRow.module.css';
import css from './ProgramCallRow.module.css';
const PROGRAM_ICON = _jsx(IconHubOutlineRegular, { size: 14 });
/** The generic tool glyph, for an activity whose tools' own rows show it. */
const GENERIC_ACTIVITY_ICON = _jsx(IconSparkleRegular, { size: 14 });
/**
 * Leading icon per activity: one representative glyph. Some tools' own rows show another glyph,
 * such as `web_fetch`, `document_*`, `*_goal`, `job_*`, `team_task_*`, and `terminal_*`. The
 * `im_*` rows render the generic row, so the activity that only groups them keeps the generic tool glyph.
 */
const ACTIVITY_ICONS = {
    read: _jsx(IconBrowseOutlineRegular, { size: 14 }),
    search: _jsx(IconSearchOutlineRegular, { size: 14 }),
    edit: _jsx(IconEditOutlineRegular, { size: 14 }),
    commands: _jsx(IconApiOutlineRegular, { size: 14 }),
    web: _jsx(IconGlobeOutlineRegular, { size: 14 }),
    agents: _jsx(IconAgentsOutlineRegular, { size: 14 }),
    plan: _jsx(IconChecklistOutlineRegular, { size: 14 }),
    questions: _jsx(IconQuestionOutlineRegular, { size: 14 }),
    tasks: _jsx(IconClockOutlineRegular, { size: 14 }),
    sessions: _jsx(IconSearchOutlineRegular, { size: 14 }),
    computer: _jsx(IconCursorOutlineRegular, { size: 14 }),
    browser: _jsx(IconCursorOutlineRegular, { size: 14 }),
    messages: GENERIC_ACTIVITY_ICON,
    skills: _jsx(IconSkillOutlineRegular, { size: 14 }),
    deliverables: _jsx(IconDeliverDocRegular, { size: 14 }),
    plugins: _jsx(IconCordisPluginOutlineRegular, { size: 14 }),
    workflows: _jsx(IconBranchOutlineRegular, { size: 14 }),
};
/**
 * Render the row that names a program call and discloses its nested rows.
 * A call with sub-calls is titled by the activity they share, with that activity's icon, or by
 * the generic tool title when they share none; several sub-calls append their count to that
 * title as text ("×3"), and the description follows. A call without sub-calls is titled by its
 * description, or by the generic tool title when it is Auto-denied or the description has not
 * arrived. A failed or interrupted call shows that state last, and an Auto-denied call the denial.
 * Preparation has no disclosure.
 * @param props - Program call stage, open state, and the nested rows.
 * @returns The header row with its nested rows while open.
 */
export function ProgramCallRow({ t, toolName, block, expanded, collapsible, onToggle, children }) {
    const model = useMemo(() => toolRowModel(toolName, block), [toolName, block]);
    const { state } = model;
    const denial = model.autoReviewDenial === null ? null : localizeAutoReviewDenial(model.autoReviewDenial, t);
    // A denied call shows no argument, which includes the description.
    const description = denial === null ? model.summary : '';
    const subCallCount = block.subCalls.length;
    const activity = useMemo(() => sharedSubCallActivity(block.subCalls), [block.subCalls]);
    let icon = PROGRAM_ICON;
    let title = t('tool.title.generic');
    if (subCallCount === 0) {
        if (description !== '')
            title = description;
    }
    else if (activity !== undefined) {
        icon = ACTIVITY_ICONS[activity];
        title = t(`tool.activity.${activity}`);
    }
    let stateDetail = null;
    if (state === 'error') {
        stateDetail = denial?.summary ?? t('row.failed');
    }
    else if (state === 'stopped') {
        stateDetail = t('row.stopped');
    }
    // The settled states are visible text; the others are animation only.
    const status = stateDetail === null ? stateStatus(state, t) : null;
    const disclosed = state !== 'preparing';
    return (_jsxs("div", { className: css.root, "data-program-call": toolName, "data-state": state, children: [status !== null && _jsx("span", { className: rowCss.visuallyHidden, children: status }), _jsx(DisclosureRow, { titleClassName: subCallCount === 0 ? css.description : undefined, icon: icon, title: title, running: state === 'running' || state === 'preparing', open: expanded && disclosed, expandable: disclosed && collapsible, expandOnRowClick: true, keepContentWhenOpen: true, onToggle: onToggle, collapsedContent: (_jsxs(_Fragment, { children: [subCallCount > 1 && (_jsx(TextShimmer, { className: css.count, children: `×${subCallCount}` })), subCallCount > 0 && description !== '' && (_jsxs(_Fragment, { children: [_jsx("span", { className: rowCss.sep, "data-shimmer-decoration": true, "aria-hidden": true }), _jsx(TextShimmer, { className: css.description, children: description })] })), stateDetail !== null && (_jsxs(_Fragment, { children: [_jsx("span", { className: rowCss.sep, "data-shimmer-decoration": true, "aria-hidden": true }), _jsx(TextShimmer, { className: clsx(css.detail, state === 'error' && rowCss.errorSummary, state === 'stopped' && rowCss.stoppedSummary), children: stateDetail })] }))] })), children: children })] }));
}
//# sourceMappingURL=ProgramCallRow.js.map