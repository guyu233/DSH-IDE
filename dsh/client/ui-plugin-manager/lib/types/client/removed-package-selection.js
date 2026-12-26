import { failedChange, isInstallPending } from './manager-store.js';
/**
 * Observe installed-package removals without treating refresh failures or upgrade intermediates as removal.
 * @param source - Host inventory snapshots.
 * @param forget - discard selections referring to removed packages.
 * @returns the subscription disposer.
 */
export function followRemovedPackages(source, forget) {
    let installed = new Set(source.getSnapshot().packages.filter(pkg => pkg.installed).map(pkg => pkg.name));
    return source.subscribe(() => {
        const state = source.getSnapshot();
        if (state.status !== 'ready' || state.busy.length > 0 || state.update?.phase === 'running'
            || state.install.phase === 'checking' || isInstallPending(state.install.phase))
            return;
        const next = new Set(state.packages.filter(pkg => pkg.installed).map(pkg => pkg.name));
        const removed = [...installed].filter(name => !next.has(name));
        installed = next;
        if (removed.length > 0)
            forget(removed);
    });
}
/**
 * Navigate to the upgraded package as soon as a registry, Git, or catalog upgrade succeeds.
 * @param source - Host manager snapshots.
 * @param openPackage - select the upgraded package on the Installed workspace.
 * @returns the subscription disposer.
 */
export function followCompletedUpgrades(source, openPackage) {
    let previous = source.getSnapshot();
    return source.subscribe(() => {
        const state = source.getSnapshot();
        const updateSucceeded = previous.update?.phase === 'running'
            && state.update?.phase === 'done'
            && state.update.result?.step === 'install'
            && !failedChange(state.update.result.result);
        const catalogInstallSucceeded = previous.install.phase !== 'done'
            && state.install.phase === 'done'
            && state.install.subject?.selection !== undefined
            && state.install.installed !== null;
        previous = state;
        if (updateSucceeded)
            openPackage(state.update.packageName);
        else if (catalogInstallSucceeded)
            openPackage(state.install.installed);
    });
}
//# sourceMappingURL=removed-package-selection.js.map