import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/** Office presents retained conversion results and font notices around the shared PDF view. */
import { useCallback, useEffect } from 'react';
import { Button, FileTypeIcon, classifyFileType } from '@deepseek-ai/dsh-client-ui-primitives/client';
import { pathPartsOf } from '@deepseek-ai/dsh-util-workspace-path';
import { officeFallback } from './fallback.js';
import { hostFileOf } from '../rpc.js';
import { LoadingIndicator } from '../LoadingIndicator.js';
import common from '../TextPreview.module.css';
import css from './OfficeBody.module.css';
/**
 * Load one Office revision and preserve its result while its tab remains open.
 * @param props - renderer loading request, tab state, fallback callbacks and presentation slots.
 * @returns conversion status or the fallback scrollport.
 */
function OfficeFallbackBody(props) {
    const { tab } = props.useTabInfo();
    const { load, resourceAddress, t } = props;
    const request = props.content.kind === 'renderer' ? props.content : undefined;
    const revision = request?.revision;
    const held = props.useStore(state => state.byTab[tab.id]);
    const view = held?.revision === revision ? held : undefined;
    const settled = view?.file !== undefined || view?.failure !== undefined;
    // Metadata may replace callbacks without advancing the content revision.
    useEffect(() => {
        if (request === undefined || settled || tab.signal.aborted)
            return;
        const controller = new AbortController();
        const signal = AbortSignal.any([controller.signal, tab.signal]);
        load(tab.id, request.revision, hostFileOf(resourceAddress), signal, request.loaded, request.failed);
        return () => { controller.abort(); };
    }, [revision, resourceAddress, tab.id, tab.signal, load, settled]);
    const file = view?.file;
    if (request === undefined)
        return null;
    if (view?.failure !== undefined) {
        const { name } = pathPartsOf(resourceAddress);
        return _jsxs("div", { className: common.empty, "data-textpreview-failed": view.failure.code, children: [_jsx(FileTypeIcon, { kind: classifyFileType(name), size: 36 }), _jsx("p", { className: common.emptyLine, children: view.failure.message }), _jsx(Button, { size: "sm", onClick: request.reload, children: t('retry') })] });
    }
    if (file === undefined)
        return _jsx(LoadingIndicator, { label: t('loading') });
    return _jsx("div", { className: css.body, children: props.renderSlot(officeFallback(hostFileOf(resourceAddress).path) === 'spreadsheet'
            ? 'sidebar.right.tab.document.office.spreadsheet' : 'sidebar.right.tab.document.office.pdf', {
            resourceAddress, content: { kind: 'bytes', data: file.data }, wrap: props.wrap, scrollportRef: props.scrollportRef,
            addResource: props.addResource, setResources: props.setResources,
        }, { entryKey: '@deepseek-ai/dsh-client-ui-sidebar-documentpreview/office', hookContext: props.useTabInfo }) });
}
/** Offer Desktop native rendering while retaining the existing PDF and spreadsheet implementations.
 * @param props - Versioned document request and renderer-owned fallback state.
 * @returns Native body when registered and available for this revision, otherwise the format-specific fallback.
 */
export function OfficeBody(props) {
    const { tab } = props.useTabInfo();
    const { actions, retainTab } = props;
    const revision = props.content.kind === 'renderer' ? props.content.revision : undefined;
    const unavailable = props.useStore(state => state.nativeUnavailable[tab.id]);
    useEffect(() => { retainTab(tab.id, tab.signal); }, [retainTab, tab.id, tab.signal]);
    const onNativeUnavailable = useCallback(() => {
        if (revision !== undefined && !tab.signal.aborted)
            actions.nativeUnavailable(tab.id, revision);
    }, [actions, revision, tab.id, tab.signal]);
    const fallback = _jsx(OfficeFallbackBody, { ...props });
    if (!/\.(?:docx|xlsx|pptx)$/i.test(hostFileOf(props.resourceAddress).path))
        return fallback;
    if (revision !== undefined && unavailable === revision)
        return fallback;
    return props.renderSlot('sidebar.right.tab.document.office.native', {
        resourceAddress: props.resourceAddress, content: props.content, onNativeUnavailable,
    }, { hookContext: props.useTabInfo, fallback });
}
//# sourceMappingURL=OfficeBody.js.map