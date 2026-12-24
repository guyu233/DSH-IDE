import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/** This page's client plugin synchronization failures with a retry action. */
import { useState } from 'react';
import { FailureNotice, useRetryNotice } from '@deepseek-ai/dsh-client-ui-primitives/client';
import css from './PluginManagerPage.module.css';
/**
 * Show client plugin synchronization failures reported by the page's module system; it is independent of the Host's bundle list.
 * @param props - the latest synchronization state, the page copy and retry callback.
 * @returns the failure notice card, or null when no entries failed.
 */
export function ClientSyncNotice({ sync, t, retry }) {
    // Reconciliation clears the failures while the request is in flight. Keep the last result visible until it settles.
    const [settled, setSettled] = useState(sync.failures);
    if (!sync.syncing && settled !== sync.failures)
        setSettled(sync.failures);
    const failures = sync.syncing && sync.failures.length === 0 ? settled : sync.failures;
    const { message, ...feedback } = useRetryNotice(failures.length ? t('clientSyncSummary') : undefined, sync.syncing, retry);
    if (message === undefined)
        return null;
    return (_jsxs(FailureNotice, { className: css.readError, "data-client-sync-failure": true, message: message, retryLabel: t('retry'), retryAriaLabel: t('clientSyncRetry'), ...feedback, children: [t('clientSyncFailed'), _jsx("ul", { className: css.failureList, children: failures.map(failure => (_jsxs("li", { children: [_jsx("span", { children: failure.id }), _jsx("span", { children: failure.message })] }, failure.id))) })] }));
}
//# sourceMappingURL=ClientSyncNotice.js.map