import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { Fragment, memo, useCallback, useMemo } from 'react';
import clsx from 'clsx';
import { CodeBlock, DiffBlock, DisclosureRow, InspectButton, ReadBlock, SearchBlock, TerminalBlock, TextShimmer, WebBlock, diffTotals, } from '@deepseek-ai/dsh-client-ui-primitives/client';
import { CHAT_DIFF_MAX_LINES } from "../models/diff-card-model.js";
import { CHAT_READ_MAX_LINES } from "../models/read-card-model.js";
import { CHAT_SEARCH_MAX_LINES } from "../models/search-card-model.js";
import { localizeTerminalCardModel, terminalBlockLabels, terminalExitLabel, } from "../models/terminal-card-model.js";
import { codeToolbarLabels, diffBlockLabels, readBlockLabels, searchBlockLabels, webBlockLabels, } from "../models/primitive-labels.js";
import { FILE_TARGET_MOVE, FILE_TARGET_SEPARATOR, formatToolBody, } from "../models/tool-call-model.js";
import { AskQuestionCard } from "./AskQuestionCard.js";
import { ToolDetails } from "./ToolDetails.js";
import { ExitCodeBadge } from "./ExitCodeBadge.js";
import css from './ToolRow.module.css';
/** Keep a summary link click from toggling the row; the browser still follows the link. */
function stopLinkClick(event) {
    event.stopPropagation();
}
/** One openable file inside a multi-file summary; activating it never toggles the row. */
function FileTargetLink({ label, path, onOpenFile, contextMenuProps, onLinkKeyDown }) {
    return (_jsx("button", { type: "button", className: css.fileTargetLink, ...contextMenuProps, onClick: (event) => {
            event.stopPropagation();
            onOpenFile(path);
        }, onKeyDown: (event) => {
            onLinkKeyDown(event);
            contextMenuProps?.onKeyDown?.(event);
        }, children: label }));
}
/**
 * Name a row state for the visually hidden label beside color-only running and settlement cues.
 * @param state - row lifecycle state.
 * @param t - conversation-namespace translator.
 * @returns the localized state, or null for a successful call.
 */
export function stateStatus(state, t) {
    switch (state) {
        case 'preparing': return t('row.preparing');
        case 'running': return t('row.running');
        case 'error': return t('row.failed');
        case 'stopped': return t('row.stopped');
        default: return null;
    }
}
/**
 * Render one localized tool summary and lazily mounted result card.
 * Preparation retains the icon, title, and optional tool-name summary without disclosure.
 * @param props - tool state, summary, output, and navigation callbacks.
 * @returns the tool disclosure.
 */
export const ToolRow = memo(function ToolRow({ t, variant, toolName, icon, title, summary, summarySuffix, bodyRaw, output, askQuestion, errorSummary, terminal, diff, read, image, renderSlot, loadImage, search, web, details, state, filePath, filePathLine, onOpenFile, fileContextMenuProps, urlContextMenuProps, fileTargets, fileTargetContextMenuProps, href, inspect, useDisclosure, }) {
    const { expanded, toggle: toggleExpand } = useDisclosure();
    const terminalLabels = useMemo(() => terminalBlockLabels(t), [t]);
    const diffLabels = useMemo(() => diffBlockLabels(t), [t]);
    const readLabels = useMemo(() => readBlockLabels(t), [t]);
    const searchLabels = useMemo(() => searchBlockLabels(t), [t]);
    const webLabels = useMemo(() => webBlockLabels(t), [t]);
    const terminalBody = useMemo(() => terminal === undefined || terminal === null
        ? null
        : localizeTerminalCardModel(terminal, t), [terminal, t]);
    const diffBody = diff ?? null;
    const readBody = read ?? null;
    const imageBody = image !== undefined && image !== null && renderSlot !== undefined && loadImage !== undefined
        ? image
        : null;
    const searchBody = search ?? null;
    const webBody = web ?? null;
    const askQuestionBody = askQuestion ?? null;
    const detailsBody = details ?? null;
    const inputRaw = bodyRaw ?? null;
    const outputText = output ?? null;
    const card = askQuestionBody ?? terminalBody ?? diffBody ?? readBody ?? imageBody ?? searchBody ?? webBody ?? detailsBody;
    const expandable = state !== 'preparing' && (inputRaw !== null || outputText !== null || card !== null);
    const open = expanded && expandable;
    const bodyText = useMemo(() => open && card === null && inputRaw !== null ? formatToolBody(variant, inputRaw) : null, [card, inputRaw, open, variant]);
    const status = stateStatus(state, t);
    const running = state === 'running' || state === 'preparing';
    const normalSummary = terminalBody?.description ?? (open ? detailsBody?.expandedSummary ?? summary : summary);
    const exitLabel = terminalExitLabel(terminal, t);
    // Generic failures retain their first result line; command exits keep their description.
    const failureLine = state === 'error' && exitLabel === null ? errorSummary ?? normalSummary : null;
    const summaryText = failureLine ?? normalSummary;
    // Diff totals remain visible after the optional summary suffix.
    const diffStat = useMemo(() => diffBody === null ? null : diffTotals(diffBody.card.diffs), [diffBody]);
    const settledWithCue = state === 'error' || state === 'stopped';
    const suffix = settledWithCue ? null : summarySuffix ?? null;
    const totals = settledWithCue ? null : diffStat;
    const openFile = useMemo(() => filePath !== undefined && onOpenFile !== undefined && !settledWithCue
        ? (event) => {
            event.stopPropagation();
            if (filePathLine === undefined)
                onOpenFile(filePath);
            else
                onOpenFile(filePath, { line: filePathLine });
        }
        : undefined, [filePath, filePathLine, onOpenFile, settledWithCue]);
    const linkHref = settledWithCue ? undefined : href;
    // Per-file links appear only on a successful result: TextShimmer accepts no
    // buttons, so running and failed rows keep the plain summary text.
    const openTarget = state === 'ok' && fileTargets?.some(target => target.filePath !== undefined) === true
        ? onOpenFile : undefined;
    // Keep Enter/Space on the focused path or URL link from bubbling to the row's
    // keydown handler, which would preventDefault() the key and toggle expand
    // instead of activating the link — the keyboard analogue of the click
    // handlers' stopPropagation. Enter activates both links and Space activates
    // the path button; Space on a URL link does nothing.
    const summaryLinkKeyDown = useCallback((event) => {
        if (event.key === 'Enter' || event.key === ' ')
            event.stopPropagation();
    }, []);
    // The code variant's program renders through CodeBlock (shiki), so only its
    // output joins the IN/OUT card; every other variant's input does too.
    const cardBody = variant === 'code' ? null : bodyText;
    const collapsedContent = useMemo(() => summaryText !== '' && (_jsxs(_Fragment, { children: [_jsx("span", { className: css.sep, "data-shimmer-decoration": true, "aria-hidden": true }), exitLabel === null && fileTargets !== undefined && openTarget !== undefined ? (_jsx("span", { className: css.fileLinks, children: fileTargets.map((target, index) => (_jsxs(Fragment, { children: [index > 0 && FILE_TARGET_SEPARATOR, target.from !== undefined && `${target.from}${FILE_TARGET_MOVE}`, target.filePath === undefined ? target.label : (_jsx(FileTargetLink, { label: target.label, path: target.filePath, onOpenFile: openTarget, contextMenuProps: fileTargetContextMenuProps?.(target.filePath), onLinkKeyDown: summaryLinkKeyDown }))] }, target.id))) })) : exitLabel === null && openFile !== undefined ? (_jsx("button", { type: "button", className: css.fileLink, ...fileContextMenuProps, onClick: openFile, onKeyDown: (event) => {
                    summaryLinkKeyDown(event);
                    fileContextMenuProps?.onKeyDown?.(event);
                }, children: _jsx(TextShimmer, { children: summaryText }) })) : exitLabel === null && linkHref !== undefined ? (_jsx("a", { className: css.fileLink, href: linkHref, ...urlContextMenuProps, target: "_blank", rel: "noopener noreferrer", onClick: stopLinkClick, onKeyDown: (event) => {
                    summaryLinkKeyDown(event);
                    urlContextMenuProps?.onKeyDown?.(event);
                }, children: _jsx(TextShimmer, { children: summaryText }) })) : (_jsx("span", { className: clsx(css.summary, exitLabel === null && state === 'error' && css.errorSummary, exitLabel === null && state === 'stopped' && css.stoppedSummary), children: _jsx(TextShimmer, { children: summaryText }) })), exitLabel !== null && _jsx(ExitCodeBadge, { label: exitLabel }), suffix !== null && (_jsx(TextShimmer, { className: css.summarySuffix, children: suffix })), totals !== null && (_jsxs(TextShimmer, { className: clsx(css.summarySuffix, css.diffStat), children: [_jsx("span", { className: css.diffAdded, children: `+${totals.added}` }), ' ', _jsx("span", { className: css.diffRemoved, children: `-${totals.removed}` })] }))] })), [summaryLinkKeyDown, fileContextMenuProps, urlContextMenuProps, linkHref, openFile, fileTargets, openTarget,
        fileTargetContextMenuProps, state, suffix, totals, summaryText, exitLabel]);
    const expandedContent = useMemo(() => open ? (_jsxs("div", { className: clsx(css.bodyWrap, detailsBody !== null && css.detailsBodyWrap), children: [askQuestionBody !== null
                ? _jsx(AskQuestionCard, { card: askQuestionBody })
                : terminalBody !== null
                    ? (_jsx(TerminalBlock, { ...terminalBody.card, maxLines: Infinity, labels: terminalLabels, className: css.terminalBody }))
                    : diffBody !== null
                        ? (_jsxs(_Fragment, { children: [_jsx(DiffBlock, { ...diffBody.card, labels: diffLabels, maxLines: CHAT_DIFF_MAX_LINES, className: css.diffBody }), state === 'error' && outputText !== null && (_jsx("div", { className: css.ioCard, children: _jsxs("div", { className: css.ioSection, children: [_jsx("span", { className: css.ioLabel, children: t('row.output') }), _jsx("span", { className: css.ioText, "data-error": true, children: outputText })] }) }))] }))
                        : readBody !== null
                            ? _jsx(ReadBlock, { ...readBody, labels: readLabels, maxLines: CHAT_READ_MAX_LINES, className: css.readBody })
                            : imageBody !== null
                                ? (_jsxs("div", { className: css.imageBody, children: [renderSlot !== undefined && loadImage !== undefined && renderSlot('tool.call.images', {
                                            images: imageBody.images,
                                            loadImage,
                                            align: 'start',
                                        }), _jsxs("div", { className: css.imageMeta, children: [_jsx("div", { children: imageBody.path }), imageBody.images.map(({ attachment }, index) => (_jsx("div", { children: attachment.originalDimensions === undefined
                                                        ? t('row.imageSize', { width: attachment.width, height: attachment.height, bytes: attachment.bytes })
                                                        : t('row.imageSizeDownscaled', {
                                                            width: attachment.width,
                                                            height: attachment.height,
                                                            originalWidth: attachment.originalDimensions.width,
                                                            originalHeight: attachment.originalDimensions.height,
                                                            bytes: attachment.bytes,
                                                        }) }, index)))] }), imageBody.extraText !== null && _jsx("div", { className: css.imageExtra, children: imageBody.extraText })] }))
                                : searchBody !== null
                                    ? (_jsxs(_Fragment, { children: [_jsx(SearchBlock, { ...searchBody.card, labels: searchLabels, maxLines: CHAT_SEARCH_MAX_LINES, className: css.searchBody }), searchBody.recovery !== undefined && (_jsx("div", { className: css.searchRecovery, children: searchBody.recovery }))] }))
                                    : webBody !== null
                                        ? _jsx(WebBlock, { ...webBody, labels: webLabels, className: css.webBody })
                                        : detailsBody !== null
                                            ? _jsx(ToolDetails, { model: detailsBody, hasInspect: inspect !== undefined, t: t, onOpenFile: onOpenFile })
                                            : (_jsxs(_Fragment, { children: [variant === 'code' && bodyText !== null && (_jsx("div", { className: css.bodyScroll, children: _jsx(CodeBlock, { code: bodyText, lang: "typescript", copyLabel: t('copy'), copiedLabel: t('copied'), toolbarLabels: codeToolbarLabels(t), className: css.codeBody }) })), (cardBody !== null || outputText !== null) && (_jsxs("div", { className: css.ioCard, children: [cardBody !== null && (_jsxs("div", { className: css.ioSection, children: [_jsx("span", { className: css.ioLabel, children: t('row.input') }), _jsx("span", { className: css.ioText, children: cardBody })] })), cardBody !== null && outputText !== null && (_jsx("span", { className: css.ioDivider, "aria-hidden": true })), outputText !== null && (_jsxs("div", { className: css.ioSection, children: [_jsx("span", { className: css.ioLabel, children: t('row.output') }), _jsx("span", { className: css.ioText, "data-error": state === 'error' || undefined, children: outputText })] }))] }))] })), inspect !== undefined && (_jsx(InspectButton, { label: t('row.inspect'), onClick: inspect, className: detailsBody !== null ? css.detailsInspect : undefined }))] })) : undefined, [
        open, detailsBody, askQuestionBody, terminalBody, terminalLabels, diffBody, diffLabels, readBody, readLabels,
        imageBody, renderSlot, loadImage, searchBody, searchLabels, webBody, webLabels, inspect, t, onOpenFile,
        variant, bodyText, cardBody, outputText, state,
    ]);
    return (_jsxs("div", { className: css.root, "data-inspect-scope": true, "data-variant": variant, "data-tool": toolName, "data-state": state, children: [status !== null && _jsx("span", { className: css.visuallyHidden, children: status }), _jsx(DisclosureRow, { rowClassName: css.row, leadingClassName: css.leading, titleClassName: css.title, icon: icon, title: title, running: running, open: open, expandable: expandable, expandOnRowClick: true, keepContentWhenOpen: true, onToggle: toggleExpand, collapsedContent: collapsedContent, children: expandedContent })] }));
});
//# sourceMappingURL=ToolRow.js.map