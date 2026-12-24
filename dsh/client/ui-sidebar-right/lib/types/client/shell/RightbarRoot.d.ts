import type { HostObservable, InjectFace, PropsRenderSlots, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client';
import type { SessionReference } from '@deepseek-ai/dsh-api-session-controller/client';
import type { SidebarSessionViewSnapshot } from '../session-views.ts';
/** Root-only retained Session targets, their committed mount lifetimes, and the frame width rule. */
export interface RightbarRootInjected {
    readonly hooks: {
        readonly views: HostObservable<readonly SidebarSessionViewSnapshot[]>;
    };
    readonly mountView: (reference: SessionReference) => () => void;
    /**
     * Record whether the frame width the column renders at presents an expanded panel fullscreen automatically.
     *
     * The fullscreen command reads the latest report: while it holds, the command
     * closes the panel instead of switching its recorded mode. The registration
     * reads it for the presentation of the next Session that comes on screen.
     * @param autoFullscreen - whether the frame is narrower than the automatic fullscreen width.
     */
    readonly reportAutoFullscreen: (autoFullscreen: boolean) => void;
}
type RootProps = PropsRuntime<'rightbar'> & PropsRenderSlots<'rightbar.session'> & InjectFace<RightbarRootInjected>;
/**
 * Keep independent Session subtrees and hide those outside the selected Conversation.
 * @param props - frame geometry, view targets and the authorized Session renderer.
 * @returns the foreground and retained background Sidebars.
 */
export declare function RightbarRoot({ usePanelInfo, useViews, reportAutoFullscreen, ...props }: RootProps): import("react").JSX.Element;
export {};
//# sourceMappingURL=RightbarRoot.d.ts.map