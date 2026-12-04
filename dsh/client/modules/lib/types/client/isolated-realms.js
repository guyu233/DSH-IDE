/** Ordinary Loader rows whose activation supplies the iframe provider at cold boot. */
export const ISOLATED_REALM_PROVIDER_ROWS = [
    '@deepseek-ai/dsh-client-script-realm',
    '@deepseek-ai/dsh-client-script-realm-iframe',
];
/** Script placement lasts until the package and its dependents no longer need its code. */
export class PackageRealms {
    main;
    bindings;
    places = new Map();
    disposals = new Set();
    registry;
    closed = false;
    /**
     * @param main - Page carrier for ordinary bundles.
     * @param bindings - Globals exposed before the first iframe script.
     */
    constructor(main, bindings) {
        this.main = main;
        this.bindings = bindings;
    }
    installRealmRegistry = (registry) => {
        this.registry = registry;
        return () => {
            if (this.registry === registry)
                this.registry = undefined;
        };
    };
    /**
     * Keep a factory that arrived in another package's Main batch in the Main Realm.
     * @param id - Owning package.
     */
    registered(id) {
        if (!this.closed && !this.places.has(id))
            this.places.set(id, 'main');
    }
    /**
     * Execute the entry, a chunk, or rebuilt code in the same package environment.
     * @param row - Descriptor of the package whose script is loading.
     * @param url - Revisioned script URL.
     * @returns After execution; an unavailable iframe provider never falls back to Main.
     */
    async execute(row, url) {
        if (this.closed)
            throw new Error('client-modules: package Realms are disposed');
        const { id } = row;
        let place = this.places.get(id);
        if (place === undefined) {
            place = row.isolation.script ? 'iframe' : 'main';
            this.places.set(id, place);
        }
        if (place === 'main')
            return this.main.execute({ url });
        const frame = place === 'iframe' ? this.open(id) : place;
        const realm = await frame.ready;
        await realm.execute({ url });
    }
    open(id) {
        const controller = new AbortController();
        const { signal } = controller;
        const acquired = this.create({ id: id, signal });
        const ready = acquired.then(async (realm) => {
            signal.throwIfAborted();
            await realm.expose(this.bindings);
            signal.throwIfAborted();
            return realm;
        });
        const close = () => {
            controller.abort(new Error('client-modules: package iframe closed'));
            // A provider may return its iframe after cancellation, or exposing the bindings may fail.
            const disposal = acquired.then(realm => realm.dispose(), () => { });
            this.disposals.add(disposal);
            disposal.then(() => { this.disposals.delete(disposal); }, (error) => {
                console.error(`client-modules: could not dispose isolated Realm ${id}`, error);
            });
        };
        const frame = { ready, close };
        this.places.set(id, frame);
        ready.catch(() => {
            if (this.places.get(id) !== frame)
                return;
            this.places.set(id, 'iframe');
            close();
        });
        return frame;
    }
    async create(options) {
        const registry = this.registry;
        if (!registry)
            throw new Error(`client-modules: script isolation needs the ${ISOLATED_REALM_PROVIDER_ROWS.join(' and ')} entries, and the Realm registry is not active`);
        return await registry.create('iframe', options);
    }
    /**
     * Release a package's placement and close its iframe, if any.
     * @param id - Package evicted by the module table.
     */
    evict(id) {
        const place = this.places.get(id);
        this.places.delete(id);
        if (typeof place === 'object')
            place.close();
    }
    /**
     * Stop accepting scripts and release every package.
     * @returns After all iframe disposals settle; failures reject together.
     */
    async dispose() {
        this.closed = true;
        for (const id of this.places.keys())
            this.evict(id);
        const results = await Promise.allSettled(this.disposals);
        const failures = [];
        for (const result of results)
            if (result.status === 'rejected')
                failures.push(result.reason);
        if (failures.length)
            throw new AggregateError(failures, 'client-modules: isolated Realm disposal failed');
    }
}
//# sourceMappingURL=isolated-realms.js.map