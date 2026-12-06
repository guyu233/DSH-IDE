import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { StateDot } from '@deepseek-ai/dsh-client-ui-primitives/client';
import { FailureNotice } from "./FailureNotice.js";
import css from './PluginManagerPage.module.css';
/**
 * Show what the page's module system reports; it is independent of the Host's bundle list.
 * @param props - the latest synchronization state, the page copy, and the retry.
 * @returns the status line, the failure notice, both, or nothing.
 */
export function ClientSyncNotice({ sync, t, retry }) {
    return (_jsxs(_Fragment, { children: [sync.syncing ? _jsxs("p", { className: `${css.status} ${css.statusWithDot}`, role: "status", children: [_jsx(StateDot, { state: "ongoing" }), t('clientSyncing')] }) : null, sync.failures.length === 0 ? null : (_jsx(FailureNotice, { "data-client-sync-failure": true, message: t('clientSyncFailed'), retryLabel: t('clientSyncRetry'), retryDisabled: sync.syncing, onRetry: retry, children: _jsx("ul", { className: css.failureList, children: sync.failures.map(failure => (_jsxs("li", { children: [_jsx("span", { className: css.failureName, children: failure.id }), _jsx("span", { className: css.failureMessage, children: failure.message })] }, failure.id))) }) }))] }));
}
//# sourceMappingURL=ClientSyncNotice.js.map