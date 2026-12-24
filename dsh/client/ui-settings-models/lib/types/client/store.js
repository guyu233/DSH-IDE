/**
 * Models settings page store: one snapshot joining the configurable-provider
 * directory (`llm/listProviders` joined with `llm/listConfigurableProviders`),
 * the settings namespaces (shared settings mirror),
 * and the referenced credentials (`credentials/describe`). The host stays the
 * single fact source — every mutation writes through the wire and the page
 * re-renders from the next describe, pushed or refetched.
 */
import { createSnapshotStore } from '@deepseek-ai/dsh-client-store';
/** Row id of the pi-ai adapter, whose `providers` dict holds the pi-ai routes that the page adds and edits. */
export const PI_AI_ADAPTER_NS = 'llm-pi-ai';
/**
 * Path of a route's profile in the pi-ai adapter's own form. Any route key
 * walks a dict schema to the same profile node, so the path names one that
 * cannot collide with a configured route.
 */
export const PI_AI_PROFILE_PATH = ['providers', '\u0000probe'];
/** Field names of an object form node, in a fixed order. */
function fieldsOf(node) {
    return Object.keys(node?.dict ?? {}).toSorted().join('\n');
}
/**
 * The namespace of the adapter that serves the routes of one settings
 * namespace: it selects the editor layout, keys the provider-card extension
 * seat, and is the namespace model discovery answers under. A namespace whose
 * whole form is the pi-ai adapter's profile form is a pi-ai provider row, a
 * plugin row beside the adapter's; every other route is configured in its
 * adapter's own row.
 * @param namespace - the view of the namespace that holds a route's profile.
 * @param piAi - the pi-ai adapter's namespace view, when it is mounted.
 * @param schema - settings schema operations.
 * @returns the serving adapter's namespace.
 */
export function adapterNsOf(namespace, piAi, schema) {
    if (piAi === undefined || namespace.ns === piAi.ns)
        return namespace.ns;
    const profile = fieldsOf(schema.nodeAtPath(schema.rehydrate(piAi.schema), PI_AI_PROFILE_PATH));
    return profile.length > 0 && fieldsOf(schema.rehydrate(namespace.schema)) === profile ? piAi.ns : namespace.ns;
}
/**
 * Join declared configurable providers with the currently registered routes.
 * @param registered - live provider routes in registration order.
 * @param directory - declared configurable providers in declaration order.
 * @returns account and official routes first, then other routes in their original order.
 */
export function joinProviderDirectory(registered, directory) {
    const active = new Set(registered.map(provider => provider.id));
    const declared = new Set(directory.map(entry => entry.provider));
    const rows = directory.map(entry => ({
        provider: entry.provider,
        displayName: entry.displayName,
        settingsNs: entry.settingsNs,
        settingsPath: [...entry.settingsPath],
        active: active.has(entry.provider),
        ...entry.declared === undefined ? {} : { declared: entry.declared },
        ...entry.defaultBaseURL === undefined ? {} : { defaultBaseURL: entry.defaultBaseURL },
        ...entry.baseURLEnv === undefined ? {} : { baseURLEnv: entry.baseURLEnv },
        ...entry.nativeAuth === undefined ? {} : { nativeAuth: entry.nativeAuth },
        ...entry.error === undefined ? {} : { error: entry.error },
    }));
    for (const provider of registered) {
        if (declared.has(provider.id))
            continue;
        rows.push({
            provider: provider.id,
            displayName: provider.name,
            settingsNs: '',
            settingsPath: [],
            active: true,
        });
    }
    return rows.toSorted((left, right) => (left.provider === 'deepseek-account' ? 0 : left.provider === 'deepseek-official' ? 1 : 2)
        - (right.provider === 'deepseek-account' ? 0 : right.provider === 'deepseek-official' ? 1 : 2));
}
/** Shared preference namespace used on both the Models and Plugins pages. */
export const AUXILIARY_NS = 'auxiliary-model';
/**
 * Derive the conventional credential reference for a provider route: the v1
 * page never asks for an environment-variable name, so a typed key stores
 * under this derived reference and the profile records it as `apiKeyEnv`.
 * @param provider - provider route id (e.g. `anthropic`, `minimax-cn`).
 * @returns the derived reference name (e.g. `MINIMAX_CN_API_KEY`).
 */
export function deriveKeyRef(provider) {
    return `${provider.toUpperCase().replace(/[^A-Z0-9]+/g, '_')}_API_KEY`;
}
/**
 * The wire protocols a hand-declared route may name, read out of the owning
 * namespace's own schema. This stays a schema read rather than a wire field so
 * the choices the page offers cannot drift from the ones the adapter accepts:
 * both come from the same `Config`.
 * @param namespace - the namespace view whose schema declares the profile fields.
 * @param path - path from the namespace's root to the profile.
 * @param schema - settings schema operations.
 * @returns the protocol identifiers, or an empty list when the schema has none.
 */
export function protocolChoices(namespace, path, schema) {
    if (namespace === undefined)
        return [];
    const node = schema.nodeAtPath(schema.rehydrate(namespace.schema), [...path, 'api']);
    const list = node;
    if (list?.type !== 'union' || list.list === undefined)
        return [];
    return list.list.map(entry => entry.value).filter((value) => typeof value === 'string');
}
/**
 * The reasoning levels a pi-ai route's models may declare, read out of
 * the owning namespace's own schema for the same reason as
 * {@link protocolChoices}: the levels the page offers and the keys the
 * adapter accepts in `reasoningEfforts` come from the same `Config`.
 * @param namespace - the namespace view whose schema declares the profile fields.
 * @param path - path from the namespace's root to the profile.
 * @param schema - settings schema operations.
 * @returns the levels in the schema's escalation order, or an empty list when the schema has none.
 */
export function reasoningLevelChoices(namespace, path, schema) {
    if (namespace === undefined)
        return [];
    const node = schema.nodeAtPath(schema.rehydrate(namespace.schema), [...path, 'models', '0', 'reasoningEfforts']);
    // `false | { [level]: value }`: the dict branch's key schema lists the levels.
    const branches = node?.list ?? [];
    const keys = branches.find(branch => branch.type === 'dict')?.sKey;
    return (keys?.list ?? []).map(entry => entry.value).filter((value) => typeof value === 'string');
}
/** The credential reference a resolved profile names (its `apiKeyEnv` field). */
function apiKeyEnvOf(namespace, path, schema) {
    if (namespace === undefined)
        return undefined;
    const profile = schema.getPath(namespace.value, path);
    if (typeof profile !== 'object' || profile === null)
        return undefined;
    const ref = profile.apiKeyEnv;
    return typeof ref === 'string' && ref.length > 0 ? ref : undefined;
}
/** The models settings page controller (one per settings surface). */
export class ModelsSettingsStore {
    ctx;
    schema;
    describeFace;
    /** The snapshot the section renders from (uSES-safe store). */
    store = createSnapshotStore({
        status: 'idle', error: null, credentialError: null, writable: false, rows: [], namespaces: new Map(),
    });
    /** Latest load wins; an older response never overwrites a newer one. */
    generation = 0;
    /** Callers follow the current refresh's outcome, including callers whose read was superseded. */
    pendingLoads = new Set();
    /**
     * @param ctx - the page plugin's context, whose `remote:llm` and
     * `remote:credentials` namespaces carry the directory and credential reads.
     * @param schema - settings-owned schema and immutable path operations.
     * @param describeFace - the shared mirror's describe face (namespace views and writability).
     */
    constructor(ctx, schema, describeFace) {
        this.ctx = ctx;
        this.schema = schema;
        this.describeFace = describeFace;
    }
    /**
     * Apply the installed chat picker’s ordering and localized provider names.
     * @param groups - Catalog groups from the current snapshot.
     * @returns Shared picker choices, or the Host groups in profiles without the picker plugin.
     */
    pickerGroups(groups) {
        return this.ctx.get('modelDirectories')?.pickerGroups(groups) ?? groups;
    }
    /**
     * Resolve a plugin's label in the current UI language.
     * @param label - Localized name from the declaration.
     * @returns Name for the current locale.
     */
    slotLabel(label) {
        return this.ctx.locale.resolveText(label);
    }
    /**
     * Fold a confirmed change only while the mirrored namespace still has the edited revision.
     * @param previous - Snapshot used for the revision check.
     * @param saved - Host response to the write.
     */
    acceptWrite(previous, saved) {
        const current = this.describeFace.getSnapshot().view?.namespaces.find(row => row.ns === previous.ns);
        if (current?.revision === previous.revision)
            this.describeFace.acceptView(saved);
        if (previous.ns === AUXILIARY_NS)
            this.updateAuxiliary(this.store.getSnapshot().auxiliary);
    }
    /**
     * Revalidate settings and model discovery together for both settings pages.
     * @returns The refresh failure, or null after both reads succeed.
     */
    async reloadAuxiliary() {
        const [, result] = await Promise.all([this.describeFace.ensure({ refresh: true }), this.readCatalog(true)]);
        if (this.describeFace.getSnapshot().error !== null) {
            const error = this.ctx.locale.bind('settings.models')('auxiliarySettingsFailed');
            this.store.update((s) => { if (s.auxiliary)
                s.auxiliary = { error }; });
            return error;
        }
        this.updateAuxiliary(result);
        return 'error' in result ? result.error : null;
    }
    async readCatalog(refresh = false) {
        const directory = this.ctx.get('modelDirectories');
        if (directory) {
            if (refresh)
                await directory.refreshCatalog();
            const snapshot = await directory.readCatalog();
            if (snapshot.status === 'ready' && snapshot.value !== null)
                return { catalog: snapshot.value };
            return { error: this.ctx.locale.bind('settings.models')('loadFailed') };
        }
        const response = await this.ctx.remote.models.catalog();
        if (!response.ok)
            return { error: response.error.message };
        return { catalog: response.value };
    }
    /** Keep the provider join intact when only the auxiliary preferences change. */
    updateAuxiliary(result) {
        const state = this.store.getSnapshot();
        if (state.status === 'idle')
            return;
        this.store.update((s) => { this.publishNamespaces(s, new Map(state.namespaces), result); });
    }
    /** A write may have advanced the mirror while the page was waiting for credentials. */
    publishNamespaces(state, namespaces, result) {
        const { view } = this.describeFace.getSnapshot();
        const namespace = view?.namespaces.find(row => row.ns === AUXILIARY_NS);
        if (view)
            state.writable = view.writable;
        if (namespace)
            namespaces.set(AUXILIARY_NS, namespace);
        else
            namespaces.delete(AUXILIARY_NS);
        state.namespaces = namespaces;
        if (!namespace || !result)
            delete state.auxiliary;
        else if ('error' in result)
            state.auxiliary = result;
        else if (result.catalog.auxiliarySlots === undefined)
            delete state.auxiliary;
        else
            state.auxiliary = { namespace, catalog: result.catalog };
    }
    /**
     * Refresh the whole page snapshot: the provider directory and the mirror's
     * settings answer in parallel, then one batched credential describe over
     * every referenced ref. Provider failure or absence of an initial settings
     * answer keeps the last good rows and surfaces an error; a failed settings
     * refresh reuses the mirror's held view. Concurrent callers resolve only
     * after the current refresh publishes its ready or error snapshot.
     * @returns resolution after the current snapshot is published.
     * @throws the current read's unexpected rejection; superseded rejections are ignored.
     */
    load() {
        const pending = Promise.withResolvers();
        this.pendingLoads.add(pending);
        const generation = ++this.generation;
        void this.read(generation).then(() => { this.settleLoads(generation, (load) => { load.resolve(); }); }, (error) => { this.settleLoads(generation, (load) => { load.reject(error); }); });
        return pending.promise;
    }
    /** Publish one joined answer; stale answers leave the current refresh in charge. */
    async read(generation) {
        this.store.update((s) => { s.status = 'loading'; s.error = null; });
        const [registered, declared] = await Promise.all([
            this.ctx.remote.llm.listProviders(),
            this.ctx.remote.llm.listConfigurableProviders(),
            this.describeFace.ensure(),
        ]);
        if (generation !== this.generation)
            return;
        if (!registered.ok) {
            this.failLoad(registered.error.message);
            return;
        }
        if (!declared.ok) {
            this.failLoad(declared.error.message);
            return;
        }
        const mirrored = this.describeFace.getSnapshot();
        if (mirrored.view === undefined) {
            /* v8 ignore next -- SettingsDescribeFace.ensure settles with a view or the read's error */
            if (mirrored.error === null)
                throw new Error('settings describe settled with neither a view nor an error');
            this.failLoad(mirrored.error);
            return;
        }
        const providers = joinProviderDirectory(registered.value, declared.value);
        const views = mirrored.view.namespaces;
        const namespaces = new Map(views.map(view => [view.ns, view]));
        const rows = providers.map((entry) => {
            const namespace = namespaces.get(entry.settingsNs);
            const configured = namespace !== undefined
                && (entry.settingsPath.length === 0 || this.schema.getPath(namespace.value, entry.settingsPath) !== undefined);
            const removable = namespace !== undefined
                && entry.settingsPath.length > 0
                && this.schema.hasPath(namespace.user, entry.settingsPath)
                && !this.schema.hasPath(namespace.base, entry.settingsPath);
            return {
                entry,
                configured,
                removable,
                adapterNs: namespace === undefined ? entry.settingsNs : adapterNsOf(namespace, namespaces.get(PI_AI_ADAPTER_NS), this.schema),
                apiKeyEnv: entry.provider === 'deepseek-account' ? undefined : apiKeyEnvOf(namespace, entry.settingsPath, this.schema),
                credential: undefined,
            };
        });
        const refs = [...new Set(rows.filter(row => row.entry.provider !== 'deepseek-account').flatMap(row => row.apiKeyEnv === undefined ? [deriveKeyRef(row.entry.provider), ...row.entry.nativeAuth?.env ?? []] : [row.apiKeyEnv]))];
        const credentials = {};
        let credentialError = null;
        // credentials.describe accepts at most 64 references per request.
        for (let index = 0; index < refs.length; index += 64) {
            const response = await this.ctx.remote.credentials.describe(refs.slice(index, index + 64));
            // Credential state is an enrichment for the Models page: a failure
            // degrades the badge instead of failing the load. The onboarding
            // projection below retains the failure distinction.
            if (response.ok)
                Object.assign(credentials, response.value);
            else {
                credentialError = response.error.message;
                break;
            }
        }
        if (generation !== this.generation)
            return;
        let result;
        if (namespaces.has(AUXILIARY_NS) || rows.some(row => row.entry.provider === 'deepseek-account')) {
            result = await this.readCatalog();
            if (generation !== this.generation)
                return;
            for (const row of rows) {
                if (row.entry.provider === 'deepseek-account')
                    row.accountAvailable = 'catalog' in result
                        && result.catalog.groups.some(group => group.id === 'deepseek-account' && group.models.length > 0);
            }
        }
        this.store.update((s) => {
            s.status = 'ready';
            s.error = null;
            s.credentialError = credentialError;
            s.rows = rows.filter(row => row.entry.provider !== 'deepseek-account' || row.accountAvailable === true).map((row) => {
                if (row.entry.provider === 'deepseek-account')
                    return row;
                const named = row.apiKeyEnv === undefined ? undefined : credentials[row.apiKeyEnv];
                const derived = row.apiKeyEnv !== undefined ? undefined : credentials[deriveKeyRef(row.entry.provider)];
                return {
                    ...row,
                    ...named === undefined ? {} : { credential: named },
                    ...derived === undefined ? {} : { derivedCredential: derived },
                    ...credentialError === null ? { credentialChecks: Object.fromEntries((row.apiKeyEnv === undefined ? row.entry.nativeAuth?.env ?? [] : [row.apiKeyEnv])
                            .flatMap((ref) => {
                            const info = credentials[ref];
                            return info === undefined ? [] : [[ref, info]];
                        })) } : {},
                };
            });
            this.publishNamespaces(s, namespaces, result);
        });
    }
    /** Settle callers only while this read still owns the current refresh. */
    settleLoads(generation, settle) {
        if (generation !== this.generation)
            return;
        const pending = [...this.pendingLoads];
        this.pendingLoads.clear();
        for (const load of pending)
            settle(load);
    }
    /** Publish the current joined read's failure text. */
    failLoad(message) {
        this.store.update((s) => {
            s.status = 'error';
            s.error = message;
        });
    }
}
/**
 * Whether a joined row can serve model requests as it stands: the route is
 * registered with the adapter registry, and whatever credential its resolved
 * profile names is stored. A profile naming no reference authenticates through
 * the provider's own path (the Bedrock chain, Vertex ADC, a gateway that needs
 * nothing), as does a live route with no settings address at all, so neither
 * owes this page a key.
 * @param row - one joined provider row.
 * @returns whether the user already has this provider to talk to.
 */
export function providerUsable(row) {
    if (!row.entry.active)
        return false;
    if (row.entry.provider === 'deepseek-account')
        return row.accountAvailable === true;
    if (row.apiKeyEnv === undefined)
        return true;
    return row.credential?.configured === true;
}
/**
 * Project first-run readiness from the provider/settings/credential join used
 * by the Models page. The step exists to leave the user with a model to talk
 * to, so ANY usable provider ends it; only when none exists does the official
 * DeepSeek route — the one route the prompt can offer a key field for — decide
 * whether prompting can help. A missing official configurable-provider
 * declaration means the adapter is not repairable by navigating to Models.
 * @param state - current shared Models join snapshot.
 * @returns the onboarding state without reading a parallel fact source.
 */
export function onboardingReadiness(state) {
    if ((state.status === 'idle' || state.status === 'loading') && state.rows.length === 0) {
        return { kind: 'loading' };
    }
    if (state.status === 'error') {
        return {
            kind: 'unavailable',
            reason: 'load-failed',
        };
    }
    if (state.rows.some(providerUsable))
        return { kind: 'provider-ready' };
    const row = state.rows.find(candidate => candidate.entry.provider === 'deepseek-official'
        && candidate.entry.settingsNs === 'llm-deepseek'
        && candidate.entry.settingsPath.length === 0);
    if (row === undefined)
        return { kind: 'adapter-absent' };
    if (!row.entry.active) {
        return {
            kind: 'unavailable',
            reason: 'provider-inactive',
        };
    }
    // Past the usable gate an active route names a reference it has no stored
    // credential for, so the remaining questions are all about that credential.
    if (state.credentialError !== null || row.credential === undefined) {
        return {
            kind: 'unavailable',
            reason: 'credentials-unavailable',
        };
    }
    if (!state.writable) {
        return {
            kind: 'unavailable',
            reason: 'settings-read-only',
        };
    }
    if (!row.credential.writable) {
        return {
            kind: 'unavailable',
            reason: 'credential-read-only',
        };
    }
    return { kind: 'credential-missing' };
}
//# sourceMappingURL=store.js.map