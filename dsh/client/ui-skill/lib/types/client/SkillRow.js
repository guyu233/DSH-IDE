import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useCallback, useState } from 'react';
import { DisclosureRow, IconSkillOutlineRegular, InspectButton, TextShimmer, } from '@deepseek-ai/dsh-client-ui-primitives/client';
import css from './SkillRow.module.css';
const SKILL_ICON = _jsx(IconSkillOutlineRegular, { size: 14 });
/* v8 ignore next -- Non-expandable rows never invoke DisclosureRow's required toggle callback. */
const noop = () => undefined;
/** First physical line for the collapsed error summary and malformed-args fallback. */
function firstLine(text) {
    const newline = text.indexOf('\n');
    return newline === -1 ? text : text.slice(0, newline);
}
/** Skill names are the only call argument the compact row presents. */
function skillName(argsRaw, callId) {
    let parsed;
    try {
        parsed = JSON.parse(argsRaw);
    }
    catch (_truncatedArgs) {
        // Streaming can expose a truncated JSON prefix; its first line is still
        // more useful than replacing the call with an unrelated catalog lookup.
    }
    if (typeof parsed === 'object' && parsed !== null) {
        const name = parsed.name;
        if (typeof name === 'string' && name !== '')
            return firstLine(name);
    }
    return argsRaw === '' ? callId : firstLine(argsRaw);
}
/** Flatten durable result blocks under the generic Tool-row text contract.
 *  Keep aligned with ui-tool's models/tool-call-model.ts `resultText`. */
function resultText(block) {
    if (!('kind' in block))
        return null;
    const parts = [];
    for (const item of block.content) {
        parts.push(item.type === 'text' ? item.text : JSON.stringify(item, null, 2));
    }
    if (parts.length === 0 && block.error !== undefined) {
        parts.push(`${block.error.name}: ${block.error.code}`);
    }
    return parts.join('\n') || null;
}
/** Derive display state without consulting the live skill catalog. */
function skillRowModel(block) {
    const settled = 'kind' in block;
    const argsRaw = (settled ? block.call?.argsRaw : block.argsRaw) ?? '';
    const state = !settled
        ? 'running'
        : block.error?.code === 'interrupted'
            ? 'stopped'
            : block.isError ? 'error' : 'ok';
    const output = resultText(block);
    return {
        name: skillName(argsRaw, block.callId),
        output,
        errorSummary: state === 'error' && output !== null ? firstLine(output) : null,
        state,
    };
}
/** Visually hidden state copy for the color-only running sweep and error tone. */
function stateStatus(state, t) {
    switch (state) {
        case 'running': return t('row.running');
        case 'error': return t('row.failed');
        default: return null;
    }
}
/**
 * Render one `skill` tool call as an accent summary and instructions disclosure.
 * @param props - keyed toolview payload plus the skill locale seat.
 * @returns the dedicated skill row.
 */
export function SkillRow(props) {
    if (props.phase === 'preparing')
        return _jsxs("div", { className: css.card, "data-tool": "skill", "data-state": "preparing", children: [_jsx("span", { className: css.visuallyHidden, children: props.t('row.preparing') }), _jsx(DisclosureRow, { icon: SKILL_ICON, title: props.t('row.title'), open: false, expandable: false, onToggle: noop, running: true })] });
    return _jsx(StartedSkillRow, { ...props });
}
function StartedSkillRow({ block, inspect, t }) {
    const model = skillRowModel(block);
    const [expanded, setExpanded] = useState(false);
    const toggleExpanded = useCallback(() => { setExpanded(value => !value); }, []);
    const expandable = model.output !== null;
    const open = expanded && expandable;
    const status = stateStatus(model.state, t);
    const summary = model.state === 'stopped' ? t('row.stopped') : model.errorSummary ?? model.name;
    return (_jsxs("div", { className: css.card, "data-inspect-scope": true, "data-tool": "skill", "data-state": model.state, children: [status !== null ? _jsx("span", { className: css.visuallyHidden, children: status }) : null, _jsx(DisclosureRow, { icon: SKILL_ICON, title: t('row.title'), running: model.state === 'running', open: open, expandable: expandable, expandOnRowClick: true, keepContentWhenOpen: true, onToggle: toggleExpanded, collapsedContent: (_jsxs(_Fragment, { children: [_jsx("span", { className: css.separator, "data-shimmer-decoration": true, "aria-hidden": true }), _jsx("span", { className: `${css.summary}${model.state === 'error' ? ` ${css.errorSummary}`
                                : model.state === 'stopped' ? ` ${css.stoppedSummary}` : ''}`, children: _jsx(TextShimmer, { children: summary }) })] })), children: _jsxs("div", { className: css.bodyWrap, children: [_jsxs("section", { className: css.instructionsCard, "aria-label": t('row.instructions'), children: [_jsx("div", { className: css.instructionsHeader, children: t('row.instructions') }), _jsx("pre", { className: css.instructions, "data-error": model.state === 'error' || undefined, children: model.output })] }), inspect !== undefined ? (_jsx(InspectButton, { label: t('row.inspect'), onClick: inspect })) : null] }) })] }));
}
//# sourceMappingURL=SkillRow.js.map