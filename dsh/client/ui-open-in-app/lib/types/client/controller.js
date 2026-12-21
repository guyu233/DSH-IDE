/** Shared directory application catalog, preference, and launch carrier for controls and menus. */
import { createSnapshotStore } from '@deepseek-ai/dsh-client-store';
import { OPEN_IN_APP_APPS_ROUTE, OPEN_IN_APP_OPEN_ROUTE, } from '@deepseek-ai/dsh-host-open-in-app/shared';
import { APP_LABEL_KEY } from "./applications.js";
/**
 * Owns the once-per-page availability read, the persisted last choice, and
 * the launch POST. Availability and choice publish through uSES-safe sources
 * so Session menus and directory controls share the same catalog and choice.
 */
export class OpenInAppController {
    fetcher;
    /** Installed app ids in host menu order; null until the host answered. */
    apps = createSnapshotStore(null);
    /** Last chosen app id, or empty before the first choice, shared across sessions and browser restarts. */
    choice = createSnapshotStore('', {
        persist: { name: 'dsh.open-in-app.choice' },
    });
    /** Current launch, shared by pointer and keyboard gestures. */
    operation = createSnapshotStore({ phase: 'idle', path: null });
    /**
     * Resolve the remembered nameable installed application, with the button's first-app fallback.
     * @returns the installed app id, or undefined while unavailable.
     */
    currentApp() {
        const apps = (this.apps.getSnapshot() ?? []).filter(id => APP_LABEL_KEY[id] !== undefined);
        const choice = this.choice.getSnapshot();
        return apps.includes(choice) ? choice : apps[0];
    }
    loading;
    /**
     * @param fetcher - HTTP carrier for the apps read and the launch POST.
     */
    constructor(fetcher = (input, init) => fetch(input, init)) {
        this.fetcher = fetcher;
    }
    /**
     * Read availability once per controller life; concurrent calls share the read.
     * A failed read publishes an empty list, which renders no button at all.
     * @returns after availability is published.
     */
    load() {
        this.loading ??= this.run();
        return this.loading;
    }
    /**
     * Remember one picked app id.
     * @param appId - catalog id from the availability list.
     */
    choose(appId) {
        if (this.operation.getSnapshot().phase !== 'busy')
            this.choice.set(appId);
    }
    /**
     * Launch one installed app on a workspace directory.
     * @param appId - catalog id from the availability list.
     * @param path - the session's absolute workspace directory.
     * Concurrent gestures are ignored until the current Host request settles.
     * @returns the acknowledged handoff, or `{ kind: 'skipped' }` while another
     * launch holds the operation, or a named failure when the Host refuses or
     * cannot be reached. Host and transport failures resolve without rejecting.
     */
    async launch(appId, path) {
        if (this.operation.getSnapshot().phase === 'busy')
            return { kind: 'skipped' };
        this.operation.set({ phase: 'busy', path });
        const body = { app: appId, path };
        try {
            const response = await this.fetcher(OPEN_IN_APP_OPEN_ROUTE, {
                method: 'POST',
                headers: { 'content-type': 'application/json' },
                body: JSON.stringify(body),
            });
            if (!response.ok)
                throw new Error(`open failed: HTTP ${String(response.status)}`);
            this.operation.set({ phase: 'idle', path });
            return { kind: 'opened' };
        }
        catch (_error) {
            // Refusal and transport failure share the same user-visible outcome.
            this.operation.set({ phase: 'error', path });
            return { kind: 'failed', failure: 'openError' };
        }
    }
    async run() {
        let apps = [];
        let payload;
        try {
            payload = await this.readAppsPayload();
        }
        catch (_appsUnavailable) {
            // An unreachable Host or an unreadable reply supplies no directory openers in menus or controls.
        }
        if (Array.isArray(payload?.apps))
            apps = payload.apps.filter(id => typeof id === 'string');
        this.apps.set(apps);
    }
    /** The Host's opener payload, or `undefined` for a non-OK reply; rejects when the Host or its reply is unreadable. */
    async readAppsPayload() {
        const response = await this.fetcher(OPEN_IN_APP_APPS_ROUTE, { headers: { accept: 'application/json' } });
        return response.ok ? await response.json() : undefined;
    }
}
//# sourceMappingURL=controller.js.map