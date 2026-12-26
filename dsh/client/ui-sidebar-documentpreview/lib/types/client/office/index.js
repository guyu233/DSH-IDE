import { retainDocumentTabs } from '../document/tab-lifetime.js';
import { locationOf } from '../rpc.js';
import { failureLine } from '../failure-line.js';
import { documentTabInfoFactory } from '../document/contract.js';
import { en, ja, es, fr, de, ru, pt, zh } from './locales.js';
import { OfficePreviewCache } from './cache.js';
import { pdfBodyRegistration } from '../pdf/index.js';
import { LazyPdfBody } from '../pdf/LazyPdfBody.js';
import { PdfPageNoticeAction } from '../pdf/PageNotice.js';
import { OfficeBody } from './OfficeBody.js';
import { OfficeFontAction } from './OfficeFontAction.js';
import { officeFallback } from './fallback.js';
import { officeFace } from './face.js';
import { createOfficeStore } from './store.js';
/**
 * Register Office previews with versioned PDF reuse and missing-font notices.
 * @param ctx - Client renderer registry, localized copy, and optional Host Remotes.
 * @param config - Resolved Office preview cache limits.
 */
export function apply(ctx, config) {
    const id = '@deepseek-ai/dsh-client-ui-sidebar-documentpreview/office';
    const extensions = ['doc', 'docx', 'ppt', 'pptx', 'xlsx', 'xls'];
    ctx.effect(() => ctx.locale.register('sidebarOffice', { zh, en, ja, es, fr, de, ru, pt }));
    const t = ctx.locale.bind('sidebarOffice');
    const unavailable = (_file, signal) => {
        signal.throwIfAborted();
        return Promise.reject(new Error(t('unavailable')));
    };
    let read = unavailable;
    ctx.effect(() => ctx.documentPreviews.register({
        id,
        extensions, binaryExtensions: extensions, priority: 'builtin',
        title: () => t('title'), loading: 'renderer', wrap: false,
    }));
    const store = createOfficeStore();
    ctx.effect(() => ctx.slots.inject('sidebar.right.tab.document.action', () => ctx.slots.register({
        name: 'sidebar.right.tab.document.action', key: id, locale: 'sidebarOffice', store,
        children: { 'sidebar.right.tab.document.office.native.action': {
                kind: 'single', scope: 'session', inject: { hooks: { tabInfo: documentTabInfoFactory } },
            }, 'sidebar.right.tab.document.office.pdf.action': {
                kind: 'keyed', scope: 'session', inject: { hooks: { tabInfo: documentTabInfoFactory } },
            } },
    }, OfficeFontAction)));
    const retainTab = retainDocumentTabs(ctx);
    const documentT = ctx.locale.bind('sidebarDocumentPreview');
    const face = officeFace(async (file, signal) => {
        if (officeFallback(file.path) === 'pdf')
            return read(file, signal);
        return ctx.remote.workspaceFiles.readBytes(file.sessionId, locationOf(file), {}, signal);
    }, failure => 'code' in failure ? failureLine(documentT, failure) : documentT('error.unavailable', { message: failure.message }));
    ctx.effect(() => ctx.slots.inject('sidebar.right.tab.document', () => ctx.slots.register({
        name: 'sidebar.right.tab.document', key: id, locale: 'sidebarOffice', store,
        children: { 'sidebar.right.tab.document.office.native': {
                kind: 'single', scope: 'session', inject: { hooks: { tabInfo: documentTabInfoFactory } },
            }, 'sidebar.right.tab.document.office.spreadsheet': {
                kind: 'keyed', scope: 'session', inject: { hooks: { tabInfo: documentTabInfoFactory } },
            }, 'sidebar.right.tab.document.office.pdf': {
                kind: 'keyed', scope: 'session', inject: { hooks: { tabInfo: documentTabInfoFactory } },
            } },
        inject: (sessionId, actions) => ({
            ...face(sessionId, actions),
            retainTab: (tabId, signal) => { retainTab(tabId, signal, actions.forget); },
        }),
    }, OfficeBody)));
    const pdfPresentation = pdfBodyRegistration(ctx);
    ctx.effect(() => ctx.slots.inject('sidebar.right.tab.document.office.pdf', () => ctx.slots.register({
        name: 'sidebar.right.tab.document.office.pdf', key: id, locale: 'sidebarPdf', ...pdfPresentation,
    }, LazyPdfBody)));
    ctx.effect(() => ctx.slots.inject('sidebar.right.tab.document.office.pdf.action', () => ctx.slots.register({
        name: 'sidebar.right.tab.document.office.pdf.action', key: id, locale: 'sidebarPdf', store: pdfPresentation.store,
    }, PdfPageNoticeAction)));
    ctx.inject(['remote', 'remote:officeKit', 'remote:workspaceFiles'], (scope) => {
        const convert = async (file, signal, priority) => {
            signal.throwIfAborted();
            const result = await scope.remote.officeKit.render(file.sessionId, file.path, priority, signal);
            signal.throwIfAborted();
            if (!result.ok && result.error.code === 'document-render/failed') {
                throw new Error(t(conversionErrorKey(result.error.details.reason)), { cause: result.error });
            }
            return result;
        };
        const createCache = () => new OfficePreviewCache(async (file, signal) => {
            const location = locationOf(file);
            const authorized = await scope.remote.workspaceFiles.readBytes(file.sessionId, location, { range: { offset: 0, length: 1 } }, signal);
            signal.throwIfAborted();
            if (!authorized.ok)
                return authorized;
            const metadata = await scope.remote.workspaceFiles.stat(file.sessionId, location, signal);
            if (metadata.ok && (authorized.value.absolutePath !== metadata.value.absolutePath
                || authorized.value.version !== metadata.value.version)) {
                throw new Error(t('changed'));
            }
            return metadata;
        }, convert, config.maxCachedEntries, config.maxCachedBytes, config.maxPending, config.maxReaders, async (signal) => {
            const result = await scope.remote.officeKit.generation(signal);
            signal.throwIfAborted();
            if (!result.ok)
                throw new Error(t('unavailable'), { cause: result.error });
            return result;
        }, () => new Error(t('busy')));
        let cache = createCache();
        const retired = new Set();
        read = async (file, signal) => {
            // Conversion is local only, and cache keys omit the host, so a remote target must not reach the cache.
            if (file.hostId !== undefined)
                return unavailable(file, signal);
            const result = await cache.read(file, signal);
            if (!result.ok && (result.error.code === 'gateway/invocation-unavailable' || result.error.code === 'gateway/service-unavailable')) {
                throw new Error(t('unavailable'), { cause: result.error });
            }
            return result;
        };
        scope.on('connection/reset', () => {
            const previous = cache;
            cache = createCache();
            const closing = previous.dispose().finally(() => { retired.delete(closing); });
            retired.add(closing);
        });
        scope.effect(() => async () => { read = unavailable; await Promise.all([...retired, cache.dispose()]); });
    });
}
function conversionErrorKey(code) {
    switch (code) {
        case 'input-too-large':
        case 'output-too-large': return 'tooLarge';
        case 'invalid-document':
        case 'unsupported-format': return 'invalid';
        case 'timeout': return 'timeout';
        case 'unavailable': return 'unavailable';
        case 'busy': return 'busy';
        case 'source-changed': return 'changed';
        default: return 'failed';
    }
}
//# sourceMappingURL=index.js.map