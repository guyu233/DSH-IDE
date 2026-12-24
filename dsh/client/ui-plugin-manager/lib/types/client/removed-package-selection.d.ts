/** Reconcile selection with confirmed Host inventory removals and completed upgrades. */
import type { HostObservable } from '@deepseek-ai/dsh-client-ui-slots/client';
import { type PluginManagerState } from './manager-store.ts';
type InstallLifecycle = Pick<PluginManagerState['install'], 'phase' | 'installed' | 'subject'>;
type Inventory = Pick<PluginManagerState, 'status' | 'busy' | 'update'> & {
    readonly install: InstallLifecycle;
    readonly packages: readonly {
        readonly name: string;
        readonly installed: boolean;
    }[];
};
type UpgradeState = Pick<PluginManagerState, 'update'> & {
    readonly install: InstallLifecycle;
};
/**
 * Observe installed-package removals without treating refresh failures or upgrade intermediates as removal.
 * @param source - Host inventory snapshots.
 * @param forget - discard selections referring to removed packages.
 * @returns the subscription disposer.
 */
export declare function followRemovedPackages(source: HostObservable<Inventory>, forget: (names: readonly string[]) => void): () => void;
/**
 * Navigate to the upgraded package as soon as a registry, Git, or catalog upgrade succeeds.
 * @param source - Host manager snapshots.
 * @param openPackage - select the upgraded package on the Installed workspace.
 * @returns the subscription disposer.
 */
export declare function followCompletedUpgrades(source: HostObservable<UpgradeState>, openPackage: (packageName: string) => void): () => void;
export {};
//# sourceMappingURL=removed-package-selection.d.ts.map