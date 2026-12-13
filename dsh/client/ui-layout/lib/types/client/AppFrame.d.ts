import type { InjectFace, PropsLocale, PropsRenderSlots, PropsRuntime, PropsStore } from '@deepseek-ai/dsh-client-ui-slots/client';
import type { createLayoutStore } from './stores.ts';
/** Browser posture supplied by the root registration (kept for contract stability). */
export interface AppFrameInjected {
    hooks: {
        foldedLandscape: {
            getSnapshot: () => boolean;
            subscribe: (listener: () => void) => () => void;
        };
        /** Whether a plugin occupies the `sidebar` slot. */
        sidebarOccupied: {
            getSnapshot: () => boolean;
            subscribe: (listener: () => void) => () => void;
        };
    };
}
/** Full composed props: runtime, child slots, store, locale, and injected posture. */
export type AppFrameProps = PropsRuntime<'root'> & PropsRenderSlots<'sidebar' | 'main' | 'rightbar' | 'shell.bottom' | 'shell.overlay' | 'shell.leading'> & PropsStore<ReturnType<typeof createLayoutStore>> & PropsLocale<'common'> & InjectFace<AppFrameInjected>;
/** The portal frame (see module doc). */
export declare function AppFrame(props: AppFrameProps): import("react").JSX.Element;
//# sourceMappingURL=AppFrame.d.ts.map