/** Package failure notices with collapsible diagnostics when more detail is available. */
import type { ReactNode } from 'react';
import type { ManagementError } from '@deepseek-ai/dsh-api-remotes/client';
import { type Translate } from './presentation.ts';
/**
 * Show bundle and platform restrictions directly; keep other diagnostics in a native disclosure.
 * @param props - the package's inventory error and localized copy.
 * @returns The category notice with initially collapsed details when available.
 */
export declare function PackageErrorNotice({ error, t, canUninstall }: {
    readonly error: ManagementError;
    readonly t: Translate;
    readonly canUninstall?: boolean;
}): ReactNode;
//# sourceMappingURL=PackageErrorNotice.d.ts.map