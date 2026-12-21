/**
 * The Sidebar's seat in the frame, and the panel it draws.
 *
 * Docked content stays mounted while collapsed, translated off the frame's right
 * edge. The panel has no header controls: the IDE owns the editor-tab chrome,
 * and the nested dockkit strip is hidden in the IDE shell. The way back in while
 * collapsed is a conversation header button for the main sidebar, not a rightbar
 * control. Tab bodies dispatch through the keyed `sidebar.right.pane.tab` seat;
 * the Tab domain follows each session's store commits, including off screen.
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { CSSProperties, RefObject, ReactNode } from 'react'
import type { ContextMenuTarget } from '@deepseek-ai/dsh-client-ui-context-menu/client'
import type { ShortcutCatalogEntry } from '@deepseek-ai/dsh-client-shortcuts/client'
import { isDshIdeShell } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type {
  HostObservable, InjectFace, PropsLocale, PropsRenderSlots, PropsRuntime, PropsStore,
} from '@deepseek-ai/dsh-client-ui-slots/client'
import type {} from '../contract/slots.ts'
import type { DockIntents, DockSurfaceProps, FloatRect, TabId, TabRecord, TabRenderer } from '@deepseek-ai/dsh-client-ui-dockkit/client'
import { canSplit, dockPaneIds, DockLayout, findPaneContentTab } from '@deepseek-ai/dsh-client-ui-dockkit/client'
import type { HalvesFit, LayoutState, PaneId } from '@deepseek-ai/dsh-client-ui-dockkit/client'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import { GUIDE_KIND, isContentTab, pageAddress } from '../contract/seed.ts'
import { dockLabels } from '../labels.ts'
import type { SidebarRightFlash, SidebarRightOpenTabOptions } from '../service.ts'
import type { SidebarRightTabDefinition } from '../tab-registry.ts'
import type { createSidebarRightStore, SurfaceState } from '../stores.ts'
import { canCloseTab } from '../stores.ts'
import type { TabOccurrence } from '../tab-domain.ts'
import type { SidebarRightTabNavigation } from '../contract/slots.ts'
import type { TabHookContext } from '../tab-info.ts'
import { flashPane } from './flash.ts'
import css from './SidebarRight.module.css'

/** The store share the seat receives. */
type Store = PropsStore<ReturnType<typeof createSidebarRightStore>>

/** The child seats this component renders. */
type Children = PropsRenderSlots<'sidebar.right.pane.tab' | 'sidebar.right.pane.tab.title'>

/** What this package needs from its host beyond the framework shares. */
export interface SidebarRightInjected {
  /**
   * Record this seat's room rule for `ctx.sidebarRight`'s splits, replacing its previous one.
   *
   * The docking kit measures its panes after it renders; the seat forwards each
   * reading, and the service applies it when it splits this seat's Session.
   * @param canSplitPane - whether two working halves of a docked pane would fit; unmeasured panes fit.
   */
  readonly measureRoom: (canSplitPane: (paneId: PaneId) => boolean) => void
  /**
   * The navigation face's `openTab`, for the strip's add control: a new tab is
   * the guide opened by kind, through the same path as every other open.
   */
  readonly openTab: (kind: string, options?: SidebarRightOpenTabOptions) => void
  /** Close through the resource owner's cleanup handler. */
  readonly closeTab: (tabId: TabId) => void
  /** Split through the same controller as keyboard commands. */
  readonly splitPane: (paneId: PaneId) => void
  readonly hooks: {
    readonly contextMenuTarget: HostObservable<ContextMenuTarget | null>
    readonly shortcuts: HostObservable<readonly ShortcutCatalogEntry[]>
    readonly tabTypes: HostObservable<readonly SidebarRightTabDefinition[]>
    /** This Session's latest request to make the pane holding a revealed tab glow. */
    readonly flash: HostObservable<SidebarRightFlash | undefined>
  }
  readonly keyedHooks: {
    readonly tabNavigation: (key: string) => HostObservable<SidebarRightTabNavigation>
  }
  /** Read a committed record's lifetime; never creates an occurrence. */
  readonly occurrence: (tab: Pick<TabRecord, 'id'>) => TabOccurrence
}

/** The column seat's props: session scope, so the session arrives as a standard prop. */
export type RightbarSeatProps =
  & PropsRuntime<'rightbar.session'>
  & Children
  & Store
  & PropsLocale<'sidebarRight'>
  & InjectFace<SidebarRightInjected>

/** Everything the panel needs, already bound to one session. */
interface PanelProps {
  readonly sessionId: SessionId
  readonly surface: SurfaceState
  readonly actions: Store['actions']
  readonly t: RightbarSeatProps['t']
  readonly renderSlot: Children['renderSlot']
  readonly openTab: SidebarRightInjected['openTab']
  readonly closeTab: SidebarRightInjected['closeTab']
  readonly getTabTriggerProps: NonNullable<DockSurfaceProps['getTabTriggerProps']>
  readonly tabMenuOpen: boolean
  readonly splitPane: SidebarRightInjected['splitPane']
  readonly shortcuts: readonly ShortcutCatalogEntry[]
  readonly useTabTypes: RightbarSeatProps['useTabTypes']
  readonly useTabNavigation: RightbarSeatProps['useTabNavigation']
  readonly useStore: Store['useStore']
  readonly useFlash: RightbarSeatProps['useFlash']
  readonly occurrence: SidebarRightInjected['occurrence']
  readonly active: boolean
  readonly retainTab: RightbarSeatProps['retainTab']
  /** Receives the kit's room-rule readings for the service's `split`. */
  readonly reportRoom: (fits: ReadonlyMap<PaneId, HalvesFit>) => void
}

/** The guide tab one pane holds, if any: a pane holds at most one. */
function guideIn(layout: LayoutState, paneId: PaneId): TabId | undefined {
  return findPaneContentTab(layout, paneId, pageAddress(GUIDE_KIND), GUIDE_KIND)
}

/**
 * Build the kit's intent face for one session out of the store's actions.
 * @param sessionId - the session the seat draws; every action is bound to it.
 * @param actions - the seat's bound store actions.
 * @param openTab - the navigation face's `openTab`, which the strip's add control asks for a guide through.
 * @returns the intents the kit reports gestures to.
 */
export function intentsFor(sessionId: SessionId, actions: Store['actions'], openTab: PanelProps['openTab'], closeTab?: PanelProps['closeTab'], splitPane?: PanelProps['splitPane']): DockIntents {
  return {
    focusTab: (tabId) => { actions.focusTab(sessionId, tabId) },
    focusPane: (paneId) => { actions.focusPane(sessionId, paneId) },
    splitPane: splitPane ?? ((paneId) => { actions.splitPane(sessionId, paneId) }),
    // The guide is unique per pane: the control is drawn only while its pane
    // holds none (`canAddTab` below) and asks for one there without regard to
    // guides in other panes; the store settles the open on a guide the pane
    // already holds, so the ask is idempotent all the same.
    addTab: (paneId) => { openTab(GUIDE_KIND, { paneId, revealIfOpened: false }) },
    closeTab: closeTab ?? ((tabId) => { actions.closeTab(sessionId, tabId) }),
    duplicateTab: (tabId) => { actions.duplicateTab(sessionId, tabId) },
    floatTab: (tabId, rect?: FloatRect) => { actions.floatTab(sessionId, tabId, rect) },
    unfloatPane: (paneId) => { actions.unfloatPane(sessionId, paneId) },
    placeTab: (tabId, toPaneId, index) => { actions.placeTab(sessionId, tabId, toPaneId, index) },
    dropTab: (tabId, paneId, zone) => { actions.dropTab(sessionId, tabId, paneId, zone) },
    moveFloat: (paneId, x, y) => { actions.moveFloat(sessionId, paneId, x, y) },
    resizeFloat: (paneId, rect) => { actions.resizeFloat(sessionId, paneId, rect) },
    resizeSplit: (splitId, sizes) => { actions.resizeSplit(sessionId, splitId, sizes) },
  }
}

function retainsBody(tab: TabRecord, definition: SidebarRightTabDefinition | undefined): boolean {
  return definition !== undefined && (definition.keepMounted === true || isContentTab(tab))
}

/** One tab's slot dispatch: which seat, and what to render when no type registered. */
interface TabSlotProps extends Pick<PanelProps, 'renderSlot' | 'occurrence' | 'useTabTypes' | 'useTabNavigation' | 'useStore' | 'active' | 'retainTab' | 'shortcuts'> {
  readonly tab: TabRecord
  readonly seat: 'sidebar.right.pane.tab' | 'sidebar.right.pane.tab.title'
  readonly fallback: ReactNode
}

/**
 * Dispatch one tab's body or title with stable framework hooks and record lifetime.
 */
function TabSlot({
  renderSlot, occurrence, useTabTypes, useTabNavigation, useStore, shortcuts, active, retainTab, tab, seat, fallback,
}: TabSlotProps): ReactNode {
  const { id, signal, tabActions } = occurrence(tab)
  const definition = useTabTypes(types => types.find(definition => definition.kind === tab.kind))
  const retained = seat === 'sidebar.right.pane.tab' && retainsBody(tab, definition)
  useLayoutEffect(() => retained ? retainTab(tab.id, signal) : undefined, [retained, retainTab, tab.id, signal])
  const hookContext = useMemo((): TabHookContext => ({
    tabId: tab.id,
    shortcuts,
    title: seat === 'sidebar.right.pane.tab.title',
    fullscreen: false,
    active,
    signal,
    actions: tabActions,
    useStore,
    useTabNavigation,
  }), [tab.id, seat, active, signal, tabActions, useStore, useTabNavigation, shortcuts])
  const content = renderSlot(seat, {}, { entryKey: definition?.id ?? tab.kind, fallback, hookContext })
  return seat === 'sidebar.right.pane.tab.title'
    ? <span key={id} className={css.tabTitle} data-sidebar-right-tab={tab.id} data-sidebar-right-occurrence={id}>{content}</span>
    : <div key={id} className={css.tabBody} data-sidebar-right-tab={tab.id} data-sidebar-right-occurrence={id}>{content}</div>
}

/**
 * Dispatch a tab's body to its registered type.
 *
 * A kind with no registrant is a real state, not a defect: a session log can
 * carry a tab whose type shipped in a plugin that is no longer mounted. Saying so
 * is better than an empty pane.
 */
function bodiesFor(panel: PanelProps): TabRenderer {
  const { t, ...rest } = panel
  // Slot dispatch selects a type; the record key separates bodies of that type.
  return tab => (
    <TabSlot
      key={tab.id}
      {...rest}
      tab={tab}
      seat="sidebar.right.pane.tab"
      fallback={<p className={css.unavailable} data-sidebar-right-unavailable>{t('tab.unavailable')}</p>}
    />
  )
}

/** Dispatch a tab's title to its registered type; without one the chip shows the title captured at open time. */
function titlesFor(panel: PanelProps): TabRenderer {
  return tab => <TabSlot key={tab.id} {...panel} tab={tab} seat="sidebar.right.pane.tab.title" fallback={tab.title} />
}

/**
 * The panel: the docked surface with the two controls in its top-right strip,
 * anchored to the frame's right edge and slid off it while collapsed.
 */
function SidebarPanel(panel: PanelProps & { width: number; panelRef: RefObject<HTMLDivElement | null> }): ReactNode {
  const { sessionId, surface, actions, t, openTab, width, reportRoom, panelRef } = panel
  const { expanded } = surface.layout
  const types = panel.useTabTypes(value => value)
  const flash = panel.useFlash(value => value)
  // Each request plays at most once, and only on screen: the request current
  // when the panel mounts, or one arriving while its Session is hidden, is
  // already past. Hiding the Session ends a glow in progress.
  const played = useRef(flash?.serial)
  // The glow is DOM-only: the docking kit owns the pane elements it marks.
  useLayoutEffect(() => {
    if (flash === undefined || flash.serial === played.current) return undefined
    played.current = flash.serial
    return panel.active ? flashPane(panelRef.current, flash) : undefined
  }, [flash, panel.active, panelRef])
  // True from the render that opens the on-screen panel until a transition in
  // it ends, the panel closes, or it leaves the screen, which cancels the
  // slide; the stylesheet starts items mounted meanwhile at the closed position.
  const [opened, setOpened] = useState(expanded)
  const [opening, setOpening] = useState(false)
  if (opened !== expanded) {
    setOpened(expanded)
    setOpening(expanded && panel.active)
  } else if (opening && !panel.active) {
    setOpening(false)
  }
  const canAddTab = useCallback((paneId: PaneId): boolean => guideIn(surface.layout, paneId) === undefined,
    [surface.layout])
  const canDockCloseTab = useCallback((tabId: TabId): boolean => canCloseTab(surface, tabId), [surface])
  const keepTabMounted = useCallback((tab: TabRecord): boolean =>
    retainsBody(tab, types.find(type => type.kind === tab.kind)), [types])
  return (
    <div
      ref={panelRef}
      className={css.panel}
      style={{ '--dsh-sidebar-right-panel-width': `${width}px` } as CSSProperties}
      data-sidebar-right-session={sessionId}
      data-sidebar-right-open={expanded || undefined}
      data-sidebar-right-opening={opening || undefined}
      onTransitionEnd={opening ? () => { setOpening(false) } : undefined}
      // Dockkit hides individual docked hosts; floating descendants remain accessible.
      aria-hidden={(!expanded && surface.layout.floats.length === 0) || undefined}
    >
      <div className={css.panelBody}>
        <DockLayout
          state={surface.layout}
          // DSH-IDE: the Workbench editor tab already draws the rightbar tab
          // chrome; the nested dockkit strip must stay unmounted (wave 2).
          hideStrip={isDshIdeShell()}
          canSplit={canSplit(surface.layout) && dockPaneIds(surface.layout).length < 2}
          dropZones="horizontal"
          minPaneFraction={0.2}
          canAddTab={canAddTab}
          canCloseTab={canDockCloseTab}
          intents={intentsFor(sessionId, actions, openTab, panel.closeTab, panel.splitPane)}
          labels={dockLabels(t, panel.shortcuts.find(entry => entry.id === 'pane.split'), panel.shortcuts.find(entry => entry.id === 'page.close'))}
          renderTab={bodiesFor(panel)}
          renderTabTitle={titlesFor(panel)}
          active={panel.active}
          keepMounted={keepTabMounted}
          getTabTriggerProps={panel.getTabTriggerProps} tabMenuOpen={panel.tabMenuOpen}
          onRoom={reportRoom}
        />
      </div>
    </div>
  )
}

/**
 * The right column's occupant: stable tab containers, docked or floating.
 * The IDE shell owns its editor-tab presentation; the desktop shell still
 * receives presentation reports through `syncPresentation`.
 */
export function RightbarSeat({
  sessionId, width, canShow, useStore, actions, t, renderSlot, measureRoom,
  openTab, closeTab, useContextMenu, useContextMenuTarget, useTabTypes, useTabNavigation, occurrence, retainTab,
  active, useShortcuts, splitPane, useFlash,
}: RightbarSeatProps): ReactNode {
  const { getTriggerProps } = useContextMenu()
  const getTabTriggerProps: PanelProps['getTabTriggerProps'] = (tab, paneId, handlers) =>
    getTriggerProps({ kind: 'tab', value: { sessionId, tab, paneId } }, handlers)
  // One store instance per session, so this map holds this session's surface.
  const tabMenuOpen = useContextMenuTarget(target => target?.kind === 'tab' && target.value.sessionId === sessionId)
  const shortcuts = useShortcuts(entries => entries)
  const surface = useStore(state => state.bySession[sessionId])
  const shown = active && surface !== undefined && surface.layout.expanded
  const panelRef = useRef<HTMLDivElement | null>(null)
  // A reading never re-renders anything: the service applies it when it splits.
  const reportRoom = useCallback((fits: ReadonlyMap<PaneId, HalvesFit>): void => {
    measureRoom(paneId => fits.get(paneId)?.row !== false)
  }, [measureRoom])

  useEffect(() => {
    if (active && surface === undefined) actions.open(sessionId)
  }, [actions, sessionId, surface, active])

  useLayoutEffect(() => {
    if (shown && !canShow) actions.setExpanded(sessionId, false)
  }, [actions, sessionId, shown, canShow])


  // The Tab domain is not synced here: the controller adopted this session's
  // store as the runtime minted it and reconciles on the store's own commits,
  // on screen or not.

  if (surface === undefined) return null
  const panel: PanelProps = {
    sessionId, actions, t, renderSlot, surface, openTab, closeTab, getTabTriggerProps, tabMenuOpen, useTabTypes, useTabNavigation,
    useStore, useFlash, occurrence,
    reportRoom, active, retainTab, shortcuts, splitPane,
  }
  return <SidebarPanel {...panel} width={width} panelRef={panelRef} />
}
