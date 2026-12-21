import { dockPaneIds } from '@deepseek-ai/dsh-client-ui-dockkit/client';
/** The bridge surface is an untrusted integration object; probe only the fields we call. */
function canvasBridge() {
    const value = globalThis.__DSH_IDE_CANVAS__;
    if (value === null || typeof value !== 'object')
        return undefined;
    const candidate = value;
    return typeof candidate.setRightbarTabs === 'function' ? candidate : undefined;
}
/** Dock panes in visual order, then floats top-first: the order the IDE mirrors. */
function orderedTabs(layout) {
    const panes = dockPaneIds(layout);
    const floats = [...layout.floats].reverse();
    return [...panes, ...floats].flatMap(paneId => layout.nodes[paneId]?.kind === 'pane' ? layout.nodes[paneId].tabs.map(id => layout.tabs[id]) : []).filter((tab) => tab !== undefined);
}
function sameKinds(a, b) {
    return a.length === b.length && a.every((entry, index) => {
        const other = b[index];
        return other !== undefined && entry.kind === other.kind && entry.title === other.title && entry.icon === other.icon;
    });
}
/**
 * Install the bridge for an IDE shell. Returns a disposer that clears our own
 * adapter. Outside the IDE shell this is inert.
 */
export function installIdeRightbarBridge(options) {
    const { ide, controller, tabs, stores } = options;
    const bridge = ide ? canvasBridge() : undefined;
    if (bridge === undefined)
        return () => { };
    const listeners = new Set();
    let kinds = [];
    let focused;
    let sessionId;
    let storeUnsubscribe;
    let disposed = false;
    let notifying = false;
    let pending = false;
    const publish = () => {
        if (disposed)
            return;
        if (notifying) {
            pending = true;
            return;
        }
        notifying = true;
        try {
            do {
                pending = false;
                for (const listener of [...listeners])
                    listener();
            } while (pending && !disposed);
        }
        finally {
            notifying = false;
        }
    };
    const read = () => {
        const current = sessionId === undefined ? undefined : stores.getSnapshot();
        const layout = current?.getSnapshot().bySession[sessionId]?.layout;
        if (layout === undefined)
            return [];
        const seen = new Set();
        const out = [];
        for (const tab of orderedTabs(layout)) {
            if (seen.has(tab.kind))
                continue;
            seen.add(tab.kind);
            const definition = tabs.get(tab.kind);
            out.push({ kind: tab.kind, title: definition?.title(tab.contentId) ?? tab.title });
        }
        return out;
    };
    const sync = () => {
        const next = read();
        if (sameKinds(kinds, next))
            return;
        kinds = next;
        publish();
    };
    const focus = () => {
        const active = controller.active();
        const current = controller.mounted.getSnapshot();
        focused = active === undefined || current === undefined ? undefined : { sessionId: current, tabId: active.id };
    };
    const attach = () => {
        storeUnsubscribe?.();
        storeUnsubscribe = undefined;
        const next = controller.mounted.getSnapshot();
        if (next === sessionId)
            return;
        sessionId = next;
        const current = stores.getSnapshot();
        if (current !== undefined)
            storeUnsubscribe = current.subscribe(sync);
        focus();
        sync();
    };
    const unsubscribeMounted = controller.mounted.subscribe(attach);
    const unsubscribeStores = stores.subscribe(attach);
    attach();
    const adapter = {
        get kinds() { return kinds; },
        open(kind) {
            const layout = sessionId === undefined ? undefined : stores.getSnapshot()?.getSnapshot().bySession[sessionId]?.layout;
            if (layout === undefined)
                return;
            const candidates = orderedTabs(layout).filter(tab => tab.kind === kind);
            const active = controller.active();
            if (active !== undefined && active.kind === kind && focused !== undefined && focused.sessionId === sessionId && focused.tabId === active.id)
                return;
            const target = candidates.find(tab => tab.id === active?.id) ?? candidates[0];
            if (target === undefined) {
                controller.openTab(kind, { revealIfOpened: true });
            }
            else {
                controller.focus(target.id);
            }
            focus();
            sync();
        },
        close(kind) {
            const layout = sessionId === undefined ? undefined : stores.getSnapshot()?.getSnapshot().bySession[sessionId]?.layout;
            if (layout === undefined)
                return;
            for (const tab of orderedTabs(layout)) {
                if (tab.kind !== kind)
                    continue;
                try {
                    controller.closeIn(sessionId, tab.id);
                }
                catch { /* missing or last page */ }
            }
            focus();
            sync();
        },
        park() {
            if (sessionId === undefined)
                return;
            stores.getSnapshot()?.actions.setExpanded(sessionId, false);
            focus();
            sync();
        },
        subscribe(listener) {
            if (disposed)
                return () => { };
            listeners.add(listener);
            return () => { listeners.delete(listener); };
        },
    };
    bridge.setRightbarTabs(adapter);
    return () => {
        if (disposed)
            return;
        disposed = true;
        unsubscribeMounted();
        unsubscribeStores();
        storeUnsubscribe?.();
        listeners.clear();
        if (bridge.rightbarTabs === adapter)
            bridge.setRightbarTabs(undefined);
    };
}
//# sourceMappingURL=ide-rightbar-bridge.js.map