/**
 * DSH → IDE rightbar tab bridge.
 *
 * The IDE owns the mirrored editor tabs; DSH owns the dockkit surface. The
 * published `kinds` snapshot is the only state the IDE mirrors, and its user
 * gestures come back through `open`, `close`, and `park`. All calls target the
 * Session currently on screen, which the controller already publishes.
 */
import type { HostObservable } from '@deepseek-ai/dsh-client-ui-slots/client';
import type { SidebarRightTabRegistry } from '../tab-registry.ts';
import type { SidebarRightController, SurfaceActions } from '../service.ts';
import type { LayoutState } from '@deepseek-ai/dsh-client-ui-dockkit/client';
/**
 * Install the bridge for an IDE shell. Returns a disposer that clears our own
 * adapter. Outside the IDE shell this is inert.
 */
export declare function installIdeRightbarBridge(options: {
    readonly ide: boolean;
    readonly controller: SidebarRightController;
    readonly tabs: SidebarRightTabRegistry;
    readonly stores: HostObservable<{
        readonly actions: SurfaceActions;
        getSnapshot(): {
            bySession: Record<string, {
                layout: LayoutState;
            } | undefined>;
        };
        subscribe(listener: () => void): () => void;
    } | undefined>;
}): () => void;
//# sourceMappingURL=ide-rightbar-bridge.d.ts.map