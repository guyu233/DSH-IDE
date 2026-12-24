import type { MenuEntry } from './Menu.tsx';
/** Localized feedback and the current state of the shared list request. */
export interface MenuRetry {
    failed: boolean;
    loading: boolean;
    message: string;
    retryLabel: string;
    loadingLabel: string;
    onRetry: () => void;
}
/**
 * Keep the current choices visible during a retry and route the footer action separately from selection.
 * @param items - available choices, including any saved value.
 * @param onSelect - handles ordinary choices and owns menu dismissal.
 * @param retry - optional request state and action.
 * @returns Menu props with an inline retry spinner for at least 800 ms after a retry.
 */
export declare function useRetryMenu(items: readonly MenuEntry[], onSelect: (id: string) => void, retry?: MenuRetry): {
    items: readonly MenuEntry[];
    onSelect: (id: string) => void;
    footer?: never;
} | {
    items: readonly MenuEntry[];
    footer: {
        id: string;
        label: import("react").JSX.Element;
        disabled: boolean;
    }[];
    onSelect(key: string): void;
};
//# sourceMappingURL=useRetryMenu.d.ts.map