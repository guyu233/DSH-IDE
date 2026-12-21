import type { ReactNode } from 'react';
import type { ContextMenuTarget } from '@deepseek-ai/dsh-client-ui-context-menu/client';
import type { ShortcutCatalogEntry } from '@deepseek-ai/dsh-client-shortcuts/client';
import type { HostObservable, InjectFace, PropsLocale, PropsRenderSlots, PropsRuntime, PropsStore } from '@deepseek-ai/dsh-client-ui-slots/client';
import type { DockIntents, DockSurfaceProps, TabId, TabRecord } from '@deepseek-ai/dsh-client-ui-dockkit/client';
import type { HalvesFit, PaneId } from '@deepseek-ai/dsh-client-ui-dockkit/client';
import type { SessionId } from '@deepseek-ai/dsh-session/types';
import type { SidebarRightFlash, SidebarRightOpenTabOptions } from '../service.ts';
import type { SidebarRightTabDefinition } from '../tab-registry.ts';
import type { createSidebarRightStore, SurfaceState } from '../stores.ts';
import type { TabOccurrence } from '../tab-domain.ts';
import type { SidebarRightTabNavigation } from '../contract/slots.ts';
/** The store share the seat receives. */
type Store = PropsStore<ReturnType<typeof createSidebarRightStore>>;
/** The child seats this component renders. */
type Children = PropsRenderSlots<'sidebar.right.pane.tab' | 'sidebar.right.pane.tab.title'>;
/** What this package needs from its host beyond the framework shares. */
export interface SidebarRightInjected {
    /**
     * Record this seat's room rule for `ctx.sidebarRight`'s splits, replacing its previous one.
     *
     * The docking kit measures its panes after it renders; the seat forwards each
     * reading, and the service applies it when it splits this seat's Session.
     * @param canSplitPane - whether two working halves of a docked pane would fit; unmeasured panes fit.
     */
    readonly measureRoom: (canSplitPane: (paneId: PaneId) => boolean) => void;
    /**
     * The navigation face's `openTab`, for the strip's add control: a new tab is
     * the guide opened by kind, through the same path as every other open.
     */
    readonly openTab: (kind: string, options?: SidebarRightOpenTabOptions) => void;
    /** Close through the resource owner's cleanup handler. */
    readonly closeTab: (tabId: TabId) => void;
    /** Split through the same controller as keyboard commands. */
    readonly splitPane: (paneId: PaneId) => void;
    readonly hooks: {
        readonly contextMenuTarget: HostObservable<ContextMenuTarget | null>;
        readonly shortcuts: HostObservable<readonly ShortcutCatalogEntry[]>;
        readonly tabTypes: HostObservable<readonly SidebarRightTabDefinition[]>;
        /** This Session's latest request to make the pane holding a revealed tab glow. */
        readonly flash: HostObservable<SidebarRightFlash | undefined>;
    };
    readonly keyedHooks: {
        readonly tabNavigation: (key: string) => HostObservable<SidebarRightTabNavigation>;
    };
    /** Read a committed record's lifetime; never creates an occurrence. */
    readonly occurrence: (tab: Pick<TabRecord, 'id'>) => TabOccurrence;
}
/** The column seat's props: session scope, so the session arrives as a standard prop. */
export type RightbarSeatProps = PropsRuntime<'rightbar.session'> & Children & Store & PropsLocale<'sidebarRight'> & InjectFace<SidebarRightInjected>;
/** Everything the panel needs, already bound to one session. */
interface PanelProps {
    readonly sessionId: SessionId;
    readonly surface: SurfaceState;
    readonly actions: Store['actions'];
    readonly t: RightbarSeatProps['t'];
    readonly renderSlot: Children['renderSlot'];
    readonly openTab: SidebarRightInjected['openTab'];
    readonly closeTab: SidebarRightInjected['closeTab'];
    readonly getTabTriggerProps: NonNullable<DockSurfaceProps['getTabTriggerProps']>;
    readonly tabMenuOpen: boolean;
    readonly splitPane: SidebarRightInjected['splitPane'];
    readonly shortcuts: readonly ShortcutCatalogEntry[];
    readonly useTabTypes: RightbarSeatProps['useTabTypes'];
    readonly useTabNavigation: RightbarSeatProps['useTabNavigation'];
    readonly useStore: Store['useStore'];
    readonly useFlash: RightbarSeatProps['useFlash'];
    readonly occurrence: SidebarRightInjected['occurrence'];
    readonly active: boolean;
    readonly retainTab: RightbarSeatProps['retainTab'];
    /** Receives the kit's room-rule readings for the service's `split`. */
    readonly reportRoom: (fits: ReadonlyMap<PaneId, HalvesFit>) => void;
}
/**
 * Build the kit's intent face for one session out of the store's actions.
 * @param sessionId - the session the seat draws; every action is bound to it.
 * @param actions - the seat's bound store actions.
 * @param openTab - the navigation face's `openTab`, which the strip's add control asks for a guide through.
 * @returns the intents the kit reports gestures to.
 */
export declare function intentsFor(sessionId: SessionId, actions: Store['actions'], openTab: PanelProps['openTab'], closeTab?: PanelProps['closeTab'], splitPane?: PanelProps['splitPane']): DockIntents;
/**
 * The right column's occupant: stable tab containers, docked or floating.
 * The IDE shell owns its editor-tab presentation; the desktop shell still
 * receives presentation reports through `syncPresentation`.
 */
export declare function RightbarSeat({ sessionId, width, canShow, useStore, actions, t, renderSlot, measureRoom, openTab, closeTab, useContextMenu, useContextMenuTarget, useTabTypes, useTabNavigation, occurrence, retainTab, active, useShortcuts, splitPane, useFlash, }: RightbarSeatProps): ReactNode;
export {};
//# sourceMappingURL=SidebarRight.d.ts.map