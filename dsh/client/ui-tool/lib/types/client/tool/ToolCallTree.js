import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/** Root/subcall Tool composition with one keyed atomic dispatch path. */
import { memo, useCallback, useMemo, useState } from 'react';
import clsx from 'clsx';
import { DisclosureRow, IconEllipsisOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives/client';
import { ProgramCallRow } from './components/ProgramCallRow.js';
import { toolFileTarget } from './file-menu.js';
import { classifyTool, toolRowModel } from './models/tool-call-model.js';
import { GenericToolCard } from './toolviews/GenericToolCard.js';
import css from './ToolCallTree.module.css';
function toolCallPhase(block) {
    if ('kind' in block)
        return { phase: 'result', block };
    return block.phase === 'preparing' ? { phase: 'preparing', block } : { phase: 'start', block };
}
/** Resolve a Tool call's wire name from its current stage. */
function callName(call) {
    return call.phase === 'result' ? call.block.call?.name ?? '' : call.block.name;
}
/** One atomic call dispatched through the Tool-owned keyed slot. */
const ToolCall = memo(function ToolCall({ renderSlot, callId, toolName, call, openFile, renderFallback, cwd, home, inspectCall, loadImage, useDisclosure, }) {
    const owner = useMemo(() => ({
        callId,
        toolName,
        ...call,
        openFile,
        cwd,
        home,
        loadImage,
        useDisclosure,
        inspect: inspectCall === undefined ? undefined : () => { inspectCall(callId); },
    }), [callId, toolName, call, openFile, cwd, home, loadImage, inspectCall, useDisclosure]);
    const autoReviewDenied = useMemo(() => call.phase === 'result' && toolRowModel(toolName, call.block).autoReviewDenial !== null, [toolName, call]);
    return autoReviewDenied
        ? renderFallback(owner)
        : renderSlot('tool.call.toolview', owner, {
            entryKey: toolName,
            fallback: renderFallback(owner),
        });
});
/** Sub-call count above which a call lists only its first sub-calls, followed by an omission row. */
const SUB_CALL_LIST_LIMIT = 24;
/** Sub-calls listed in a list above the limit until the omission row is first activated; each activation doubles the count. */
const SUB_CALL_LIST_INITIAL = 20;
const OMISSION_ICON = _jsx(IconEllipsisOutlineRegular, { size: 14 });
/** The omission row reveals sub-calls through its own button; its row is not a disclosure. */
function noToggle() { }
/**
 * Render a call's sub-call rows. Above the limit, the list mounts only its first
 * {@link SUB_CALL_LIST_INITIAL} sub-calls followed by an omission row; each activation of that row
 * doubles the listed count, up to every sub-call. The listed count is local state, so remounting
 * the list returns to the initial count.
 * @param props - The sub-calls and the props each sub-call branch forwards.
 * @returns The sub-call rows.
 */
function SubCallList({ subCalls, t, ...branch }) {
    const [limit, setLimit] = useState(SUB_CALL_LIST_INITIAL);
    const listed = subCalls.length > SUB_CALL_LIST_LIMIT ? subCalls.slice(0, limit) : subCalls;
    const omitted = subCalls.length - listed.length;
    const reveal = () => { setLimit(count => count * 2); };
    const revealFromKeyboard = (event) => {
        if (event.key !== 'Enter' && event.key !== ' ')
            return;
        event.preventDefault();
        reveal();
    };
    return (_jsxs("div", { className: css.rows, "data-subcalls": true, children: [listed.map(child => _jsx(ToolCallBranch, { ...branch, block: child, t: t }, child.callId)), omitted > 0 && (_jsx("div", { className: css.omission, "data-subcalls-omitted": omitted, role: "button", tabIndex: 0, onClick: reveal, onKeyDown: revealFromKeyboard, children: _jsx(DisclosureRow, { icon: OMISSION_ICON, title: t('row.subCallsOmitted', { count: omitted }), open: false, expandable: false, onToggle: noToggle }) }))] }));
}
/**
 * Render a program call's row with its expanded body `children`.
 * @param props - The program call, its expanded body, and the disclosure and locale seats it reads.
 * @returns The program call's row.
 */
const ProgramCallBranch = memo(function ProgramCallBranch({ toolName, block, useDisclosure, t, programCallsOpen, children, }) {
    // The reader's own choice persists underneath, so leaving Verbose restores rows the reader opened.
    const { expanded: opened, toggle } = useDisclosure();
    const expanded = programCallsOpen || opened;
    return (_jsx(ProgramCallRow, { toolName: toolName, block: block, expanded: expanded, collapsible: !programCallsOpen, onToggle: toggle, t: t, children: children }));
});
/** One call's rows: its dispatched view and its sub-calls, under a header row when the call runs a program. */
const ToolCallBranch = memo(function ToolCallBranch({ renderSlot, block, cwd, home, openFile, renderFallback, inspectCall, loadImage, useDisclosure, t, programCallsOpen, }) {
    const call = useMemo(() => toolCallPhase(block), [block]);
    const callId = block.callId;
    const toolName = callName(call);
    const view = (_jsx(ToolCall, { renderSlot: renderSlot, callId: callId, toolName: toolName, call: call, openFile: openFile, renderFallback: renderFallback, cwd: cwd, home: home, inspectCall: inspectCall, useDisclosure: useDisclosure, loadImage: loadImage }));
    const subCallRows = block.subCalls.length > 0 ? (_jsx(SubCallList, { renderSlot: renderSlot, subCalls: block.subCalls, cwd: cwd, home: home, openFile: openFile, renderFallback: renderFallback, inspectCall: inspectCall, useDisclosure: useDisclosure, loadImage: loadImage, t: t, programCallsOpen: programCallsOpen })) : null;
    return (_jsx("div", { className: css.callRow, "data-chat-anchor-key": `call:${callId}`, "data-chat-call-id": callId, children: classifyTool(toolName) === 'code' ? (_jsx(ProgramCallBranch, { toolName: toolName, block: block, useDisclosure: useDisclosure, t: t, programCallsOpen: programCallsOpen, children: _jsxs("div", { className: clsx(css.nested, css.rows), children: [view, subCallRows] }) })) : (_jsxs(_Fragment, { children: [view, subCallRows !== null && _jsx("div", { className: css.nested, children: subCallRows })] })) }));
});
/**
 * Render one root Tool call and its recursive children through the same
 * atomic keyed dispatch.
 * @param props - whole-Tool owner data and the Tool-owned child-slot share.
 * @returns the Tool call tree.
 */
export function ToolCallTree({ renderSlot, node, cwd, openFile, inspectCall, loadImage, useDisclosure, usePresentation, useHostInfo, t, useContextMenu, sessionId, resolveFilePath, resolveFileHost, }) {
    const { getTriggerProps } = useContextMenu();
    const getFileTriggerProps = useCallback((path) => getTriggerProps(() => toolFileTarget(sessionId, path, resolveFilePath, resolveFileHost)), [getTriggerProps, sessionId, resolveFilePath, resolveFileHost]);
    const renderFallback = useCallback((owner) => _jsx(GenericToolCard, { ...owner, t: t, getFileTriggerProps: getFileTriggerProps }), [t, getFileTriggerProps]);
    const home = useHostInfo(info => info.home);
    const programCallsOpen = usePresentation(policy => policy.programCallsOpen);
    return (_jsx(ToolCallBranch, { renderSlot: renderSlot, block: node.data.root, cwd: cwd, home: home, openFile: openFile, renderFallback: renderFallback, inspectCall: inspectCall, useDisclosure: useDisclosure, loadImage: loadImage, t: t, programCallsOpen: programCallsOpen }));
}
//# sourceMappingURL=ToolCallTree.js.map