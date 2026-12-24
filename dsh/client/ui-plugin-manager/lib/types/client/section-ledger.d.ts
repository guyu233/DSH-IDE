/** Registry and aggregated observable for workspace sections contributed to the Installed Plugins sidebar. */
import type { HostObservable } from '@deepseek-ai/dsh-client-ui-slots/client';
import type { PluginSectionRegistration, PluginSectionSnapshot } from './slot-contract.ts';
/** One contributed workspace section with its current snapshot. */
export interface ContributedSection {
    readonly id: string;
    readonly snapshot: PluginSectionSnapshot;
}
/** Injected face carrying the aggregated workspace sections observable. */
export interface PluginSectionsFace {
    readonly hooks: {
        readonly sections: HostObservable<readonly ContributedSection[]>;
    };
}
/** Service interface provided as `ctx.pluginSections`. */
export interface PluginSectionRegistry {
    /**
     * Register a workspace section shown before Experimental plugins in the Installed sidebar.
     * @param registration - section id, optional display order, and reactive snapshot source.
     * @returns disposer that removes the section and releases its source subscription.
     */
    register(registration: PluginSectionRegistration): () => void;
}
/**
 * Create the section registry and its aggregated observable.
 * Individual section sources are subscribed only while at least one page listener is attached.
 * @returns the service registry and its observable snapshot source.
 */
export declare function createSectionLedger(): {
    readonly registry: PluginSectionRegistry;
    readonly source: HostObservable<readonly ContributedSection[]>;
};
//# sourceMappingURL=section-ledger.d.ts.map