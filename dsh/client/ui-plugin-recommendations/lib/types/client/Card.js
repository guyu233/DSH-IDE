import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
/**
 * Body of an `enable_official_plugin` card: the plugin's catalog text, its details link, the user's choice and its
 * outcome, and the account connection of an enabled official connector.
 */
import { useCallback, useEffect, useId, useState, useSyncExternalStore } from 'react';
import { z } from 'zod';
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client';
import css from './Card.module.css';
const detailsSchema = z.object({ name: z.string() });
/** Recorded decision data the body reads; see `PluginData` for its meaning. */
const dataSchema = z.object({
    application: z.literal('restart-required').optional(), errorCode: z.string().optional(), pendingBuilds: z.array(z.string()).min(1).optional(),
});
/** Phases that still offer Enable and Not now; any other recorded phase is settled. */
const OPEN_PHASES = ['failed', 'unconfirmed'];
/** Refusal reasons with their own copy; any other reason reads as unavailable. */
const REASON_KEYS = ['unknown', 'unavailable', 'access-denied', 'not-live-root', 'closing'];
function reasonKey(reason) {
    return REASON_KEYS.find(key => key === reason) ?? 'unavailable';
}
/**
 * Status copy of a recorded phase; `restart-required` refines enabled, and a failed connector installation names its
 * blocked install scripts or its own recovery.
 */
function statusKey(phase, data, installable) {
    switch (phase) {
        case 'failed': return !installable ? phase : data.pendingBuilds === undefined ? 'install-failed' : 'builds-blocked';
        case 'dismissed':
        case 'already-enabled':
        case 'unconfirmed': return phase;
        case 'enabled': return data.application === 'restart-required' ? 'restart-required' : 'enabled';
        default: return undefined;
    }
}
/** Alert copy of a failed change's management error; a failed installation's status already names its recovery. */
function failureKey(data, installable) {
    if (data.errorCode === undefined)
        return undefined;
    if (data.errorCode === 'incompatible-version')
        return 'version-error';
    return installable ? undefined : 'management-error';
}
/** Copy of the primary action: an official connector installs, or allows its blocked scripts, before it is enabled. */
function primaryKey(installable, approving, pending, phase) {
    if (installable)
        return pending ? 'installing' : approving ? 'approveBuilds' : 'install';
    return pending ? 'working' : phase === undefined ? 'enable' : 'retry';
}
/** The card's primary action, running the card's current primary verb. */
function PrimaryAction({ verb, busy, loading, installable, pending, phase, run, t }) {
    const act = useCallback(() => { void run(verb); }, [run, verb]);
    return _jsx(Button, { variant: "primary", size: "sm", disabled: busy || loading, onClick: act, children: t(primaryKey(installable, verb === 'approve', pending === verb, phase)) });
}
/** The account connection of an enabled official connector whose details page holds it. */
function ConnectAction({ name, openDetails, t }) {
    const open = useCallback(() => { openDetails(name); }, [name, openDetails]);
    return _jsx(Button, { variant: "primary", size: "sm", onClick: open, children: t('connect') });
}
/**
 * Display one plugin card: its current catalog title and description, the user's choice and its outcome.
 * Until the plugin's first catalog lookup returns, a placeholder line and the disabled actions hold the final layout;
 * after each action the card looks the plugin up again and keeps its current text until the answer arrives.
 * A refused or lost lookup leaves Not now and a retry of the lookup, but not Enable. A card that names no plugin shows
 * the frame's fallback. An official connector the profile does not hold shows the title and description the Host
 * reads from the connector catalog as plain text, since it has no details page before installation, and installs and
 * enables it; a failed installation that reported blocked install scripts lists them and offers to allow them. An
 * enabled official connector offers its account connection beside the card's status, unless the card was dismissed or
 * its last decision failed.
 * @param props - card, state, actions and plugin-lifetime services.
 * @returns the card body.
 */
export function PluginCardBody({ proposal, decision, sessionId, fallback, act, catalog, describe, openDetails, resolveText, t, }) {
    const details = detailsSchema.safeParse(proposal.details);
    const name = details.success ? details.data.name : undefined;
    const subscribe = useCallback((listener) => catalog.subscribe(listener), [catalog]);
    const cached = useSyncExternalStore(subscribe, () => {
        const entries = catalog.getSnapshot();
        return name !== undefined && Object.hasOwn(entries, name) ? entries[name] : undefined;
    });
    // This card's latest lookup: undefined while loading, null when the reply was lost.
    const [lookup, setLookup] = useState();
    const [attempt, setAttempt] = useState(0);
    const [pending, setPending] = useState();
    const [error, setError] = useState();
    const descriptionId = useId();
    const phase = decision?.phase;
    useEffect(() => {
        if (name === undefined)
            return undefined;
        let current = true;
        describe(sessionId, proposal.cardId).then((value) => {
            if (!current)
                return;
            if (value?.status === 'available')
                catalog.set({ ...catalog.getSnapshot(), [name]: value });
            setLookup(value ?? null);
        }, () => { if (current)
            setLookup(null); });
        return () => { current = false; };
    }, [catalog, describe, sessionId, proposal.cardId, name, phase, attempt]);
    const run = useCallback(async (verb) => {
        setPending(verb);
        setError(undefined);
        try {
            const result = await act(verb);
            if (result === undefined)
                setError('transport');
            else if (result.status === 'refused' || result.status === 'unconfirmed')
                setError(reasonKey(result.reason));
        }
        catch {
            // The Host operation may have committed before a connection loss; retry is idempotent.
            setError('transport');
        }
        finally {
            setPending(undefined);
            // The recorded phase can stay the same while the plugin changed, as after a second failure of an installation that landed.
            setAttempt(value => value + 1);
        }
    }, [act]);
    const retryLookup = useCallback(() => {
        setLookup(undefined);
        setAttempt(value => value + 1);
    }, []);
    const dismissCard = useCallback(() => { void run('dismiss'); }, [run]);
    if (name === undefined)
        return fallback;
    // Remembered text shows at once; this card's own refusal, lost reply or missing connector still decides what it offers.
    const current = lookup === null || lookup?.status === 'refused' || lookup?.status === 'installable' ? lookup : cached ?? lookup;
    const loading = current === undefined;
    const available = current?.status === 'available' ? current : undefined;
    const uninstalled = current?.status === 'installable' ? current : undefined;
    const installable = uninstalled !== undefined;
    const parsed = dataSchema.safeParse(decision?.data ?? {});
    const data = parsed.success ? parsed.data : {};
    const settled = phase !== undefined && !OPEN_PHASES.includes(phase);
    const status = phase === undefined ? available?.enabled ? 'already-enabled' : undefined : statusKey(phase, data, installable);
    // A settled card keeps its recorded outcome; a later catalog change does not reopen or relabel it.
    const offered = !settled && available?.enabled !== true;
    const enable = offered && (available !== undefined || installable || loading);
    // The Host allows only the scripts this card's failed installation recorded.
    const builds = installable && phase === 'failed' ? data.pendingBuilds : undefined;
    const primary = builds === undefined ? 'enable' : 'approve';
    // A dismissed card stays closed even when its connector was enabled elsewhere afterwards, and a failed one keeps its
    // failure, since the account belongs to a running connector and this one did not start.
    const connect = available?.connector === true && available.enabled && phase !== 'dismissed' && phase !== 'failed';
    const lookupProblem = settled ? undefined : current === null ? 'lookup-failed' : current?.status === 'refused' ? current.reason : undefined;
    const failure = phase === 'failed' ? failureKey(data, installable) : undefined;
    const title = available === undefined ? proposal.title : resolveText(available.title);
    const busy = pending !== undefined;
    return _jsxs(_Fragment, { children: [_jsxs("header", { className: css.header, children: [_jsx("span", { children: t('heading') }), _jsx("span", { className: css.badge, children: t('official') })] }), _jsxs("div", { className: css.body, "aria-busy": loading || undefined, children: [uninstalled !== undefined ? _jsxs(_Fragment, { children: [_jsx("strong", { className: css.title, children: resolveText(uninstalled.title) }), _jsx("p", { className: css.description, children: resolveText(uninstalled.description) })] }) : _jsxs("button", { type: "button", className: css.details, onClick: () => { openDetails(name); }, "aria-label": t('detailsFor', { title }), "aria-describedby": available === undefined ? undefined : descriptionId, children: [_jsx("strong", { className: css.title, children: title }), (loading || available !== undefined) && _jsx("span", { id: descriptionId, className: css.description, children: available === undefined ? _jsx("span", { className: css.placeholder }) : resolveText(available.description) })] }), status !== undefined && !connect && _jsx("p", { role: "status", className: css.status, children: t(status) }), builds !== undefined && _jsx("ul", { className: css.builds, children: builds.map(build => _jsx("li", { children: _jsx("code", { children: build }) }, build)) }), failure !== undefined && _jsx("p", { role: "alert", className: css.status, children: t(failure) }), lookupProblem !== undefined && _jsx("p", { role: "alert", className: css.status, children: t(lookupProblem) }), offered && error !== undefined && _jsx("p", { role: "alert", className: css.status, children: t(error) }), offered && _jsxs("footer", { className: css.footer, children: [_jsx("span", { className: css.scope, children: t('scope') }), _jsxs("div", { className: css.actions, children: [lookupProblem !== undefined && _jsx(Button, { variant: "ghost", size: "sm", disabled: busy, onClick: retryLookup, children: t('retryLookup') }), _jsx(Button, { variant: "ghost", size: "sm", disabled: busy || loading, onClick: dismissCard, children: t(pending === 'dismiss' ? 'working' : 'dismiss') }), enable && _jsx(PrimaryAction, { verb: primary, busy: busy, loading: loading, installable: installable, pending: pending, phase: phase, run: run, t: t })] })] }), connect && _jsxs("footer", { className: css.footer, children: [status !== undefined && _jsx("span", { role: "status", className: css.scope, children: t(status) }), _jsx("div", { className: css.actions, children: _jsx(ConnectAction, { name: name, openDetails: openDetails, t: t }) })] })] })] });
}
//# sourceMappingURL=Card.js.map