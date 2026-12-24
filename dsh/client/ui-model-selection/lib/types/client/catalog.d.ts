/** One Host-generation model catalog shared by every Session selector. */
import type { Context as ClientContext } from '@deepseek-ai/cordis';
import type { ModelSelection } from '@deepseek-ai/dsh-api-remotes/client';
import type { ModelCatalog, ModelProviderGroup } from '@deepseek-ai/dsh-api-settings-controller/types';
import { type SnapshotStore } from '@deepseek-ai/dsh-client-store';
/** Observable lifecycle of the shared model catalog. */
export interface ModelCatalogState {
    value: ModelCatalog | null;
    status: 'idle' | 'loading' | 'ready' | 'error';
    error: string | null;
}
/** Loads at most one model catalog for the current Host generation. */
export declare class ModelCatalogDirectory {
    private readonly ctx;
    /** Current shared catalog value and load lifecycle. */
    readonly store: SnapshotStore<ModelCatalogState>;
    private readonly reasoning;
    /**
     * Read the last advertised reasoning metadata, including unavailable models.
     * @param selection - provider and model whose effort is displayed.
     * @returns reasoning metadata observed during this Host generation.
     */
    reasoningFor(selection: ModelSelection): ModelProviderGroup['models'][number]['reasoning'];
    private generation;
    private inflight;
    /** Readers follow the latest request even if an invalidation supersedes their own. */
    private pending;
    /**
     * @param ctx - the providing plugin's context, whose `remote:models`
     * namespace carries the Host-generation catalog.
     */
    constructor(ctx: ClientContext);
    /**
     * Return the current generation's catalog, sharing its one in-flight load.
     * @returns the loaded global catalog.
     */
    load(): Promise<ModelCatalog>;
    /**
     * Join the current read without retrying a failed catalog or invalidating a ready one.
     * @returns The latest settled snapshot, including any discovery error.
     */
    read(): Promise<ModelCatalogState>;
    /**
     * Retire the old request before starting a replacement.
     * @param clear - whether values from the previous Host generation must be hidden.
     */
    private invalidate;
    /**
     * Invalidate and reload the catalog after a Host-side model input changes.
     * @returns Settlement after the latest read publishes its catalog or error.
     */
    refresh(): Promise<void>;
    /** Clear Host-specific values and load the replacement Host generation. */
    resetGeneration(): void;
}
//# sourceMappingURL=catalog.d.ts.map