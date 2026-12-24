/** This page's client plugin synchronization failures with a retry action. */
import { type ReactNode } from 'react';
import type { ClientEntryState } from '@deepseek-ai/dsh-client-modules/client';
import type { Translate } from './presentation.ts';
/**
 * Show client plugin synchronization failures reported by the page's module system; it is independent of the Host's bundle list.
 * @param props - the latest synchronization state, the page copy and retry callback.
 * @returns the failure notice card, or null when no entries failed.
 */
export declare function ClientSyncNotice({ sync, t, retry }: {
    readonly sync: ClientEntryState;
    readonly t: Translate;
    readonly retry: () => void;
}): ReactNode;
//# sourceMappingURL=ClientSyncNotice.d.ts.map