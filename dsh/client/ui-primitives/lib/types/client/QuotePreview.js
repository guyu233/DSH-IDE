import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { IconCloseOutlineRegular } from './icons/index.js';
import { HoverCard } from './HoverCard.js';
import { isDshIdeShell } from './floatingPortalRoot.js';
import { openIdeFile } from './ideBridge.js';
import css from './QuotePreview.module.css';
function QuoteMarkIcon({ className }) {
    return (_jsx("svg", { width: 16, height: 16, className: className, viewBox: "0 0 16 16", fill: "none", "aria-hidden": true, children: _jsxs("g", { transform: "translate(6.8 2.4)", children: [_jsx("path", { d: "M2.8125 0.583008L3.2002 1.16602C2.43912 1.6713 1.88491 2.41238 1.60547 3.25684H2.98926V6.70605H0V4.52148C1.96593e-05 2.70313 0.9109 1.00575 2.42578 0L2.8125 0.583008Z", fill: "currentColor" }), _jsx("path", { d: "M7.50781 0.583008L7.89551 1.16602C7.13443 1.6713 6.58022 2.41238 6.30078 3.25684H7.68457V6.70605H4.69531V4.52148C4.69533 2.70313 5.60621 1.00575 7.12109 0L7.50781 0.583008Z", fill: "currentColor" })] }) }));
}
/**
 * Parse IDE selection attach line range from quote summary (`L12` / `L12-18` detail, or `(12)` / `(12-18)` label).
 */
function lineRangeFromQuoteSummary(summary) {
    if (summary === undefined)
        return undefined;
    const detail = typeof summary.detail === 'string' ? summary.detail.trim() : '';
    const fromDetail = /^L(\d+)(?:-(\d+))?$/u.exec(detail);
    if (fromDetail !== null) {
        const line = Number(fromDetail[1]);
        if (!Number.isSafeInteger(line) || line < 1)
            return undefined;
        const endRaw = fromDetail[2] !== undefined ? Number(fromDetail[2]) : undefined;
        const endLine = endRaw !== undefined && Number.isSafeInteger(endRaw) && endRaw >= line ? endRaw : undefined;
        return endLine === undefined || endLine === line ? { line } : { line, endLine };
    }
    const fromLabel = /\((\d+)(?:-(\d+))?\)\s*$/u.exec(summary.label);
    if (fromLabel === null)
        return undefined;
    const line = Number(fromLabel[1]);
    if (!Number.isSafeInteger(line) || line < 1)
        return undefined;
    const endRaw = fromLabel[2] !== undefined ? Number(fromLabel[2]) : undefined;
    const endLine = endRaw !== undefined && Number.isSafeInteger(endRaw) && endRaw >= line ? endRaw : undefined;
    return endLine === undefined || endLine === line ? { line } : { line, endLine };
}
/**
 * G3: only absolute filesystem paths are activatable. Diff ("Working tree") /
 * Terminal titles must not call `openIdeFile`.
 */
function isActivatableIdeFilePath(title) {
    const t = title.trim();
    if (t.length === 0)
        return false;
    if (/^[A-Za-z]:[\\/]/u.test(t))
        return true;
    if (t.startsWith('\\\\') || t.startsWith('//'))
        return true;
    if (t.startsWith('/') && !t.startsWith('//'))
        return true;
    return false;
}
/**
 * Render one width-capped quote preview shared by editable drafts and sent messages.
 * CSS ellipsizes the single inline line; hovering opens a content-sized, scrollable popover that fits within the viewport.
 * The popover opens whether or not the line is clipped, so mounting a quote reads no layout.
 * @param props - selected text, optional summary, and optional localized removal action.
 * @returns a non-navigating quote preview with a full-text or summary popover.
 */
export function QuotePreview({ text, summary, removal }) {
    const remove = (event) => {
        event.preventDefault();
        event.stopPropagation();
        removal?.onRemove();
    };
    const canOpenIde = isDshIdeShell()
        && typeof summary?.title === 'string'
        && isActivatableIdeFilePath(summary.title);
    const openSource = (event) => {
        if (!canOpenIde || summary === undefined)
            return;
        event.preventDefault();
        event.stopPropagation();
        const range = lineRangeFromQuoteSummary(summary);
        void openIdeFile(summary.title, range === undefined
            ? undefined
            : range.endLine === undefined
                ? { line: range.line }
                : { line: range.line, endLine: range.endLine });
    };
    const preview = (_jsxs("span", { className: css.quote, "data-quote-preview": "", "data-removable": removal === undefined ? undefined : '', "data-ide-open": canOpenIde ? '' : undefined, onClick: canOpenIde ? openSource : undefined, onKeyDown: canOpenIde
            ? (event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                    openSource(event);
                }
            }
            : undefined, role: canOpenIde ? 'link' : undefined, tabIndex: canOpenIde ? 0 : undefined, children: [removal === undefined
                ? (_jsx("span", { className: css.marker, "aria-hidden": true, children: _jsx(QuoteMarkIcon, { className: css.quoteMark }) }))
                : (_jsxs("button", { type: "button", className: css.remove, "aria-label": removal.label, onPointerDown: (event) => { event.preventDefault(); event.stopPropagation(); }, onKeyDown: (event) => { event.stopPropagation(); }, onClick: remove, children: [_jsx(QuoteMarkIcon, { className: css.quoteMark }), _jsx(IconCloseOutlineRegular, { size: 12, className: css.closeMark })] })), _jsx("span", { className: css.source, "data-quote-preview-text": "", children: summary === undefined ? text : (_jsxs(_Fragment, { children: [_jsx("span", { "aria-hidden": "true", children: summary.label }), _jsx("span", { className: css.visuallyHidden, children: summary.detail === undefined ? summary.title : `${summary.title} ${summary.detail}` }), ' ', _jsx("span", { className: css.inlineBody, children: summary.body })] })) })] }));
    return (_jsx(HoverCard, { inline: true, grouped: true, fitContent: true, openDelayMs: 0, anchor: preview, content: summary === undefined
            ? _jsx("span", { className: css.popoverText, "data-quote-popover": "", "aria-hidden": "true", children: text })
            : (_jsxs("span", { className: css.summary, "data-quote-popover": "", "aria-hidden": "true", children: [_jsx("span", { className: css.summaryTitle, children: summary.title }), summary.detail !== undefined && _jsx("span", { className: css.summaryDetail, children: summary.detail }), _jsx("span", { className: css.summaryBody, children: summary.body })] })) }));
}
//# sourceMappingURL=QuotePreview.js.map