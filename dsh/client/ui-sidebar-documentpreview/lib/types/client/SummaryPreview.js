import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/** Transient Markdown read from a compaction event by its Chat row. */
import { FileTypeIcon, MarkdownText } from '@deepseek-ai/dsh-client-ui-primitives/client';
import css from './TextPreview.module.css';
import markdown from './markdown/MarkdownBody.module.css';
/** @param props - current tab navigation and Markdown labels.
 * @returns the summary or its expired state after a page reload.
 */
export function SummaryPreview({ useTabInfo, t }) {
    const params = useTabInfo().tab.navigation.params;
    const text = params && 'summaryMarkdown' in params ? params.summaryMarkdown : undefined;
    return _jsx("section", { className: css.body, "aria-label": t('summary.title'), "data-compaction-preview": true, children: text === undefined ? _jsx("p", { className: css.statusLine, role: "status", children: t('summary.expired') })
            : _jsx("div", { className: markdown.document, "data-document-markdown": true, children: _jsx(MarkdownText, { text: text, labels: {
                        code: { copyLabel: t('code.copy'), copiedLabel: t('code.copied'), toolbarLabels: {
                                codeLabel: t('codeBlock.title'), wrapLabel: t('codeBlock.wrap'), unwrapLabel: t('codeBlock.unwrap'),
                            } }, footnotes: t('footnotes'),
                    } }) }) });
}
/** @param props - current locale.
 * @returns the Markdown tab icon and localized summary title.
 */
export function SummaryTitle({ t }) {
    return _jsxs(_Fragment, { children: [_jsx(FileTypeIcon, { kind: "markdown", size: 16, className: css.titleIcon }), t('summary.title')] });
}
//# sourceMappingURL=SummaryPreview.js.map