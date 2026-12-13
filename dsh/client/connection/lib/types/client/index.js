import { ConnectionController, } from "./connection.js";
import { createWebConnectionRpc } from "./rpc.js";
import { isLoopbackHostname } from "../loopback-hostname.js";
import { resolveConnectionConfig } from "../recovery-config.js";
import { openConnectionWebSocket } from "./socket.js";
export { RpcId, transportError, } from "./api.js";
/** Required services (none — this is the wire root). */
export const inject = [];
function watchBrowserNetwork(controller) {
    const browser = globalThis.window;
    const initiallyAvailable = browser?.navigator?.onLine;
    if (browser === undefined || initiallyAvailable === undefined)
        return () => { };
    const online = () => { controller.setNetworkAvailable(true); };
    const offline = () => { controller.setNetworkAvailable(false); };
    controller.setNetworkAvailable(initiallyAvailable);
    browser.addEventListener('online', online);
    browser.addEventListener('offline', offline);
    return () => {
        browser.removeEventListener('online', online);
        browser.removeEventListener('offline', offline);
    };
}
/**
 * Install one Context-owned Connection service from explicit composition inputs.
 * @param ctx - client Cordis context.
 * @param options - interaction participation, physical carrier, reconnect timing, and page location.
 */
export function installConnection(ctx, options = {}) {
    const pageLocation = options.location;
    const transport = options.transport;
    const recovery = options.recovery ?? {};
    const interactions = options.interactions ?? (pageLocation === undefined ? 'none' : 'answer');
    const rpc = transport?.rpc ?? createWebConnectionRpc(transport?.fetch, transport?.openStream);
    let generationSource;
    let owner;
    let generationId = 0;
    let generation;
    let state;
    const generationListeners = new Set();
    const stateListeners = new Set();
    const publishGeneration = (next) => {
        if (Object.is(generation, next))
            return;
        generation = next;
        for (const listener of [...generationListeners]) {
            try {
                listener();
            }
            catch (error) {
                console.error('[connection] generation listener threw:', error);
            }
        }
    };
    const publishState = (next) => {
        if (state === next)
            return;
        state = next;
        for (const listener of [...stateListeners]) {
            try {
                listener();
            }
            catch (error) {
                console.error('[connection] state listener threw:', error);
            }
        }
    };
    const releaseOwner = (current) => {
        if (owner !== current)
            return;
        owner = undefined;
        current.stopNetworkWatch();
        current.controller.stop();
        publishGeneration(undefined);
        publishState(undefined);
    };
    const handle = {
        interactions,
        openWebSocket: path => openConnectionWebSocket(path, transport?.createWebSocket, transport?.streamBaseUrl),
        isLoopback: transport?.ownsHost === true || pageLocation === undefined || isLoopbackHostname(pageLocation.hostname),
        generation: {
            getSnapshot: () => generation,
            subscribe: (listener) => {
                generationListeners.add(listener);
                return () => { generationListeners.delete(listener); };
            },
        },
        state: {
            getSnapshot: () => state,
            subscribe: (listener) => {
                stateListeners.add(listener);
                return () => { stateListeners.delete(listener); };
            },
        },
        rpc,
        reconnect() {
            owner?.controller.reconnect();
        },
        registerGenerationSource(source) {
            if (generationSource !== undefined) {
                throw new Error('connection: a generation source is already registered');
            }
            generationSource = source;
            return () => {
                if (generationSource !== source)
                    return;
                generationSource = undefined;
                const current = owner;
                if (current?.source === source)
                    releaseOwner(current);
            };
        },
        start(sinks, config) {
            if (owner !== undefined)
                throw new Error('connection: the stream loop is already owned by another consumer');
            const source = generationSource;
            if (source === undefined)
                throw new Error('connection: no generation source is registered');
            const token = {};
            const ownsGeneration = () => owner?.token === token;
            const controller = new ConnectionController(source, {
                ...sinks,
                onConnected: (host) => {
                    const nextGeneration = { id: ++generationId, host };
                    publishGeneration(nextGeneration);
                    if (!ownsGeneration() || !Object.is(generation, nextGeneration))
                        return;
                    sinks.onConnected?.(host);
                },
                onStateChange: (state) => {
                    if (state !== 'connected') {
                        publishGeneration(undefined);
                    }
                    if (!ownsGeneration())
                        return;
                    publishState(state);
                    sinks.onStateChange?.(state);
                },
            }, { ...recovery, ...config });
            const current = {
                token, source, controller,
                stopNetworkWatch: controller.followsBrowserNetwork ? watchBrowserNetwork(controller) : () => { },
            };
            owner = current;
            controller.start();
            return {
                stop: () => { releaseOwner(current); },
            };
        },
    };
    ctx.provide('connection', handle);
    // DSH_IDE_CONNECTION_PUBLISH: IDE binds status via `__DSH_CONNECTION__` (no Cordis dig / poll).
    const g = globalThis;
    g.__DSH_CONNECTION__ = handle;
    ctx.effect(() => () => {
        if (g.__DSH_CONNECTION__ === handle) {
            delete g.__DSH_CONNECTION__;
        }
    }, 'connection: clear __DSH_CONNECTION__');
}
/**
 * Client plugin body: read the page composition and install its Connection service.
 * @param ctx - client Cordis context.
 * @param config - Host-synced recovery timing, read once here; an absent value uses the recovery defaults.
 */
export function apply(ctx, config) {
    const globals = globalThis;
    const pageLocation = typeof location === 'undefined' ? undefined : location;
    const transport = globals.__DSH_TRANSPORT__;
    // DSH_IDE_ORIGIN_FOLLOW_BROWSER_NETWORK: IDE Origin answers on loopback; do not pause on browser offline.
    const hostRecovery = config.recovery.get();
    const recovery = resolveConnectionConfig(transport === undefined
        ? hostRecovery
        : { ...hostRecovery, followBrowserNetwork: false });
    installConnection(ctx, {
        ...(transport === undefined ? {} : { transport }),
        recovery,
        ...(pageLocation === undefined ? {} : { location: pageLocation }),
    });
}
//# sourceMappingURL=index.js.map