import { jsx as _jsx, Fragment as _Fragment, jsxs as _jsxs } from "react/jsx-runtime";
/**
 * Shared unified detail hero and reusable `plugins.detail.shell` Component Factory.
 * Both `PackageDetail` (in `PluginManagerPage.tsx`) and external `plugins.section.detail` contributors
 * share this single hero, 16:9 preview stage, and facts-block implementation.
 */
import { useCallback, useState } from 'react';
import { Button, FailureNotice, IconPackageAddOutlineRegular, IconWarningOutlineRegular, PluginArtworkDefault, PluginArtworkSubagent, Tag, } from '@deepseek-ai/dsh-client-ui-primitives/client';
import css from './PluginManagerPage.module.css';
import unified from './UnifiedPluginDetail.module.css';
/** Icon size for detail hero and card artwork. */
export const CARD_ARTWORK_SIZE = 36;
/** Icon size for bundle row artwork. */
export const ROW_ARTWORK_SIZE = 30;
/**
 * Manifest images remain isolated from the page DOM; a failed decode keeps the position's default artwork.
 * @param props - optional image URL, row variant flag, and rendered icon size in pixels.
 * @returns the rendered `<img>` or fallback artwork SVG.
 */
export function PackageArtwork({ src, row = false, size = row ? ROW_ARTWORK_SIZE : CARD_ARTWORK_SIZE }) {
    const [failedSource, setFailedSource] = useState();
    const Fallback = row ? PluginArtworkSubagent : PluginArtworkDefault;
    return src === undefined || src === failedSource
        ? _jsx(Fallback, { size: size })
        : _jsx("img", { className: css.packageImage, src: src, width: size, height: size, alt: "", onError: () => { setFailedSource(src); } });
}
/**
 * Inline 16:9 feature preview with loading skeleton and error fallback.
 * @param props - image URL and alt text, plugin title, and translator.
 * @returns the preview stage element.
 */
export function BundleFeaturePreview({ image, title, t }) {
    const source = image.src;
    const [settled, setSettled] = useState();
    const failed = settled?.status === 'failed' && settled.source === source;
    const loading = !failed && !(settled?.status === 'ready' && settled.source === source);
    const observeImage = useCallback((element) => {
        if (element !== null && element.complete) {
            setSettled({ source, status: element.naturalWidth > 0 ? 'ready' : 'failed' });
        }
    }, [source]);
    const alt = image.alt || t('unifiedPreviewFor', { name: title });
    return (_jsx("div", { className: unified.preview, "data-plugin-preview": true, children: _jsx("div", { className: unified.previewStage, "data-preview-loading": loading || undefined, "aria-busy": loading, children: failed ? (_jsx("span", { className: unified.previewMissing, role: "status", "aria-label": t('unifiedPreviewMissing'), children: _jsx(IconWarningOutlineRegular, { size: 24, "aria-hidden": "true" }) })) : (_jsxs(_Fragment, { children: [loading && (_jsx("span", { className: `${unified.previewSkeleton} ${css.skeletonFill}`, "data-plugin-preview-skeleton": true, "aria-hidden": "true" })), _jsx("img", { ref: observeImage, src: source, width: 640, height: 360, alt: alt, onLoad: () => { setSettled({ source, status: 'ready' }); }, onError: () => { setSettled({ source, status: 'failed' }); } }, source)] })) }) }));
}
/**
 * Shared two-column detail hero (identity column + optional 16:9 feature preview).
 * @param props - icon URL, title, optional badges/description/actions/preview, and translator.
 * @returns the hero grid element.
 */
export function PluginDetailHero({ iconSrc, hasError, title, badges, description, actions, preview, previewKey, t }) {
    return (_jsxs("div", { className: unified.hero, "data-has-preview": preview !== undefined ? 'true' : 'false', children: [_jsxs("div", { className: unified.identity, "data-has-error": hasError || undefined, children: [_jsx("span", { className: unified.icon, "aria-hidden": "true", children: _jsx(PackageArtwork, { src: iconSrc }, iconSrc) }), _jsxs("div", { className: unified.headingRow, "data-no-description": description === undefined || undefined, children: [_jsx("h3", { children: title }), badges] }), description === undefined ? null : _jsx("p", { className: unified.description, children: description }), _jsx("div", { className: unified.actions, children: actions })] }), preview === undefined ? null : _jsx(BundleFeaturePreview, { image: preview, title: title, t: t }, previewKey)] }));
}
/**
 * Registered `plugins.detail.shell` Component Factory for external `plugins.section.detail` contributors.
 * Renders the unified detail hero, optional inline notice, and optional right-aligned facts block.
 * @param props - shell input data/callbacks and the `pluginManager` translator.
 * @returns the unified detail shell element.
 */
export function PluginDetailShell(props) {
    const { iconSrc, title, statusTag, description, notice, primaryAction, preview, facts, t } = props;
    let primaryActionNode = null;
    if (primaryAction !== undefined) {
        primaryActionNode = (_jsx(Button, { variant: "primary", size: "md", className: unified.actionControl, icon: primaryAction.icon === 'install' ? _jsx(IconPackageAddOutlineRegular, { size: 16 }) : undefined, "aria-label": primaryAction.ariaLabel, onClick: primaryAction.onClick, children: primaryAction.label }));
    }
    return (_jsxs("div", { className: unified.detail, children: [notice !== undefined && (_jsx(FailureNotice, { className: unified.shellNotice, message: notice.message, retryBusy: notice.retryBusy, retryFailed: notice.retryFailed, retryLabel: notice.actionLabel, onRetry: notice.onAction })), _jsx(PluginDetailHero, { iconSrc: iconSrc, title: title, badges: statusTag === undefined ? null : _jsx(Tag, { className: css.statusTag, children: statusTag }), description: description, actions: primaryActionNode, preview: preview === undefined ? undefined : { src: preview.src, alt: preview.alt ?? '' }, previewKey: preview?.src, t: t }), facts !== undefined && (_jsx("div", { className: unified.shellFactsArea, children: _jsxs("section", { className: unified.shellFacts, "aria-label": facts.title, "data-plugin-versions": true, children: [_jsx("h4", { children: facts.title }), _jsx("dl", { className: unified.shellFactsList, children: facts.items.map((item) => {
                                const nameAttr = item.packageName ? '' : undefined;
                                return (_jsxs("div", { children: [_jsx("dt", { children: item.label }), _jsx("dd", { children: item.mono ? (_jsx("code", { "data-plugin-name": nameAttr, children: item.value })) : item.value })] }, item.label));
                            }) })] }) }))] }));
}
//# sourceMappingURL=PluginDetailShell.js.map