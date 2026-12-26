import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/** Document-level listeners and a portal that retains its source's package style scope. */
import { useLayoutEffect, useState } from 'react';
import { createPortal } from 'react-dom';
function useKeyDown(doc, handler, capture) {
    useLayoutEffect(() => {
        if (!handler)
            return;
        // Each mounted portal owns its listener, even if two portals receive the same callback.
        const listen = (event) => { handler(event); };
        doc.addEventListener('keydown', listen, capture);
        return () => { doc.removeEventListener('keydown', listen, capture); };
    }, [capture, doc, handler]);
}
/**
 * IDE-DEF-06: ThemePresenter tokens live on `__DSH_IDE_THEME__` roots / floating
 * portal — never bare `body`. Model menus / Dropdown that portal to body paint
 * translucent fill with no opaque backing → "透明卡片". Desktop still uses body.
 * Inline lookup (no ui-primitives import — avoid renderer↔primitives cycle).
 */
function portalMountParent(doc) {
    if (doc === document) {
        try {
            const bridge = globalThis.__DSH_IDE_THEME__;
            const root = bridge?.getFloatingPortalRoot?.();
            if (root instanceof HTMLElement && root.isConnected)
                return root;
        }
        catch {
            /* fall through to body */
        }
    }
    return doc.body;
}
/**
 * Bind one stable component to the application's mount document, independently of the caller's JavaScript realm.
 * @param doc - Document of this application mount.
 * @returns Component that places its children in the document portal host without imposing a layout box. Its
 *   `[data-document-portal]` wrapper is a direct child of that host (IDE floating theme root, else body).
 *   Children mount in the portal's own commit under the source's package marker before their layout effects run.
 */
export function createDocumentPortal(doc) {
    return function DocumentPortal({ children, onKeyDown, onKeyDownCapture }) {
        const [layer] = useState(() => {
            const wrapper = doc.createElement('div');
            wrapper.setAttribute('data-document-portal', '');
            wrapper.style.display = 'contents';
            return wrapper;
        });
        useKeyDown(doc, onKeyDownCapture, true);
        useKeyDown(doc, onKeyDown, false);
        // Each commit samples the source's package marker. The template precedes the portal, so on mount this runs
        // before the layout effects of the portal's children.
        const anchor = (source) => {
            // React detaches the previous callback with null on every commit; removing the layer here would drop the
            // children's focus and running animations.
            if (source === null)
                return;
            const owner = source.closest('[data-plugin]')?.getAttribute('data-plugin') ?? null;
            if (owner === null)
                layer.removeAttribute('data-plugin');
            else
                layer.setAttribute('data-plugin', owner);
            const parent = portalMountParent(doc);
            if (!layer.isConnected || layer.parentElement !== parent)
                parent.append(layer);
        };
        // Unmounting removes the layer; a StrictMode remount appends it again.
        useLayoutEffect(() => {
            const parent = portalMountParent(doc);
            if (!layer.isConnected || layer.parentElement !== parent)
                parent.append(layer);
            return () => { layer.remove(); };
        }, [layer]);
        return _jsxs(_Fragment, { children: [_jsx("template", { ref: anchor }), createPortal(children, layer)] });
    };
}
//# sourceMappingURL=document-portal.js.map