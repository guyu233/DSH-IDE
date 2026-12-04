/** Session Controller adapter for React selector hooks and Slot scope data. */
import { Service } from '@deepseek-ai/cordis';
import { notifySubscribers } from '@deepseek-ai/dsh-client-store';
import { WeakMapWithValues } from '@deepseek-ai/dsh-util-values';
import { standardHookPropName } from '@deepseek-ai/dsh-client-ui-slots/client';
import { renderSessionArea } from "./session-provider.js";
class PendingInteractionDomain {
    precedence;
    changed;
    values = new Map();
    constructor(precedence, changed) {
        this.precedence = precedence;
        this.changed = changed;
    }
    valuesSnapshot() {
        return [...this.values.values()].map(entry => entry.interaction);
    }
    publish(interaction, delegate) {
        if (this.values.has(interaction.key)) {
            throw new Error(`ui-session: duplicate pending interaction key '${interaction.key}'`);
        }
        this.values.set(interaction.key, { interaction, delegate });
        this.changed();
        let active = true;
        return () => {
            if (!active)
                return;
            active = false;
            if (!this.values.delete(interaction.key))
                return;
            this.changed();
        };
    }
    /** Remove every pending value and return the operations that settle their owners. */
    release() {
        const delegates = [...this.values.values()].map(entry => entry.delegate);
        this.values.clear();
        return delegates;
    }
}
const BUILTIN_SOURCE = {
    hooks: ['session'],
    keyedHooks: ['projection'],
    props: ['sessionId'],
    resolve: binding => ({
        hooks: { session: binding.session },
        keyedHooks: { projection: key => binding.session.projections.faceOf(key) },
        props: { sessionId: binding.sessionId },
    }),
};
/** Session-scoped source roster and renderer adapter. */
export class UiSession extends Service {
    sessions;
    descriptors = [
        BUILTIN_SOURCE,
    ];
    bindings = new WeakMapWithValues();
    absent;
    current;
    pendingDomains = [];
    pendingSnapshot = new Map();
    pendingListeners = new Set();
    mainRetainId;
    disposeMainRetain = () => { };
    active = true;
    /**
     * Read-only view of every Session's highest-precedence pending interaction. The snapshot keeps its
     * reference until an effective request changes; a throwing listener is reported without stopping later listeners.
     */
    pendingInteractions = {
        getSnapshot: () => this.pendingSnapshot,
        subscribe: (listener) => {
            this.pendingListeners.add(listener);
            return () => { this.pendingListeners.delete(listener); };
        },
    };
    /** Renderer-facing adapter for `session` and `session-maybe` scopes. */
    adapter;
    /**
     * @param ctx - Client root context.
     * @param sessions - Controller-owned Session object layer.
     */
    constructor(ctx, sessions) {
        super(ctx, 'uiSession');
        this.sessions = sessions;
        this.absent = createBindingSource(this.materializeAbsent());
        this.current = createBindingSource(this.absent.value);
        this.adapter = {
            current: this.current,
            bindingSource: target => this.bindingSource(target),
            renderArea: renderSessionArea,
        };
        ctx.effect(() => {
            const disposeList = sessions.list.subscribe(() => { this.publishMain(); });
            this.publishMain();
            return () => {
                this.active = false;
                disposeList();
                this.disposeMainRetain();
                const records = [...this.bindings.values];
                this.bindings.clear();
                for (const record of records)
                    record.release();
            };
        }, 'ui-session: Session binding projection');
    }
    /**
     * Resolve a stable renderer source for an owned Session reference or explicit absence.
     * @param reference - active reference supplied by the Provider owner, or absence.
     * @returns the binding source, which falls back to the absent projection when its generation ends.
     * @throws when the reference does not belong to the active Controller generation.
     */
    bindingSource(reference) {
        if (!this.active)
            return this.absent;
        if (reference === undefined)
            return this.absent;
        const owner = reference.binding;
        if (this.sessions.binding(reference.sessionId) !== owner) {
            throw new Error('ui-session: Session reference is not active in this Controller');
        }
        return this.sourceFor(owner);
    }
    /**
     * Keep `callback`'s effects installed while the current Peer may call
     * `action` on one Session resource, with the semantics of
     * `ctx.remoteAccess.whenAccess`: `useSessionAccess` answers the same
     * question during render.
     * @param sessionId - the Session resource the guarded effects depend on.
     * @param action - endpoint action the guarded effects depend on.
     * @param callback - creates one disposer or an iterable of disposers.
     * @returns idempotent disposer owned by the caller's Cordis fiber.
     */
    whenAccess(sessionId, action, callback) {
        // `ctx.get` traces the service to the caller's Context, which then owns the controller.
        const access = this.ctx.get('remoteAccess');
        /* v8 ignore next -- this plugin injects remoteAccess, so the service is active while uiSession is reachable. */
        if (access === undefined)
            throw new Error('ui-session: whenAccess requires the remoteAccess service');
        return access.whenResourceAccess('session', sessionId, action, callback);
    }
    /**
     * Register one Session-scoped standard-source contribution.
     * @param descriptor - static member roster and per-binding resolver.
     * @returns disposer owned by the caller's Cordis fiber.
     */
    provide(descriptor) {
        const runtimeDescriptor = descriptor;
        const dispose = this.ctx.effect(() => {
            this.descriptors.push(runtimeDescriptor);
            try {
                this.rebuildBindings();
            }
            catch (error) {
                this.descriptors.pop();
                throw error;
            }
            return () => {
                const index = this.descriptors.indexOf(runtimeDescriptor);
                this.descriptors.splice(index, 1);
                this.rebuildBindings();
            };
        }, 'uiSession.provide()');
        return () => { void dispose(); };
    }
    /**
     * Register one pending-interaction domain and return its publication function.
     * Domain teardown first removes its visible values, then delegates and awaits
     * every still-active owner request.
     * @param precedence - deterministic cross-domain precedence; larger values win.
     * @returns a function that publishes one interaction and its teardown delegation.
     */
    registerPendingInteraction(precedence) {
        const domain = new PendingInteractionDomain(precedence, () => {
            this.publishPendingInteractions();
        });
        const runtimeDomain = domain;
        this.ctx.effect(() => {
            this.pendingDomains.push(runtimeDomain);
            this.publishPendingInteractions();
            return async () => {
                const delegates = domain.release();
                const index = this.pendingDomains.indexOf(runtimeDomain);
                this.pendingDomains.splice(index, 1);
                this.publishPendingInteractions();
                await Promise.allSettled(delegates.map(delegate => Promise.resolve().then(delegate)));
            };
        }, 'uiSession.registerPendingInteraction()');
        return (interaction, delegate) => domain.publish(interaction, delegate);
    }
    rebuildBindings() {
        const absent = this.materializeAbsent();
        const updates = [...this.bindings.values].map(record => ({
            source: record.source,
            value: this.materialize(record.owner),
        }));
        this.absent.value = absent;
        for (const { source, value } of updates)
            source.value = value;
        notifySubscribers(this.absent.listeners, '[ui-session] absent binding');
        for (const { source } of updates) {
            notifySubscribers(source.listeners, '[ui-session] Session binding');
        }
        this.publishMain();
    }
    sourceFor(owner) {
        const cached = this.bindings.get(owner);
        if (cached !== undefined)
            return cached.source;
        const record = this.createMaterializedBinding(owner);
        this.bindings.set(owner, record);
        return record.source;
    }
    publishMain() {
        if (!this.active)
            return;
        const byId = this.sessions.list.getSnapshot().byId;
        const currentId = this.current.value.key;
        const currentIsMain = currentId !== undefined
            && (this.sessions.retainInfo(currentId).getSnapshot().retainedBy.mainView ?? 0) > 0;
        const nextId = currentIsMain
            ? currentId
            : Object.values(byId).find(candidate => (candidate.retainedBy.mainView ?? 0) > 0)?.id;
        this.watchMainRetention(nextId);
        const owner = nextId === undefined ? undefined : this.sessions.binding(nextId);
        const value = owner === undefined ? this.absent.value : this.sourceFor(owner).value;
        if (this.current.value === value)
            return;
        this.current.value = value;
        notifySubscribers(this.current.listeners, '[ui-session] main binding');
    }
    watchMainRetention(sessionId) {
        if (sessionId === this.mainRetainId)
            return;
        this.disposeMainRetain();
        this.mainRetainId = sessionId;
        this.disposeMainRetain = sessionId === undefined
            ? () => { }
            : this.sessions.retainInfo(sessionId).subscribe(() => { this.publishMain(); });
    }
    publishPendingInteractions() {
        const next = new Map();
        for (const domain of this.pendingDomains) {
            for (const interaction of domain.valuesSnapshot()) {
                const precedence = domain.precedence(interaction);
                const previous = next.get(interaction.sessionId);
                if (previous === undefined || precedence >= previous.precedence) {
                    next.set(interaction.sessionId, { interaction, precedence });
                }
            }
        }
        const projected = new Map([...next].map(([sessionId, value]) => [sessionId, value.interaction]));
        if (samePendingInteractions(this.pendingSnapshot, projected))
            return;
        this.pendingSnapshot = projected;
        notifySubscribers(this.pendingListeners, '[ui-session] pending interactions');
    }
    createMaterializedBinding(owner) {
        const value = this.materialize(owner);
        this.ctx.slots.bindStoreScope(value);
        const source = createBindingSource(value);
        const releaseEffect = owner.ctx.effect(() => () => {
            if (this.bindings.get(owner) === record)
                this.bindings.delete(owner);
            source.value = this.absent.value;
            notifySubscribers(source.listeners, '[ui-session] Session binding');
            this.publishMain();
        }, `ui-session: binding ${owner.sessionId}`);
        const record = {
            owner,
            source,
            release: () => { void releaseEffect(); },
        };
        return record;
    }
    materialize(binding) {
        const hooks = {};
        const keyedHooks = {};
        const props = {};
        const finalProps = new Set();
        for (const descriptor of this.descriptors) {
            const contribution = descriptor.resolve(binding);
            validateContribution(descriptor, contribution);
            copyDeclared('hook', hooks, descriptor.hooks, contribution.hooks, finalProps);
            copyDeclared('keyed hook', keyedHooks, descriptor.keyedHooks, contribution.keyedHooks, finalProps);
            copyDeclared('prop', props, descriptor.props, contribution.props, finalProps);
        }
        const value = {
            key: binding.sessionId,
            ctx: binding.ctx,
            hooks,
            keyedHooks,
            props,
        };
        return value;
    }
    materializeAbsent() {
        const hooks = {};
        const keyedHooks = {};
        const props = {};
        const finalProps = new Set();
        for (const descriptor of this.descriptors) {
            declareAbsent('hook', hooks, descriptor.hooks, finalProps);
            declareAbsent('keyed hook', keyedHooks, descriptor.keyedHooks, finalProps);
            declareAbsent('prop', props, descriptor.props, finalProps);
        }
        return { key: undefined, hooks, keyedHooks, props };
    }
}
function createBindingSource(value) {
    const source = {
        value,
        listeners: new Set(),
        getSnapshot: () => source.value,
        subscribe: (listener) => {
            source.listeners.add(listener);
            return () => { source.listeners.delete(listener); };
        },
    };
    return source;
}
function validateContribution(descriptor, contribution) {
    rejectUndeclared('hook', descriptor.hooks, contribution.hooks);
    rejectUndeclared('keyed hook', descriptor.keyedHooks, contribution.keyedHooks);
    rejectUndeclared('prop', descriptor.props, contribution.props);
}
function rejectUndeclared(kind, declared, values) {
    for (const name of Object.keys(values ?? {})) {
        if (!(declared ?? []).includes(name)) {
            throw new Error(`uiSession.provide: undeclared ${kind} '${name}'`);
        }
    }
}
function copyDeclared(kind, target, declared, values, finalProps) {
    for (const name of declared ?? []) {
        claimStandardProp(kind, name, finalProps);
        const value = values?.[name];
        if (value === undefined)
            throw new Error(`uiSession.provide: missing ${kind} '${name}'`);
        target[name] = value;
    }
}
function declareAbsent(kind, target, declared, finalProps) {
    for (const name of declared ?? []) {
        claimStandardProp(kind, name, finalProps);
        target[name] = undefined;
    }
}
function claimStandardProp(kind, name, finalProps) {
    const propName = kind === 'prop' ? name : standardHookPropName(name);
    if (finalProps.has(propName)) {
        throw new Error(`uiSession.provide: duplicate ${kind} '${name}' at prop '${propName}'`);
    }
    finalProps.add(propName);
}
/** Required Controller, renderer, and access services. */
export const inject = ['sessions', 'slots', 'remoteAccess'];
/**
 * Install the Session root source and scoped adapter.
 * @param ctx - Client Cordis context.
 */
export function apply(ctx) {
    const service = new UiSession(ctx, ctx.sessions);
    ctx.slots.provideRoot({
        hooks: {
            sessions: ctx.sessions.list,
        },
        keyedHooks: {
            sessionRetainInfo: key => ctx.sessions.retainInfo(key),
            sessionAccess: (sessionId, action) => action === undefined
                ? undefined
                : ctx.remoteAccess.source('session', sessionId, action),
        },
    });
    ctx.slots.installScope('session', service.adapter);
    service.provide({
        keyedHooks: ['access'],
        resolve: binding => ({
            keyedHooks: { access: action => ctx.remoteAccess.source('session', binding.sessionId, action) },
        }),
    });
}
function samePendingInteractions(left, right) {
    if (left.size !== right.size)
        return false;
    for (const [sessionId, interaction] of left) {
        if (right.get(sessionId) !== interaction)
            return false;
    }
    return true;
}
//# sourceMappingURL=index.js.map