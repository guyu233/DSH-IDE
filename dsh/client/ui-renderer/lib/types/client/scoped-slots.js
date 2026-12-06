import { jsx as _jsx, Fragment as _Fragment, jsxs as _jsxs } from "react/jsx-runtime";
/**
 * React renderer for declarative slots. Per-entry bindings enforce child
 * authorization, and entry boundaries contain registrant failures.
 */
import { Component, createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore, } from 'react';
import { SlotOwnershipError, StaleAuthorizationError, standardHookPropName, } from '@deepseek-ai/dsh-client-ui-slots/client';
import { HostContext, RootStandardProvider, ScopeBindingProvider, ScopeProvider, keyedObservableHook, maybeObservableHook, observableHook, useHost, useRootBinding, useScopeBinding, } from "./bindings.js";
import { SlotAssemblyError } from "./errors.js";
const factoryRenderCache = new WeakMap();
function boundRenderFactorySlot(caller) {
    let render = factoryRenderCache.get(caller);
    if (render !== undefined)
        return render;
    render = ((name, props, options) => (_jsx(FactoryOutlet, { name: name, inputProps: props, slots: options?.slots, fallback: options?.fallback, caller: caller })));
    factoryRenderCache.set(caller, render);
    return render;
}
/**
 * Per-entry renderSlot bindings. The binding is identity-stable per entry
 * (memoized components must not resubscribe on unrelated re-renders) and dies
 * with the entry: a retained closure calling after the entry's disposal hits
 * the in-ledger check and throws.
 */
const renderSlotCache = new WeakMap();
function boundRenderSlot(host, entry) {
    let binding = renderSlotCache.get(entry);
    if (!binding) {
        binding = (key, owner, opts) => {
            if (!host.isLive(entry)) {
                throw new StaleAuthorizationError(`renderSlot('${key}') from a disposed registration`);
            }
            // Plain-JS backstop; typed callers are narrowed to the declared keys.
            const declared = entry.children?.[key];
            if (declared === undefined) {
                throw new SlotOwnershipError(`slot '${key}' is not declared by this entry's children`);
            }
            if (declared.kind === 'chain') {
                throw new SlotOwnershipError(`slot '${key}' is declared 'chain' — use renderSlotChain`);
            }
            return _jsx(SlotOutlet, { slotKey: key, ownerProps: owner, opts: opts, declaredInline: declared.inline === true, moduleName: entry.module ?? '' });
        };
        renderSlotCache.set(entry, binding);
    }
    return binding;
}
/**
 * Per-entry renderSlotChain bindings: identity-stable per entry (same cache
 * axis as renderSlot — a per-frame dispatch must not rebuild the binding) and
 * dead with the entry. The chain-kind check is the plain-JS backstop twin of
 * the declaration check; typed callers are narrowed to chain keys.
 */
const renderSlotChainCache = new WeakMap();
function boundRenderSlotChain(host, entry) {
    let binding = renderSlotChainCache.get(entry);
    if (!binding) {
        binding = (key, owner, opts) => {
            if (!host.isLive(entry)) {
                throw new StaleAuthorizationError(`renderSlotChain('${key}') from a disposed registration`);
            }
            const declared = entry.children?.[key];
            if (declared === undefined) {
                throw new SlotOwnershipError(`slot '${key}' is not declared by this entry's children`);
            }
            if (declared.kind !== 'chain') {
                throw new SlotOwnershipError(`slot '${key}' is declared '${declared.kind}', not 'chain' — use renderSlot`);
            }
            return _jsx(SlotOutlet, { slotKey: key, ownerProps: owner, opts: opts, declaredInline: declared.inline === true, moduleName: entry.module ?? '' });
        };
        renderSlotChainCache.set(entry, binding);
    }
    return binding;
}
/**
 * By Factory, then by the Factory or caller registration that supplies the Components calling the methods.
 * `chain` records once per Factory whether it declares a chain child.
 */
const factoryChildKits = new WeakMap();
/**
 * Child-slot methods for the Components `supplier` provides to a Factory: the Factory for its own Component
 * and fallback locals, an occurrence's caller for a local it selected. The Factory's declarations authorize
 * each call; the fallback and children a call passes belong to `supplier` wherever the outlet renders.
 */
function factoryChildKit(host, definition, supplier) {
    const children = definition.children;
    if (children === undefined)
        return undefined;
    let cached = factoryChildKits.get(definition);
    if (cached === undefined) {
        cached = { chain: Object.values(children).some(spec => spec.kind === 'chain'), bySupplier: new WeakMap() };
        factoryChildKits.set(definition, cached);
    }
    let kit = cached.bySupplier.get(supplier);
    if (kit !== undefined)
        return kit;
    const moduleName = supplier.module ?? '';
    kit = {
        renderSlot: (key, owner, opts) => {
            if (!host.isFactoryLive(definition)) {
                throw new StaleAuthorizationError(`renderSlot('${key}') from a disposed Factory`);
            }
            const declared = children[key];
            if (declared === undefined)
                throw new SlotOwnershipError(`slot '${key}' is not declared by this Factory`);
            if (declared.kind === 'chain')
                throw new SlotOwnershipError(`slot '${key}' is declared 'chain' — use renderSlotChain`);
            return _jsx(SlotOutlet, { slotKey: key, ownerProps: owner, opts: opts, declaredInline: declared.inline === true, moduleName: moduleName });
        },
    };
    if (cached.chain) {
        kit.renderSlotChain = (key, owner, opts) => {
            if (!host.isFactoryLive(definition)) {
                throw new StaleAuthorizationError(`renderSlotChain('${key}') from a disposed Factory`);
            }
            const declared = children[key];
            if (declared === undefined)
                throw new SlotOwnershipError(`slot '${key}' is not declared by this Factory`);
            if (declared.kind !== 'chain') {
                throw new SlotOwnershipError(`slot '${key}' is declared '${declared.kind}', not 'chain' — use renderSlot`);
            }
            return _jsx(SlotOutlet, { slotKey: key, ownerProps: owner, opts: opts, declaredInline: declared.inline === true, moduleName: moduleName });
        };
    }
    cached.bySupplier.set(supplier, kit);
    return kit;
}
/**
 * Inject results cache: root entries per entry, session entries per
 * (entry x scope binding). WeakMap keys are entry/binding objects (both
 * identity-stable per registration/session scope), so cache lifetime rides
 * the same axes as the values it memoizes.
 */
const rootInjectCache = new WeakMap();
const sessionInjectCache = new WeakMap();
const sessionMaybeInjectCache = new WeakMap();
const EMPTY_INJECTED_PROPS = {};
function runInject(entry, binding, actions) {
    const inject = entry.inject;
    if (!inject)
        return EMPTY_INJECTED_PROPS;
    // Declaration-derived positional arguments: sessionId for session scope,
    // baked actions when a store is declared.
    const args = [];
    if (binding !== undefined)
        args.push(binding.key);
    if (actions !== undefined)
        args.push(actions);
    return bindInjectSources(inject(...args));
}
/** Bind one entry-owned inject face on its existing cache axis. */
function bindInjectSources(face) {
    const sources = face['hooks'];
    const keyedSources = face['keyedHooks'];
    if (sources === undefined && keyedSources === undefined)
        return face;
    const { hooks: _hooks, keyedHooks: _keyedHooks, ...rest } = face;
    const bound = rest;
    for (const [name, source] of Object.entries((sources ?? {}))) {
        const hookName = standardHookPropName(name);
        bound[hookName] = observableHook(source);
    }
    for (const [name, source] of Object.entries((keyedSources ?? {}))) {
        const hookName = standardHookPropName(name);
        bound[hookName] = keyedObservableHook(source);
    }
    return bound;
}
const slotInjectCache = new WeakMap();
const EMPTY_SLOT_INJECT = { props: EMPTY_INJECTED_PROPS };
/** Normalize one dispatcher-owned inject face by its stable object identity. */
function cachedSlotInject(face) {
    if (face === undefined)
        return EMPTY_SLOT_INJECT;
    let bound = slotInjectCache.get(face);
    if (bound !== undefined)
        return bound;
    const definitions = face['hooks'];
    if (definitions === undefined) {
        bound = { props: face };
        slotInjectCache.set(face, bound);
        return bound;
    }
    const { hooks: _hooks, ...rest } = face;
    const props = rest;
    let factories;
    for (const [name, definition] of Object.entries(definitions)) {
        const hookName = standardHookPropName(name);
        if (typeof definition === 'function') {
            factories ??= {};
            factories[name] = definition;
        }
        else {
            props[hookName] = observableHook(definition);
        }
    }
    bound = factories === undefined
        ? { props }
        : { props, slotHookFactories: factories };
    slotInjectCache.set(face, bound);
    return bound;
}
/** Bind deferred slot-level factories for one stable renderSlot occurrence. */
function bindSlotHookFactories(factories, standard, hookContext) {
    const hooks = {};
    for (const [name, factory] of Object.entries(factories)) {
        const hookName = standardHookPropName(name);
        hooks[hookName] = factory(standard, hookContext);
    }
    return hooks;
}
function cachedRootInject(entry, actions) {
    let props = rootInjectCache.get(entry);
    if (!props) {
        props = runInject(entry, undefined, actions);
        rootInjectCache.set(entry, props);
    }
    return props;
}
function cachedSessionInject(entry, binding, actions) {
    let perBinding = sessionInjectCache.get(entry);
    if (!perBinding) {
        perBinding = new WeakMap();
        sessionInjectCache.set(entry, perBinding);
    }
    let props = perBinding.get(binding);
    if (!props) {
        props = runInject(entry, binding, actions);
        perBinding.set(binding, props);
    }
    return props;
}
function cachedSessionMaybeInject(entry, binding, actions) {
    let perBinding = sessionMaybeInjectCache.get(entry);
    if (!perBinding) {
        perBinding = new WeakMap();
        sessionMaybeInjectCache.set(entry, perBinding);
    }
    let props = perBinding.get(binding);
    if (!props) {
        props = runInject(entry, binding, actions);
        perBinding.set(binding, props);
    }
    return props;
}
/**
 * Locale `t` seat bindings, cached per (face, namespace, revision). The
 * revision is part of the cache key ON PURPOSE: a locale switch mints a NEW
 * function reference per namespace, so `React.memo` components taking `t`
 * re-render through ordinary shallow comparison — freshness rides identity,
 * no extra invalidation channel. Within one revision the reference is stable
 * (memoized children do not churn on unrelated re-renders).
 */
const localeSeatCache = new WeakMap();
function localeSeat(face, ns) {
    let perNs = localeSeatCache.get(face);
    if (!perNs) {
        perNs = new Map();
        localeSeatCache.set(face, perNs);
    }
    const revision = face.getSnapshot().revision;
    const cached = perNs.get(ns);
    if (cached && cached.revision === revision)
        return cached.t;
    const bound = face.bind(ns);
    // Fresh wrapper per revision: bind() itself may return a stable reference.
    const t = (key, params) => bound(key, params);
    perNs.set(ns, { revision, t });
    return t;
}
const noopSubscribe = () => () => { };
const zeroRevision = () => 0;
/**
 * Per-face subscribe/getSnapshot closure pair. Cached by face identity: the
 * face is one global source shared by every outlet, and uSES resubscribes
 * whenever the subscribe reference changes — fresh closures per render would
 * churn one unsubscribe/resubscribe pair per outlet per render.
 */
const localeSubscriptionCache = new WeakMap();
function localeSubscription(face) {
    let cached = localeSubscriptionCache.get(face);
    if (!cached) {
        cached = {
            subscribe: fn => face.subscribe(fn),
            getRevision: () => face.getSnapshot().revision,
        };
        localeSubscriptionCache.set(face, cached);
    }
    return cached;
}
/**
 * Subscribe an outlet to the installed locale face's revision (0 while none
 * is installed — exactly one uSES call either way, keeping hook order
 * stable). Every outlet re-renders on a locale switch; entry bodies then
 * re-derive their `t` seat at the new revision. The face must be installed
 * before the first render that needs it — a face appearing later has no
 * notification channel to already-mounted outlets.
 */
function useLocaleRevision(face) {
    const subscription = face !== undefined ? localeSubscription(face) : undefined;
    return useSyncExternalStore(subscription?.subscribe ?? noopSubscribe, subscription?.getRevision ?? zeroRevision);
}
/**
 * Entry-identity React keys for entry boundaries. An outlet renders one
 * winner per position (single/keyed/list/hoc cell head, chain election) through
 * an error boundary; without a key, a boundary that failed on entry A would
 * survive a winner change (re-election, shadowing fallback after an
 * abdication, HMR re-registration) and keep a healthy entry B blacked out.
 * Keying by entry identity remounts the boundary fresh whenever the winner
 * changes (entries are identity-stable per registration, so the key is
 * stable while the same entry stays the winner).
 */
let nextEntryKey = 0;
const entryKeys = new WeakMap();
function entryKeyOf(entry) {
    let key = entryKeys.get(entry);
    if (key === undefined) {
        key = nextEntryKey++;
        entryKeys.set(entry, key);
    }
    return key;
}
let nextSessionGenerationKey = 0;
const sessionGenerationKeys = new WeakMap();
function sessionGenerationKeyOf(binding) {
    let key = sessionGenerationKeys.get(binding.ctx);
    if (key === undefined) {
        key = nextSessionGenerationKey++;
        sessionGenerationKeys.set(binding.ctx, key);
    }
    return key;
}
/**
 * An error thrown by the content a hoc layer wraps. Layer boundaries pass it
 * through untouched, so content failures never retire or blame a layer; the
 * hoc outlet rethrows the original error to the boundaries above it.
 */
class HocContentError extends Error {
    original;
    constructor(original) {
        super('hoc slot content failed', { cause: original });
        this.original = original;
    }
}
/** Wrap the content inside one hoc layer: its errors leave as {@link HocContentError}. */
class HocContentBoundary extends Component {
    static getDerivedStateFromError(error) {
        throw error instanceof HocContentError ? error : new HocContentError(error);
    }
    render() {
        return this.props.children;
    }
}
/** Surround a hoc slot's composed layers: content errors continue upward as their original error. */
class HocOutletBoundary extends Component {
    static getDerivedStateFromError(error) {
        throw error instanceof HocContentError ? error.original : error;
    }
    render() {
        return this.props.children;
    }
}
/**
 * Per-entry isolation: one registrant crashing (component render or inject
 * factory) must not take down siblings. Assembly errors (missing providers)
 * rethrow — a miswired shell must fail loud, not degrade into fallbacks.
 * Every catch reports through `onEntryError` (the ledger's supervision
 * seam); for shadowing kinds the report abdicates the entry, the outlet
 * re-renders onto the cell's next survivor, and this boundary's crash face
 * only shows until that re-render lands (permanently once the cell is dry —
 * the outlet then owns the crash face). A hoc layer supplies `crashed`, its
 * inner content, which replaces the crash face for the rest of this mount;
 * hoc reports do not abdicate.
 */
class SlotErrorBoundary extends Component {
    state = { failed: false };
    static getDerivedStateFromError(error) {
        if (error instanceof SlotAssemblyError || error instanceof HocContentError)
            throw error;
        return { failed: true };
    }
    componentDidCatch(error) {
        console.error(`slot entry crashed in '${this.props.slotKey}':`, error);
        this.props.onEntryError(error);
    }
    render() {
        const Anchor = this.props.anchor ?? 'div';
        if (this.state.failed) {
            return this.props.crashed === undefined ? _jsx(Anchor, { "data-plugin": "", "data-slot-error": this.props.slotKey }) : this.props.crashed;
        }
        return this.props.children;
    }
}
/** Contain one Factory occurrence without retiring the shared definition. */
/* jscpd:ignore-start */
class FactoryErrorBoundary extends Component {
    state = { failed: false };
    static getDerivedStateFromError(error) {
        if (error instanceof SlotAssemblyError)
            throw error;
        return { failed: true };
    }
    componentDidCatch(error) {
        console.error(`slot factory occurrence crashed in '${this.props.name}':`, error);
        this.props.onEntryError(error);
    }
    render() {
        const { anchor: Anchor, name, children } = this.props;
        return this.state.failed ? _jsx(Anchor, { "data-plugin": "", "data-factory-error": name }) : children;
    }
}
/* jscpd:ignore-end */
const rootStandardCache = new WeakMap();
const sessionStandardCache = new WeakMap();
const sessionMaybeStandardCache = new WeakMap();
/** Materialize one binding into stable framework Hook and plain-prop seats. */
function materializeStandardBinding(binding, optional, defaultKey) {
    const standard = { ...binding.props };
    for (const [name, source] of Object.entries(binding.hooks)) {
        if (source === undefined && !optional) {
            throw new SlotAssemblyError(`strict standard hook '${name}' has no source`);
        }
        standard[standardHookPropName(name)] = optional
            ? maybeObservableHook(source)
            : observableHook(source);
    }
    for (const [name, source] of Object.entries(binding.keyedHooks)) {
        if (source === undefined && !optional) {
            throw new SlotAssemblyError(`strict keyed standard hook '${name}' has no source resolver`);
        }
        standard[standardHookPropName(name)] = keyedObservableHook(source, defaultKey);
    }
    return standard;
}
/** Stable official-props object used by contextual Hook factories. */
function standardProps(scope, rootBinding, scopeBinding) {
    let root = rootStandardCache.get(rootBinding);
    if (root === undefined) {
        root = materializeStandardBinding(rootBinding, false);
        rootStandardCache.set(rootBinding, root);
    }
    if (scope === 'root')
        return root;
    if (scopeBinding === undefined)
        throw new SlotAssemblyError(`scope '${scope}' rendered without a standard-source binding`);
    const cache = scope === 'session' ? sessionStandardCache : sessionMaybeStandardCache;
    let perScope = cache.get(rootBinding);
    if (perScope === undefined) {
        perScope = new WeakMap();
        cache.set(rootBinding, perScope);
    }
    let standard = perScope.get(scopeBinding);
    if (standard !== undefined)
        return standard;
    standard = {
        ...materializeStandardBinding(rootBinding, false, scopeBinding.key),
        ...materializeStandardBinding(scopeBinding, scope === 'session-maybe'),
    };
    perScope.set(scopeBinding, standard);
    return standard;
}
const scopeAreaCache = new WeakMap();
/** Bind one domain-owned scope area renderer to the current scope binding. */
function scopeAreaProvider(adapter) {
    let Provider = scopeAreaCache.get(adapter);
    if (Provider !== undefined)
        return Provider;
    if (adapter.renderArea === undefined) {
        throw new SlotAssemblyError("scope 'session' adapter does not provide its area renderer");
    }
    const renderArea = adapter.renderArea.bind(adapter);
    Provider = function ScopeAreaProvider(props) {
        const inherited = useScopeBinding();
        const explicit = Object.hasOwn(props, 'session');
        const source = adapter.bindingSource(props.session);
        const resolved = useSyncExternalStore(listener => source.subscribe(listener), () => source.getSnapshot(), () => source.getSnapshot());
        const binding = explicit ? resolved : inherited;
        return (_jsx(ScopeBindingProvider, { binding: binding, children: renderArea(binding, props) }));
    };
    scopeAreaCache.set(adapter, Provider);
    return Provider;
}
/**
 * Standard-kit synthesis shared by both scope branches: the global
 * useSessions/useWorkspaces hooks, the per-session provide bundle (every
 * `hooks` source becomes a `use<Name>` selector hook — useSession is the
 * runtime's own 'session' contribution, no special case — and `props` spread
 * verbatim), the store pair when declared, the renderSlot binding when
 * children are declared, and the SessionProvider seat when the children
 * declare a session-scope slot. Hosts hand out BARE observable sources
 * (hooks never cross the host contract); every hook is bound HERE, cached
 * per source (observableHook), so spreading a fresh kit object per render
 * never churns child subscriptions.
 */
function standardKit(host, entry, scope, rootBinding, scopeBinding) {
    const standard = standardProps(scope, rootBinding, scopeBinding);
    const kit = { ...standard, renderFactorySlot: boundRenderFactorySlot(entry) };
    if (entry.locale !== undefined) {
        const face = host.locale;
        // Loud assembly failure: locale is immediately-tier infrastructure; a
        // declared namespace with no installed face is a miswired composition.
        if (face === undefined) {
            throw new SlotAssemblyError(`entry declares locale namespace '${entry.locale}' but no locale face is installed (locale plugin missing from the composition?)`);
        }
        kit['t'] = localeSeat(face, entry.locale);
    }
    const scopedStoreBinding = scopeBinding?.key === undefined
        ? undefined
        : scopeBinding;
    const store = host.storeOf(entry, scopedStoreBinding);
    if (store !== undefined) {
        // The instance IS an observable snapshot source (contract getSnapshot/
        // subscribe); the useStore hook binds here, cached per instance.
        kit['useStore'] = observableHook(store);
        kit['actions'] = store.actions;
    }
    if (entry.children !== undefined) {
        kit['renderSlot'] = boundRenderSlot(host, entry);
        // renderSlotChain rides the same declaration source: only entries whose
        // children include a chain-kind slot receive the chain dispatch seat.
        if (Object.values(entry.children).some(spec => spec.kind === 'chain')) {
            kit['renderSlotChain'] = boundRenderSlotChain(host, entry);
        }
        // The session owner supplies area semantics; the renderer only binds its
        // adapter to the current generic scope source.
        if (Object.values(entry.children).some(spec => spec.scope !== 'root')) {
            const adapter = host.scope('session');
            if (adapter === undefined) {
                throw new SlotAssemblyError("entry declares a session child without an installed 'session' scope adapter");
            }
            kit['SessionProvider'] = scopeAreaProvider(adapter);
        }
    }
    return { kit, standard, actions: store?.actions };
}
/**
 * One rendered entry: standard kit + cached entry inject + common slot inject
 * + owner props (owner wins). The shares are erased at this render boundary;
 * the registration and renderSlot seams already proved their contracts.
 */
function ContextualEntry({ slotKey, Comp, kit, standard, injected, slotInjected, ownerProps, hookContext, hasHookContext, children, }) {
    const contextual = useMemo(() => {
        if (!hasHookContext) {
            throw new SlotAssemblyError(`slot '${slotKey}' has contextual injected Hooks but no hookContext`);
        }
        return bindSlotHookFactories(slotInjected.slotHookFactories, standard, hookContext);
    }, [hasHookContext, hookContext, slotInjected.slotHookFactories, slotKey, standard]);
    return _jsx(Comp, { ...kit, ...injected, ...slotInjected.props, ...contextual, ...ownerProps, children: children });
}
function renderEntry(slotKey, Comp, kit, standard, injected, slotInjected, ownerProps, hookContext, hasHookContext, children) {
    // `children` is a hoc layer's inner content; other kinds pass undefined.
    if (slotInjected.slotHookFactories === undefined) {
        return _jsx(Comp, { ...kit, ...injected, ...slotInjected.props, ...ownerProps, children: children });
    }
    return (_jsx(ContextualEntry, { slotKey: slotKey, Comp: Comp, kit: kit, standard: standard, injected: injected, slotInjected: slotInjected, ownerProps: ownerProps, hookContext: hookContext, hasHookContext: hasHookContext, children: children }));
}
function SessionEntry({ entry, ownerProps, binding, slotKey, slotInjected, hookContext, hasHookContext, children }) {
    const host = useHost();
    const rootBinding = useRootBinding();
    const Comp = entry.component;
    const { kit, standard, actions } = standardKit(host, entry, 'session', rootBinding, binding);
    const injected = cachedSessionInject(entry, binding, actions);
    return renderEntry(slotKey, Comp, kit, standard, injected, slotInjected, ownerProps, hookContext, hasHookContext, children);
}
function SessionMaybeEntryBody({ entry, ownerProps, binding, slotKey, slotInjected, hookContext, hasHookContext, children, }) {
    const host = useHost();
    const rootBinding = useRootBinding();
    const Comp = entry.component;
    const { kit, standard, actions } = standardKit(host, entry, 'session-maybe', rootBinding, binding);
    const injected = cachedSessionMaybeInject(entry, binding, actions);
    return renderEntry(slotKey, Comp, kit, standard, injected, slotInjected, ownerProps, hookContext, hasHookContext, children);
}
/**
 * Session-maybe identity: adoption — the ONLY behavior (there is no
 * hold-identity-forever mode). An incarnation born session-less ADOPTS the
 * first session that arrives: identity holds across that one transition
 * (undefined → first id), so a blank shell's DOM survives the moment a
 * session appears. From then on the entry behaves exactly like a strict
 * session entry: switching to a DIFFERENT session remounts (component-local
 * state must not leak between sessions), and dropping back to no-session
 * remounts into a fresh blank incarnation, which will adopt again.
 * Component-local per-session state therefore clears by construction; state
 * that must SURVIVE a switch belongs in session-bound sources (machine,
 * store, hooks) — the existing layering rule, now load-bearing.
 */
function SessionMaybeEntry({ entry, ownerProps, slotKey, slotInjected, hookContext, hasHookContext, children }) {
    const binding = useScopeBinding();
    const epoch = useMaybeIncarnation(binding);
    return (_jsx(SessionMaybeEntryBody, { entry: entry, ownerProps: ownerProps, binding: binding, slotKey: slotKey, slotInjected: slotInjected, hookContext: hookContext, hasHookContext: hasHookContext, children: children }, epoch));
}
const FIRST_INCARNATION = { adopted: undefined, epoch: 0 };
function useMaybeIncarnation(binding) {
    const identity = binding.key === undefined
        ? undefined
        : binding.ctx;
    // The child key is an incarnation counter, NOT the session id: adoption
    // must keep the key constant across undefined → first id. Bookkeeping
    // lives in this stable (unkeyed) wrapper via the render-phase setState
    // form (React's sanctioned derived-state pattern: setState during render
    // of the same component re-renders once before children mount, and the
    // guard conditions make it convergent — StrictMode-safe).
    const [state, setState] = useState(FIRST_INCARNATION);
    let { adopted, epoch } = state;
    if (identity !== undefined && adopted === undefined) {
        // Adoption: same epoch — no remount.
        adopted = identity;
        setState({ adopted, epoch });
    }
    else if (adopted !== undefined && identity !== undefined && identity !== adopted) {
        // Post-adoption session switch: next incarnation, born already adopted.
        adopted = identity;
        epoch += 1;
        setState({ adopted, epoch });
    }
    else if (adopted !== undefined && identity === undefined) {
        // Back to no-session: next incarnation, born blank (adopts anew later).
        adopted = undefined;
        epoch += 1;
        setState({ adopted, epoch });
    }
    return epoch;
}
function RootEntry({ entry, ownerProps, slotKey, slotInjected, hookContext, hasHookContext, children }) {
    const host = useHost();
    const rootBinding = useRootBinding();
    const Comp = entry.component;
    const { kit, standard, actions } = standardKit(host, entry, 'root', rootBinding, undefined);
    const injected = cachedRootInject(entry, actions);
    return renderEntry(slotKey, Comp, kit, standard, injected, slotInjected, ownerProps, hookContext, hasHookContext, children);
}
const FactoryOccurrenceContext = createContext(null);
const FactoryAncestryContext = createContext(new Set());
const EMPTY_FACTORY_SELECTION = {};
function useFactorySlotRuntime(name, fallback) {
    const occurrence = useContext(FactoryOccurrenceContext);
    if (occurrence === null)
        throw new SlotAssemblyError('useFactorySlot() called outside a Factory occurrence');
    if (!occurrence.host.isFactoryLive(occurrence.definition)) {
        throw new StaleAuthorizationError(`useFactorySlot('${name}') from a disposed Factory`);
    }
    const declared = occurrence.definition.slots?.[name];
    if (declared === undefined) {
        throw new SlotOwnershipError(`local slot '${name}' is not declared by factory '${occurrence.definition.name}'`);
    }
    const selected = occurrence.selected[name];
    const Selected = selected ?? fallback;
    const usesFallback = selected === undefined;
    const { definition, host } = occurrence;
    const Anchor = declared.inline ? 'span' : 'div';
    return useMemo(function bindFactoryLocalComponent() {
        const localSlotKey = `${definition.name}:${name}`;
        return function BoundFactoryLocalComponent(localProps) {
            const current = useContext(FactoryOccurrenceContext);
            const localScopeBinding = useScopeBinding();
            const localMaybeEpoch = useMaybeIncarnation(localScopeBinding);
            if (!host.isFactoryLive(definition)) {
                throw new StaleAuthorizationError(`local slot '${name}' from a disposed Factory`);
            }
            if (current === null || current.definition !== definition) {
                throw new SlotOwnershipError(`local slot '${name}' rendered outside factory '${definition.name}'`);
            }
            if (declared.scope === 'session' && localScopeBinding.key === undefined) {
                throw new SlotAssemblyError(`strict session local slot '${name}' from factory '${definition.name}' rendered without a scope binding`);
            }
            const localOwner = usesFallback ? definition : current.caller;
            const localScopeIdentity = declared.scope === 'root'
                ? 'root'
                : declared.scope === 'session'
                    ? `session:${sessionGenerationKeyOf(localScopeBinding)}`
                    : `session-maybe:${localMaybeEpoch}`;
            const localStandard = standardProps(declared.scope, current.rootBinding, localScopeBinding);
            const localRegistrationKit = {
                ...current.registrationKit,
                // The Factory authorizes its child slots; whoever supplied this local wrote what it passes to them.
                ...factoryChildKit(host, definition, localOwner),
                renderFactorySlot: boundRenderFactorySlot(localOwner),
            };
            assertNoPropOverlap(`factory '${definition.name}' local slot '${name}'`, localRegistrationKit, localStandard);
            const provided = { ...localRegistrationKit, ...localStandard };
            assertNoPropOverlap(`factory '${definition.name}' local slot '${name}'`, provided, localProps);
            const onEntryError = useCallback((error) => {
                host.reportFactoryError(definition.name, localOwner, error);
            }, [definition.name, host, localOwner]);
            const content = (_jsx(FactoryErrorBoundary, { name: localSlotKey, anchor: Anchor, onEntryError: onEntryError, children: _jsx(Selected, { ...provided, ...localProps }) }, `${localSlotKey}:${localScopeIdentity}`));
            if (usesFallback)
                return content;
            return _jsx(Anchor, { "data-plugin": localOwner.module ?? '', "data-slot-factory-children": localSlotKey, style: ANCHOR_STYLE, children: content });
        };
    }, [Anchor, Selected, declared.scope, definition, host, name, usesFallback]);
}
function assertNoPropOverlap(owner, provided, received) {
    for (const name of Object.keys(received)) {
        if (Object.hasOwn(provided, name)) {
            throw new SlotAssemblyError(`${owner} received duplicate prop '${name}'`);
        }
    }
}
function factoryKit(host, definition, rootBinding, scopeBinding, occurrence) {
    const standard = standardProps(definition.scope, rootBinding, scopeBinding);
    const registrationKit = { renderFactorySlot: boundRenderFactorySlot(definition) };
    if (definition.locale !== undefined) {
        const face = host.locale;
        if (face === undefined) {
            throw new SlotAssemblyError(`factory declares locale namespace '${definition.locale}' but no locale face is installed`);
        }
        registrationKit['t'] = localeSeat(face, definition.locale);
    }
    const scoped = scopeBinding?.key === undefined ? undefined : scopeBinding;
    const store = host.factoryStoreOf(definition, scoped, occurrence);
    if (store !== undefined) {
        registrationKit['useStore'] = observableHook(store);
        registrationKit['actions'] = store.actions;
    }
    const childKit = factoryChildKit(host, definition, definition);
    if (childKit !== undefined) {
        registrationKit['renderSlot'] = childKit.renderSlot;
        if (childKit.renderSlotChain !== undefined)
            registrationKit['renderSlotChain'] = childKit.renderSlotChain;
    }
    if (definition.children !== undefined) {
        if (Object.values(definition.children).some(spec => spec.scope !== 'root')) {
            const sessionAdapter = host.scope('session');
            if (sessionAdapter === undefined) {
                throw new SlotAssemblyError("factory declares a session child without an installed 'session' scope adapter");
            }
            registrationKit['SessionProvider'] = scopeAreaProvider(sessionAdapter);
        }
    }
    return { kit: { ...standard, ...registrationKit }, registrationKit, actions: store?.actions };
}
function FactoryOccurrence({ definition, inputProps, selected, caller, binding, maybeEpoch }) {
    if (definition.scope === 'root') {
        return _jsx(FactoryOccurrenceBody, { definition: definition, inputProps: inputProps, selected: selected, caller: caller });
    }
    if (definition.scope === 'session') {
        if (binding.key === undefined) {
            throw new SlotAssemblyError(`strict session factory '${definition.name}' rendered without a scope binding`);
        }
        return (_jsx(FactoryOccurrenceBody, { definition: definition, inputProps: inputProps, selected: selected, caller: caller, scopeBinding: binding }, sessionGenerationKeyOf(binding)));
    }
    return (_jsx(FactoryOccurrenceBody, { definition: definition, inputProps: inputProps, selected: selected, caller: caller, scopeBinding: binding }, maybeEpoch));
}
function FactoryOccurrenceBody({ definition, inputProps, selected, caller, scopeBinding, }) {
    const host = useHost();
    const rootBinding = useRootBinding();
    const occurrence = useRef({}).current;
    const localeRevision = useLocaleRevision(host.locale);
    useEffect(() => host.retainFactoryOccurrence(definition, occurrence), [definition, host, occurrence]);
    const { kit, registrationKit, actions } = useMemo(() => factoryKit(host, definition, rootBinding, scopeBinding, occurrence), [definition, host, localeRevision, occurrence, rootBinding, scopeBinding]);
    const injected = useMemo(() => runInject(definition, scopeBinding, actions), [actions, definition, scopeBinding]);
    assertNoPropOverlap(`factory '${definition.name}' inject`, kit, injected);
    const provided = { ...kit, ...injected, useFactorySlot: useFactorySlotRuntime };
    assertNoPropOverlap(`factory '${definition.name}' occurrence`, provided, inputProps);
    const context = useMemo(() => ({
        host,
        definition,
        selected,
        registrationKit: { ...registrationKit, ...injected },
        rootBinding,
        caller,
    }), [caller, definition, host, injected, registrationKit, rootBinding, selected]);
    const Comp = definition.component;
    return (_jsx(FactoryOccurrenceContext.Provider, { value: context, children: _jsx(Comp, { ...provided, ...inputProps }) }));
}
function FactoryOutlet({ name, inputProps, slots: selected = EMPTY_FACTORY_SELECTION, fallback, caller }) {
    const host = useHost();
    const ancestors = useContext(FactoryAncestryContext);
    const binding = useScopeBinding();
    const maybeEpoch = useMaybeIncarnation(binding);
    const version = useSyncExternalStore(listener => host.subscribeFactory(name, listener), () => host.getFactoryVersion(name));
    const definition = host.factoryOf(name);
    const nextAncestors = useMemo(() => new Set(ancestors).add(name), [ancestors, name]);
    if (definition === undefined)
        return _jsx(_Fragment, { children: fallback ?? null });
    if (ancestors.has(name))
        throw new SlotOwnershipError(`recursive render of factory '${name}'`);
    for (const localName of Object.keys(selected)) {
        if (definition.slots?.[localName] === undefined) {
            throw new SlotOwnershipError(`local slot '${localName}' is not declared by factory '${name}'`);
        }
    }
    const scopeIdentity = definition.scope === 'root'
        ? 'root'
        : definition.scope === 'session'
            ? binding.key === undefined
                ? 'session:absent'
                : `session:${sessionGenerationKeyOf(binding)}`
            : `session-maybe:${maybeEpoch}`;
    const Anchor = definition.inline ? 'span' : 'div';
    return (_jsx(Anchor, { "data-plugin": definition.module ?? '', "data-slot-factory": name, style: ANCHOR_STYLE, children: _jsx(FactoryOutletBody, { name: name, definition: definition, inputProps: inputProps, selected: selected, caller: caller, binding: binding, maybeEpoch: maybeEpoch, nextAncestors: nextAncestors, anchor: Anchor }, `${name}:${version}:${scopeIdentity}`) }));
}
/** The resolved factory occurrence inside its crash boundary; its own component keeps the error callback stable. */
function FactoryOutletBody({ name, definition, inputProps, selected, caller, binding, maybeEpoch, nextAncestors, anchor }) {
    const host = useHost();
    const onEntryError = useCallback((error) => {
        host.reportFactoryError(name, definition, error);
    }, [definition, host, name]);
    return (_jsx(FactoryErrorBoundary, { name: name, anchor: anchor, onEntryError: onEntryError, children: _jsx(FactoryAncestryContext.Provider, { value: nextAncestors, children: _jsx(FactoryOccurrence, { definition: definition, inputProps: inputProps, selected: selected, caller: caller, binding: binding, maybeEpoch: maybeEpoch }) }) }));
}
function StrictSessionEntry({ slotKey, anchor, crashed, entry, ownerProps, slotInjected, hookContext, hasHookContext, onEntryError, children, }) {
    const binding = useScopeBinding();
    if (binding.key === undefined) {
        throw new SlotAssemblyError(`strict session slot '${slotKey}' rendered without a scope binding`);
    }
    const scopedBinding = binding;
    // Per-session remount rides this key; per-entry remount rides the outer
    // element's entry-identity key (the outlet's guarded() call).
    return (_jsx(SlotErrorBoundary, { slotKey: slotKey, anchor: anchor, crashed: crashed, onEntryError: onEntryError, children: _jsx(SessionEntry, { entry: entry, ownerProps: ownerProps, binding: scopedBinding, slotKey: slotKey, slotInjected: slotInjected, hookContext: hookContext, hasHookContext: hasHookContext, children: children }) }, sessionGenerationKeyOf(scopedBinding)));
}
/** The innermost step: the owner's content unchanged, with no Component of its own. */
const renderHocContent = (_owner, children) => children;
/**
 * Report one hoc layer's failure to the registry host without retiring the layer's registration.
 * @param host - registry host owning the ledger.
 * @param slotKey - the hoc slot.
 * @param entry - the layer's registration.
 * @returns the error callback for that layer's boundary.
 */
function useHocEntryError(host, slotKey, entry) {
    return useCallback((error) => {
        host.reportEntryError(slotKey, entry, error, { abdicate: false });
    }, [entry, host, slotKey]);
}
/**
 * Build one hoc layer Component. Scope, entry, and crash reporting are fixed
 * here; a render passes only the owner share and the next inner layer. A
 * crashed layer renders that inner content for the rest of that occurrence's
 * mount and stays registered, so other occurrences keep it.
 * @param host - registry host owning the ledger.
 * @param slotKey - the hoc slot.
 * @param spec - its live declaration.
 * @param entry - the layer's registration.
 * @param renderInner - renders the content inside this layer.
 * @returns the layer Component.
 */
function hocLayer(host, slotKey, spec, entry, renderInner) {
    const Anchor = spec.inline === true ? 'span' : 'div';
    const slotInjected = cachedSlotInject(spec.inject);
    const forwardChildren = (owner, children) => (_jsx(HocContentBoundary, { children: renderInner(owner, children) }));
    // A layer's failure belongs to the occurrence it rendered; retiring it would strip every other occurrence too.
    let Layer;
    switch (spec.scope) {
        case 'session':
            Layer = ({ owner, children }) => {
                const inner = forwardChildren(owner, children);
                const onEntryError = useHocEntryError(host, slotKey, entry);
                return (_jsx(StrictSessionEntry, { slotKey: slotKey, anchor: Anchor, crashed: inner, onEntryError: onEntryError, entry: entry, ownerProps: owner, slotInjected: slotInjected, hookContext: undefined, hasHookContext: false, children: inner }));
            };
            break;
        case 'session-maybe':
            Layer = ({ owner, children }) => {
                const inner = forwardChildren(owner, children);
                const onEntryError = useHocEntryError(host, slotKey, entry);
                return (_jsx(SlotErrorBoundary, { slotKey: slotKey, anchor: Anchor, crashed: inner, onEntryError: onEntryError, children: _jsx(SessionMaybeEntry, { entry: entry, ownerProps: owner, slotKey: slotKey, slotInjected: slotInjected, hookContext: undefined, hasHookContext: false, children: inner }) }));
            };
            break;
        case 'root':
            Layer = ({ owner, children }) => {
                const inner = forwardChildren(owner, children);
                const onEntryError = useHocEntryError(host, slotKey, entry);
                return (_jsx(SlotErrorBoundary, { slotKey: slotKey, anchor: Anchor, crashed: inner, onEntryError: onEntryError, children: _jsx(RootEntry, { entry: entry, ownerProps: owner, slotKey: slotKey, slotInjected: slotInjected, hookContext: undefined, hasHookContext: false, children: inner }) }));
            };
            break;
    }
    return Layer;
}
/**
 * The layers one dispatch applies: wildcard layers plus layers registered for
 * `entryKey`, an exact-key layer replacing the wildcard layer with its id.
 * Winners arrive in ledger order (priority first), so the stable sort by
 * `order` keeps priority, then registration order, within equal orders.
 * @param winners - the slot's shadowing winners.
 * @param entryKey - the dispatch key, or undefined for wildcard-only dispatch.
 * @returns the layers, lowest `order` (outermost) first.
 */
function hocLayersFor(winners, entryKey) {
    const exactIds = new Set();
    if (entryKey !== undefined) {
        for (const entry of winners)
            if (entry.options.key === entryKey)
                exactIds.add(entry.options.id);
    }
    return winners
        .filter(entry => entry.options.key === undefined ? !exactIds.has(entry.options.id) : entry.options.key === entryKey)
        .sort((a, b) => (a.options.order ?? 0) - (b.options.order ?? 0));
}
/**
 * Nest the given layers into one render function, first layer outermost.
 * Each layer adds exactly one Component; with no layer the result renders the
 * owner's content directly.
 * @param host - registry host owning the ledger.
 * @param slotKey - the hoc slot.
 * @param spec - its live declaration.
 * @param layers - the dispatch's layers, outermost first.
 * @returns the composed render function; its layer Components are the layer set's identity.
 */
function composeHocLayers(host, slotKey, spec, layers) {
    const Anchor = spec.inline ? 'span' : 'div';
    return layers.reduceRight((renderInner, entry, index) => {
        const Layer = hocLayer(host, slotKey, spec, entry, renderInner);
        return (owner, children) => {
            const body = _jsx(Layer, { owner: owner, children: children });
            return index === 0 ? body : _jsx(Anchor, { "data-plugin": entry.module ?? '', "data-slot-children": slotKey, style: ANCHOR_STYLE, children: body });
        };
    }, renderHocContent);
}
/** Outlets of one named slot and dispatch key share layer Component identities without retaining replaced specs. */
const hocChains = new WeakMap();
/**
 * Whether two layer lists hold the same entries in the same order.
 * @param a - one list.
 * @param b - the other list.
 * @returns whether they are element-wise identical.
 */
function sameLayers(a, b) {
    return a.length === b.length && a.every((entry, index) => entry === b[index]);
}
/**
 * The shared layer chain for one dispatch key: revalidated once per ledger
 * version and recomposed only when this key's ordered layers change, so a
 * registration for another key never remounts this key's content.
 * @param host - registry host owning the ledger.
 * @param slotKey - the hoc slot.
 * @param spec - its live declaration.
 * @param entryKey - the dispatch key, or undefined for wildcard-only dispatch.
 * @returns the ordered layers and their shared render function.
 */
function hocChainFor(host, slotKey, spec, entryKey) {
    let bySpec = hocChains.get(host);
    if (bySpec === undefined) {
        bySpec = new WeakMap();
        hocChains.set(host, bySpec);
    }
    let bySlot = bySpec.get(spec);
    if (bySlot === undefined) {
        bySlot = new Map();
        bySpec.set(spec, bySlot);
    }
    let chains = bySlot.get(slotKey);
    if (chains === undefined) {
        chains = new Map();
        bySlot.set(slotKey, chains);
    }
    const version = host.getVersion(slotKey);
    const cached = chains.get(entryKey);
    if (cached !== undefined && cached.version === version)
        return cached;
    const layers = hocLayersFor(host.entriesOfSlot(slotKey), entryKey);
    if (cached !== undefined && sameLayers(cached.layers, layers)) {
        cached.version = version;
        return cached;
    }
    const chain = { version, layers, render: layers.length === 0 ? renderHocContent : composeHocLayers(host, slotKey, spec, layers) };
    chains.set(entryKey, chain);
    return chain;
}
/** Hoc dispatch over the shared per-key chain; the enclosing outlet re-renders on every ledger version. */
function HocOutlet({ ownerProps, renderLayers, children }) {
    if (renderLayers === renderHocContent)
        return children;
    return _jsx(HocOutletBoundary, { children: renderLayers(ownerProps, children) });
}
/**
 * Anchor style shared by every outlet wrapper: `display:contents` keeps the
 * wrapper out of layout (grid/flex parents see the slot's own children), so
 * the anchor is purely addressable surface. Module-level constant — a stable
 * reference so the wrapper never diffs its style prop.
 */
const ANCHOR_STYLE = { display: 'contents' };
function SlotOutlet({ slotKey, ownerProps, opts, declaredInline, moduleName }) {
    const host = useHost();
    // Version tick drives entries() re-read; the host batches per microtask.
    useSyncExternalStore(fn => host.subscribe(slotKey, fn), () => host.getVersion(slotKey));
    // Locale revision tick: a locale switch re-renders every outlet, and entry
    // bodies re-derive their `t` seat at the new revision (fresh identity).
    useLocaleRevision(host.locale);
    const scopeBinding = useScopeBinding();
    const spec = host.specOf(slotKey);
    // Retained elements keep their declaration's anchor after unload, but never
    // use that declaration to dispatch entries while the live spec is absent.
    // Anchor contract: every slot render site exposes a stable
    // `[data-slot="<key>"]` wrapper — the addressable seam dynamic styles
    // target — and `display:contents` keeps it layout-neutral. The wrapper
    // rides the outlet, not the dispatch outcome: fallback, crash-face, and
    // undeclared-empty states all render inside it, so the anchor's presence
    // never flickers with registration churn.
    if (spec === undefined) {
        const Anchor = declaredInline ? 'span' : 'div';
        return _jsx(Anchor, { "data-slot": slotKey, style: ANCHOR_STYLE });
    }
    return renderOutletContent(host, slotKey, ownerProps, opts, scopeBinding, spec, moduleName);
}
/** Kind dispatch behind the outlet anchor (single/keyed/list/chain/hoc, fallbacks, crash faces). */
function renderOutletContent(host, slotKey, ownerProps, opts, scopeBinding, spec, moduleName) {
    const Anchor = spec.inline === true ? 'span' : 'div';
    const outlet = (content, rootModule) => (_jsx(Anchor, { "data-plugin": rootModule, "data-slot": slotKey, style: ANCHOR_STYLE, children: content }));
    if (spec.kind === 'chain' && opts?.fallbackOnly === true) {
        return outlet(renderChainResult(slotKey, null, opts, Anchor, moduleName), moduleName);
    }
    if (spec.scope === 'session' && scopeBinding.key === undefined) {
        throw new SlotAssemblyError(`strict session slot '${slotKey}' rendered without a scope binding`);
    }
    if (spec.kind === 'hoc') {
        const { render, layers } = hocChainFor(host, slotKey, spec, opts?.entryKey);
        const outer = layers[0];
        const children = outer === undefined ? opts?.children
            : _jsx(Anchor, { "data-plugin": moduleName, "data-slot-children": slotKey, style: ANCHOR_STYLE, children: opts?.children });
        return outlet(_jsx(HocOutlet, { ownerProps: ownerProps, renderLayers: render, children: children }), outer === undefined ? moduleName : outer.module ?? '');
    }
    const entries = host.entriesOf(slotKey);
    const slotInjected = cachedSlotInject(spec.inject);
    // The boundary must wrap the Entry ELEMENT, not live inside it: inject
    // factories and kit synthesis run in the Entry body and must land in the
    // per-entry fallback rather than escaping to the tree above.
    const guarded = (entry, key, owner = ownerProps) => (_jsx(GuardedEntry, { slotKey: slotKey, anchor: Anchor, entry: entry, owner: owner, slotInjected: slotInjected, hasHookContext: opts !== undefined && Object.hasOwn(opts, 'hookContext'), hookContext: opts?.hookContext, 
        // Shadowing kinds abdicate on crash (the cell falls to its next
        // survivor); chain reports without abdicating — election alternatives
        // resolve at select time, and retiring a crashed elected entry would
        // change the static crash face.
        abdicate: spec.kind !== 'chain', scope: spec.scope }, key));
    // A cell whose every registration abdicated keeps the crash face: the
    // shadowing collapse ran out of survivors, which is a failure state, not
    // the owner's natural-empty fallback.
    const deadCell = () => outlet(_jsx(Anchor, { "data-plugin": "", "data-slot-error": slotKey }));
    if (spec.kind === 'single') {
        const entry = host.entriesOfSlot(slotKey)[0];
        if (!entry)
            return entries.length > 0 ? deadCell() : outlet(opts?.fallback, moduleName);
        return outlet(guarded(entry, entryKeyOf(entry)), entry.module ?? '');
    }
    if (spec.kind === 'keyed') {
        const entry = host.entriesOfSlot(slotKey).find(e => e.options.key === opts?.entryKey);
        if (!entry) {
            const occupied = entries.some(e => e.options.key === opts?.entryKey);
            return occupied ? deadCell() : outlet(opts?.fallback, moduleName);
        }
        return outlet(guarded(entry, entryKeyOf(entry)), entry.module ?? '');
    }
    if (spec.kind === 'chain') {
        // Entries arrive priority-sorted from the ledger (the core orders at
        // register, ties keep registration sequence). Selectors are pure
        // functions of the owner props (register-face contract), so the routing
        // pass runs per render with zero mount side effects: the first non-null
        // election renders, decliners never mount.
        let elected = null;
        let electedModule = moduleName;
        for (const entry of entries) {
            let matched;
            try {
                // Chain entries always carry select (SlotCore register validation).
                matched = entry.select(ownerProps);
            }
            catch (error) {
                // A throwing selector is a registrant contract breach (select MUST be
                // pure and total), but it runs before the entry's SlotErrorBoundary
                // exists — uncontained it would black out the whole owner region. So
                // it degrades to a decline: the chain and the fallback stay intact,
                // and the breach is reported like a crashed entry.
                console.error(`chain selector crashed in '${slotKey}' (${entry.registrant ?? 'unknown registrant'}), treating as declined:`, error);
                continue;
            }
            if (matched !== null) {
                electedModule = entry.module ?? '';
                elected = guarded(entry, entryKeyOf(entry), { ...ownerProps, matched });
                break;
            }
        }
        return outlet(renderChainResult(slotKey, elected, opts, Anchor, moduleName), electedModule);
    }
    // list: one row per id cell — the cell's shadowing winner, or the crash
    // face once every entry of the cell abdicated (a dry cell must not
    // silently drop its row). Row sequence: registration order refined by
    // explicit order, optional id filter, as before shadowing existed.
    const winners = host.entriesOfSlot(slotKey);
    const rows = winners.map(entry => ({
        entry,
        id: entry.options.id,
        order: entry.options.order ?? 0,
    }));
    const rowIds = new Set(rows.map(row => row.id));
    for (const entry of entries) {
        if (rowIds.has(entry.options.id))
            continue;
        rowIds.add(entry.options.id);
        // Dry cells anchor their row at the cell head's declared order.
        rows.push({ entry: undefined, id: entry.options.id, order: entry.options.order ?? 0 });
    }
    let list = [...rows].sort((a, b) => a.order - b.order);
    if (opts?.only !== undefined)
        list = list.filter(item => item.id === opts.only);
    if (list.length === 0)
        return outlet(opts?.fallback, moduleName);
    // Winner rows key by entry identity (see entryKeyOf); dry-cell rows key by
    // id — the disjoint prefixes keep the two namespaces from colliding.
    return outlet(_jsx(_Fragment, { children: list.map((item, i) => item.entry !== undefined
            ? (_jsx(Anchor, { "data-plugin": item.entry.module ?? '', "data-slot-item": "", style: ANCHOR_STYLE, children: guarded(item.entry) }, `e${entryKeyOf(item.entry)}`))
            : _jsx(Anchor, { "data-plugin": "", "data-slot-error": slotKey }, `x${item.id ?? i}`)) }));
}
/** One entry element inside the crash boundary its scope requires; its own component keeps the error callback stable. */
function GuardedEntry({ slotKey, anchor, entry, owner, slotInjected, hookContext, hasHookContext, abdicate, scope }) {
    const host = useHost();
    const onEntryError = useCallback((error) => {
        host.reportEntryError(slotKey, entry, error, { abdicate });
    }, [abdicate, entry, host, slotKey]);
    if (scope === 'session') {
        return (_jsx(StrictSessionEntry, { slotKey: slotKey, anchor: anchor, entry: entry, ownerProps: owner, slotInjected: slotInjected, hookContext: hookContext, hasHookContext: hasHookContext, onEntryError: onEntryError }));
    }
    return (_jsx(SlotErrorBoundary, { slotKey: slotKey, anchor: anchor, onEntryError: onEntryError, children: scope === 'session-maybe'
            ? (_jsx(SessionMaybeEntry, { entry: entry, ownerProps: owner, slotKey: slotKey, slotInjected: slotInjected, hookContext: hookContext, hasHookContext: hasHookContext }))
            : (_jsx(RootEntry, { entry: entry, ownerProps: owner, slotKey: slotKey, slotInjected: slotInjected, hookContext: hookContext, hasHookContext: hasHookContext })) }));
}
/** Render a chain election while preserving the overlay fallback's tree position. */
function renderChainResult(slotKey, elected, opts, Anchor, moduleName) {
    if (!opts?.overlay)
        return elected ?? _jsx(_Fragment, { children: opts?.fallback ?? null });
    return (_jsxs(_Fragment, { children: [_jsx(Anchor, { "data-plugin": moduleName, "data-chain-overlay-fallback": slotKey, style: { display: elected === null ? 'contents' : 'none' }, children: opts.fallback ?? null }), elected] }));
}
/** Root outlet: the shell's single ctx-level render entry — an unregistered 'root' is a boot-order failure, never a silent blank. */
function RootOutlet({ ownerProps }) {
    const host = useHost();
    useSyncExternalStore(fn => host.subscribe('root', fn), () => host.getVersion('root'));
    useLocaleRevision(host.locale);
    const entry = host.entriesOfSlot('root')[0];
    if (!entry) {
        // Registrations exist but every one abdicated: the shadowing collapse ran
        // dry, so the crash face replaces the tree (registered-but-broken is a
        // crash, not the boot-order assembly failure below).
        if (host.entriesOf('root').length > 0)
            return _jsx("div", { "data-plugin": "", "data-slot-error": "root" });
        throw new SlotAssemblyError("renderSlot('root') before any 'root' registration (boot order)");
    }
    // Same anchor contract as SlotOutlet: 'root' is a slot like any other, and
    // display:contents keeps the wrapper out of the shell's layout.
    return (_jsx("div", { "data-plugin": entry.module ?? '', "data-slot": "root", style: ANCHOR_STYLE, children: _jsx(RootEntryOutlet, { entry: entry, ownerProps: ownerProps }, entryKeyOf(entry)) }));
}
/** The registered 'root' entry inside its crash boundary; its own component keeps the error callback stable. */
function RootEntryOutlet({ entry, ownerProps }) {
    const host = useHost();
    const onEntryError = useCallback((error) => {
        host.reportEntryError('root', entry, error, { abdicate: true });
    }, [entry, host]);
    return (_jsx(SlotErrorBoundary, { slotKey: "root", onEntryError: onEntryError, children: _jsx(RootEntry, { entry: entry, ownerProps: ownerProps, slotKey: "root", slotInjected: EMPTY_SLOT_INJECT, hookContext: undefined, hasHookContext: false }) }));
}
/**
 * Build the renderer installed into the `ui-renderer` SlotRegistry
 * (ctx.slots.install(createSlotRenderer()) at boot; the service owns the
 * install/renderSlot contract and the double-install/not-installed throws).
 * @returns the renderer.
 */
export function createSlotRenderer() {
    return {
        renderRoot(host, ownerProps) {
            return (_jsx(HostContext.Provider, { value: host, children: _jsx(RootStandardProvider, { children: _jsx(ScopeProvider, { scope: "session-maybe", children: _jsx(RootOutlet, { ownerProps: ownerProps }) }) }) }));
        },
    };
}
//# sourceMappingURL=scoped-slots.js.map