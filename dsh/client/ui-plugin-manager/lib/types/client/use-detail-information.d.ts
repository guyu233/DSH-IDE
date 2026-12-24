/** Switch detail metadata between the side rail and an information tab without remounting its controls. */
import { type RefObject } from 'react';
/** Responsive detail metadata layout returned by {@link useDetailInformation}. */
export interface DetailInformationState {
    readonly navigationRef: RefObject<HTMLDivElement | null>;
    readonly compact: boolean;
    readonly value: 'overview' | 'settings' | 'information';
    readonly select: (value: string) => void;
}
/**
 * Track available detail width and retain the selected content tab while viewing metadata.
 * @param section The selected overview or settings section.
 * @param onSection Select an overview or settings section.
 * @returns Navigation ref, compact layout state, effective tab, and tab selection callback.
 */
export declare function useDetailInformation(section: 'overview' | 'settings', onSection: (section: 'overview' | 'settings') => void): DetailInformationState;
//# sourceMappingURL=use-detail-information.d.ts.map