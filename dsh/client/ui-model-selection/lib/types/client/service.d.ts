import { Service } from '@deepseek-ai/cordis';
import type { Context } from '@deepseek-ai/cordis';
import type { ModelProviderGroup } from '@deepseek-ai/dsh-api-settings-controller/types';
import type { SessionId } from '@deepseek-ai/dsh-session/types';
import type { ObservableSnapshot } from '@deepseek-ai/dsh-client-store';
import { type ModelCatalogState } from './catalog.ts';
import { ModelDirectory } from './directory.ts';
declare module '@deepseek-ai/cordis' {
    interface Context {
        modelDirectories: ModelDirectoryResolver;
    }
}
/** The `ctx.modelDirectories` session model-selection service. */
export declare class ModelDirectoryResolver extends Service {
    static inject: string[];
    private readonly live;
    private readonly catalog;
    /**
     * @param ctx - owning root context (the service registers itself as `models`).
     */
    constructor(ctx: Context);
    /**
     * Present the same catalog choices in settings and conversation controls.
     * @param groups - The catalog snapshot being rendered.
     * @returns Localized provider groups with each model's full reasoning capabilities.
     */
    pickerGroups(groups: readonly ModelProviderGroup[]): readonly ModelProviderGroup[];
    /** Shared provider catalog and active task declarations, independent of the current Session. */
    get catalogState(): ObservableSnapshot<ModelCatalogState>;
    /**
     * Read the shared catalog without starting another discovery request.
     * @returns The current result or error after any in-flight refresh settles.
     */
    readCatalog(): Promise<ModelCatalogState>;
    /**
     * Retry discovery for model selectors and settings pages.
     * @returns Settlement once catalogState holds the latest result or failure.
     */
    refreshCatalog(): Promise<void>;
    /**
     * Resolve the per-session shared directory (lazy; the scope disposer
     * removes and disposes it). Unknown sessions fail loud.
     * @param sessionId - the owning session.
     * @returns the resident directory both entries share.
     */
    directoryFor(sessionId: SessionId): ModelDirectory;
}
//# sourceMappingURL=service.d.ts.map