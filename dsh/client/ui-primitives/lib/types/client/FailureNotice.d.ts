/** A recoverable read failure beside the affected controls. */
import { type ReactNode } from 'react';
/**
 * Retain a failed read during a manual retry. The owner publishes loading synchronously and clears the message on success.
 * @param message - localized error, absent during loading and after recovery.
 * @param loading - whether the read is pending.
 * @param retry - starts another read.
 * @returns The notice message and action feedback, including one toast per failed retry.
 */
export declare function useRetryNotice(message: string | undefined, loading: boolean, retry: () => void): {
    message: string | undefined;
    retryBusy: boolean;
    retryFailed: boolean;
    onRetry: () => void;
};
/**
 * Show a localized message and optional retry action. Expanded diagnostics follow the summary and precede the retry action.
 * @param props - message, action, announcement priority and optional diagnostic content.
 * @returns The inline notice.
 */
export declare function FailureNotice({ message, retryLabel, retryAriaLabel, retryDisabled, retryBusy, retryFailed, onRetry, children, role, className, ...root }: {
    readonly message: string;
    readonly retryLabel?: string | undefined;
    readonly retryAriaLabel?: string;
    readonly retryDisabled?: boolean;
    /** Keep the button width and accessible name while the request is pending. */
    readonly retryBusy?: boolean | undefined;
    /** Announce a failed manual retry once, independently of the persistent notice. */
    readonly retryFailed?: boolean | undefined;
    readonly onRetry?: (() => void) | undefined;
    readonly children?: ReactNode;
    readonly role?: 'alert' | 'status';
    readonly className?: string | undefined;
} & Readonly<Record<`data-${string}`, true>>): ReactNode;
//# sourceMappingURL=FailureNotice.d.ts.map