/** Application root and document stylesheet ownership. */
import { createElement, useLayoutEffect, useState } from 'react';
import { flushSync } from 'react-dom';
import { createRoot, hydrateRoot } from 'react-dom/client';
import { buildRenderApp } from "./app.js";
import { createDocumentPortal } from "./document-portal.js";
import { bindDocumentViewport } from "./document-viewport.js";
import { RootErrorCapture } from "./root-errors.js";
import { DocumentStyles } from "./styles/document-styles.js";
/** Hydrate the kernel-owned loading DOM before replacing it with the application. */
function BootHandoff(props) {
    const [ready, setReady] = useState(false);
    useLayoutEffect(() => { setReady(true); }, []);
    if (ready)
        return props.app();
    return createElement('div', {
        className: props.boot.className,
        'data-dsh-boot': '',
        dangerouslySetInnerHTML: { __html: props.boot.html },
    });
}
/**
 * Mount React while preserving the framework-free boot DOM through hydration. A
 * fresh root renders synchronously, so an uncaught initial render error fails the mount.
 */
function mountApp(container, app, errors) {
    const boot = container.querySelector(':scope > [data-dsh-boot]');
    if (boot !== null) {
        return hydrateRoot(container, createElement(BootHandoff, {
            app,
            boot: { className: boot.className, html: boot.innerHTML },
        }), errors.options);
    }
    const root = createRoot(container, errors.options);
    try {
        errors.run(() => { flushSync(() => { root.render(app()); }); });
        return root;
    }
    catch (error) {
        try {
            errors.run(() => { root.unmount(); });
        }
        catch (cleanupError) {
            throw new AggregateError([error, cleanupError], 'renderer: render and root cleanup failed', { cause: error });
        }
        throw error;
    }
}
/** Owns the current application root and its document styles. */
export class UiRenderer {
    ctx;
    current;
    disposed = false;
    constructor(ctx) {
        this.ctx = ctx;
    }
    mount(container) {
        if (this.disposed)
            throw new Error('renderer: cannot mount a disposed renderer');
        if (this.current !== undefined)
            throw new Error('renderer: application is already mounted');
        const page = container.ownerDocument;
        const mounted = { styles: new DocumentStyles(page.head, this.ctx.modules), errors: new RootErrorCapture() };
        this.current = mounted;
        try {
            mounted.styles.mount();
            const Portal = createDocumentPortal(page);
            mounted.releaseDocumentProps = this.ctx.slots.provideRoot({
                props: { useDocumentPortal: () => Portal, useDocumentViewport: bindDocumentViewport(page) },
            });
            const root = mountApp(container, buildRenderApp({ ctx: this.ctx }), mounted.errors);
            if (this.current !== mounted) {
                mounted.errors.run(() => { root.unmount(); });
                throw new Error('renderer: disposed during application mount');
            }
            mounted.root = root;
        }
        catch (error) {
            try {
                this.unmount(mounted);
            }
            catch (cleanupError) {
                throw new AggregateError([error, cleanupError], 'renderer: mount and cleanup failed', { cause: error });
            }
            throw error;
        }
        return () => { this.unmount(mounted); };
    }
    /** Close the renderer and release its current root and styles. */
    dispose() {
        if (this.disposed)
            return;
        this.disposed = true;
        if (this.current !== undefined)
            this.unmount(this.current);
    }
    unmount(mounted) {
        if (this.current !== mounted || mounted.releasing)
            return;
        mounted.releasing = true;
        const failures = [];
        try {
            const root = mounted.root;
            if (root !== undefined)
                mounted.errors.run(() => { root.unmount(); });
        }
        catch (error) {
            failures.push(error);
        }
        try {
            try {
                mounted.releaseDocumentProps?.();
            }
            finally {
                mounted.styles.dispose();
            }
        }
        catch (error) {
            failures.push(error);
        }
        finally {
            this.current = undefined;
        }
        if (failures.length > 0)
            throw new AggregateError(failures, 'renderer: unmount cleanup failed');
    }
}
//# sourceMappingURL=renderer.js.map