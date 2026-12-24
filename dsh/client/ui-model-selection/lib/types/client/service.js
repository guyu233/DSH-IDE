import { Service } from '@deepseek-ai/cordis';
import { WeakMapWithValues } from '@deepseek-ai/dsh-util-values';
import { ModelCatalogDirectory } from "./catalog.js";
import { ModelDirectory } from "./directory.js";
import { pickerGroups } from "./provider-order.js";
/** The `ctx.modelDirectories` session model-selection service. */
export class ModelDirectoryResolver extends Service {
    static inject = ['locale', 'sessions', 'remote', 'remote:session', 'remote:models', 'remote:subagents'];
    live = { directories: new WeakMapWithValues() };
    catalog;
    /**
     * @param ctx - owning root context (the service registers itself as `models`).
     */
    constructor(ctx) {
        super(ctx, 'modelDirectories');
        this.catalog = new ModelCatalogDirectory(ctx);
        void this.catalog.read();
        ctx.on('connection/reset', () => {
            this.catalog.resetGeneration();
            for (const directory of this.live.directories.values)
                directory.resetConnected();
        });
        const refresh = () => { void this.catalog.refresh(); };
        ctx.remote.$on('auxiliary-model/changed', refresh);
        ctx.remote.$on('llm/adapters-updated', refresh);
        ctx.remote.$on('llm/models-updated', refresh);
        ctx.remote.$on('settings/document-updated', refresh);
        ctx.remote.$on('credentials/record-updated', refresh);
        ctx.remote.$on('credentials/reference-updated', refresh);
    }
    /**
     * Present the same catalog choices in settings and conversation controls.
     * @param groups - The catalog snapshot being rendered.
     * @returns Localized provider groups with each model's full reasoning capabilities.
     */
    pickerGroups(groups) {
        return pickerGroups(groups, this.ctx.locale.bind('model')('provider.account'));
    }
    /** Shared provider catalog and active task declarations, independent of the current Session. */
    get catalogState() { return this.catalog.store; }
    /**
     * Read the shared catalog without starting another discovery request.
     * @returns The current result or error after any in-flight refresh settles.
     */
    readCatalog() { return this.catalog.read(); }
    /**
     * Retry discovery for model selectors and settings pages.
     * @returns Settlement once catalogState holds the latest result or failure.
     */
    refreshCatalog() { return this.catalog.refresh(); }
    /**
     * Resolve the per-session shared directory (lazy; the scope disposer
     * removes and disposes it). Unknown sessions fail loud.
     * @param sessionId - the owning session.
     * @returns the resident directory both entries share.
     */
    directoryFor(sessionId) {
        const { live } = this;
        const sessions = this.ctx.sessions;
        const actx = sessions.scope(sessionId);
        if (actx === undefined)
            throw new Error(`ui-model-selection: session "${String(sessionId)}" resolved no scope`);
        const binding = sessions.binding(sessionId);
        if (binding === undefined)
            throw new Error(`ui-model-selection: session "${String(sessionId)}" resolved no binding`);
        const existing = live.directories.get(binding);
        if (existing !== undefined)
            return existing;
        const directory = new ModelDirectory((selection) => {
            const address = sessions.subagentAddress(sessionId);
            return address === undefined
                ? this.ctx.remote.session.selectModel({ sessionId, ...selection })
                : this.ctx.remote.subagents.selectModelByUser({
                    childSessionId: sessionId, ...selection,
                });
        }, sessionId, () => sessions.subagentAddress(sessionId), this.catalog, binding.session.projections.faceOf('modelSelection'), () => binding.session.getSnapshot().blank, (name, attributes) => this.ctx.get('productAnalytics')?.track(name, attributes));
        live.directories.set(binding, directory);
        actx.effect(() => () => {
            directory.dispose();
            live.directories.delete(binding);
        }, 'ui-model-selection: session directory');
        return directory;
    }
}
//# sourceMappingURL=service.js.map