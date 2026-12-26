/** One Sidebar view's Session reference, retained bodies and committed mount lifetime. */
import type { ISessions, SessionReference } from '@deepseek-ai/dsh-api-session-controller/client';
import type { SessionId } from '@deepseek-ai/dsh-session/types';
import type { TabId } from '@deepseek-ai/dsh-client-ui-dockkit/client';
import type { TabOccurrence } from './tab-domain.ts';
import type { SidebarRightTabRegistry } from './tab-registry.ts';
/** A hidden body requested by navigation before React registers its mount. */
export interface PendingTabMount {
    readonly occurrence: TabOccurrence;
    readonly kind: string;
    readonly types: SidebarRightTabRegistry;
}
declare module '@deepseek-ai/dsh-api-session-controller/client' {
    interface SessionReferenceSourceMap {
        sidebarView: unknown;
    }
}
/** Owns its reference until retirement finishes or the Sidebar plugin shuts down. */
export declare class SidebarSessionView {
    readonly sessionId: SessionId;
    private readonly onDispose;
    private readonly onTabRelease;
    /** Session reference released exclusively by this View. */
    readonly reference: SessionReference;
    private readonly tabs;
    private readonly pending;
    private holds;
    private mounts;
    private retired;
    private disposed;
    /**
     * @param sessionId - Session displayed by this view.
     * @param sessions - allocator for this view's independent reference.
     * @param onDispose - removes this view from the collection's index before reference release.
     * @param onTabRelease - reconsiders retention after a body releases its hold.
     */
    constructor(sessionId: SessionId, sessions: ISessions, onDispose: (view: SidebarSessionView) => void, onTabRelease: (view: SidebarSessionView) => void);
    /** Whether a pending mount, initialized body or caller still needs this view. */
    get hasRetainedTabs(): boolean;
    /**
     * Keep this background view rendered until the returned release runs.
     * @returns idempotent release; the last one lets the collection retire an unselected view.
     */
    hold(): () => void;
    /**
     * Keep the view until this occurrence mounts or loses its hidden mount request.
     * @param request - navigation and tab type that require the body.
     * @returns cancellation of this pending mount.
     */
    holdUntilMount(request: PendingTabMount): () => void;
    /**
     * Keep a retired View's reference until its committed roots finish unmounting.
     * @returns cleanup to call once for this root; the final cleanup releases a retired View.
     */
    mount(): () => void;
    /**
     * Hold an initialized body until unmount or occurrence cancellation.
     * @param tabId - initialized body identity.
     * @param signal - occurrence lifetime; closing and undoing a tab creates a new lifetime.
     * @returns idempotent release of this body's hold.
     */
    readonly retainTab: (tabId: TabId, signal: AbortSignal) => (() => void);
    /** End a withdrawn view after its existing committed mounts finish. */
    retire(): void;
    /** Release once; plugin shutdown does not wait for remaining React mounts. */
    dispose(): void;
}
//# sourceMappingURL=session-view.d.ts.map