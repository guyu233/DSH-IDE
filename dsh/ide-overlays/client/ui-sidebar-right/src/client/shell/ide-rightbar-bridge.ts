/**
 * DSH → IDE rightbar tab bridge.
 *
 * The IDE owns the mirrored editor tabs; DSH owns the dockkit surface. The
 * published `kinds` snapshot is the only state the IDE mirrors, and its user
 * gestures come back through `open`, `close`, and `park`. All calls target the
 * Session currently on screen, which the controller already publishes.
 */
import type { HostObservable } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import type { TabId, TabRecord } from '@deepseek-ai/dsh-client-ui-dockkit/client'
import { dockPaneIds } from '@deepseek-ai/dsh-client-ui-dockkit/client'
import type { SidebarRightTabRegistry } from '../tab-registry.ts'
import type { SidebarRightController, SurfaceActions } from '../service.ts'
import type { LayoutState } from '@deepseek-ai/dsh-client-ui-dockkit/client'

interface IdeRightbarKind {
  readonly kind: string
  readonly title: string
  readonly icon?: string
}

interface IdeRightbarTabs {
  readonly kinds: readonly IdeRightbarKind[]
  open(kind: string): void
  close(kind: string): void
  park(): void
  subscribe(listener: () => void): () => void
}

interface IdeCanvasBridge {
  readonly rightbarTabs: IdeRightbarTabs | undefined
  setRightbarTabs(tabs: IdeRightbarTabs | undefined): void
}

/** The bridge surface is an untrusted integration object; probe only the fields we call. */
function canvasBridge(): IdeCanvasBridge | undefined {
  const value = (globalThis as { __DSH_IDE_CANVAS__?: unknown }).__DSH_IDE_CANVAS__
  if (value === null || typeof value !== 'object') return undefined
  const candidate = value as Partial<IdeCanvasBridge>
  return typeof candidate.setRightbarTabs === 'function' ? candidate as IdeCanvasBridge : undefined
}

/** Dock panes in visual order, then floats top-first: the order the IDE mirrors. */
function orderedTabs(layout: LayoutState): TabRecord[] {
  const panes = dockPaneIds(layout)
  const floats = [...layout.floats].reverse()
  return [...panes, ...floats].flatMap(paneId =>
    layout.nodes[paneId]?.kind === 'pane' ? layout.nodes[paneId].tabs.map(id => layout.tabs[id]) : [],
  ).filter((tab): tab is TabRecord => tab !== undefined)
}

function sameKinds(a: readonly IdeRightbarKind[], b: readonly IdeRightbarKind[]): boolean {
  return a.length === b.length && a.every((entry, index) => {
    const other = b[index]
    return other !== undefined && entry.kind === other.kind && entry.title === other.title && entry.icon === other.icon
  })
}

/**
 * Install the bridge for an IDE shell. Returns a disposer that clears our own
 * adapter. Outside the IDE shell this is inert.
 */
export function installIdeRightbarBridge(options: {
  readonly ide: boolean
  readonly controller: SidebarRightController
  readonly tabs: SidebarRightTabRegistry
  readonly stores: HostObservable<{
    readonly actions: SurfaceActions
    getSnapshot(): { bySession: Record<string, { layout: LayoutState } | undefined> }
    subscribe(listener: () => void): () => void
  } | undefined>
}): () => void {
  const { ide, controller, tabs, stores } = options
  const bridge = ide ? canvasBridge() : undefined
  if (bridge === undefined) return () => {}
  const listeners = new Set<() => void>()
  let kinds: readonly IdeRightbarKind[] = []
  let focused: { sessionId: SessionId; tabId: TabId } | undefined
  let sessionId: SessionId | undefined
  let storeUnsubscribe: (() => void) | undefined
  let disposed = false
  let notifying = false
  let pending = false

  const publish = (): void => {
    if (disposed) return
    if (notifying) { pending = true; return }
    notifying = true
    try {
      do {
        pending = false
        for (const listener of [...listeners]) listener()
      } while (pending && !disposed)
    } finally { notifying = false }
  }

  const read = (): readonly IdeRightbarKind[] => {
    const current = sessionId === undefined ? undefined : stores.getSnapshot()
    const layout = current?.getSnapshot().bySession[sessionId as string]?.layout
    // A collapsed column (or an empty one) shows no rightbar page: closing the
    // last editor tab collapses the column (park / sole-docked-tab rule), and
    // the mirror must then see zero kinds and close every rightbar tab.
    if (layout === undefined || !layout.expanded) return []
    const seen = new Set<string>()
    const out: IdeRightbarKind[] = []
    for (const tab of orderedTabs(layout)) {
      if (seen.has(tab.kind)) continue
      seen.add(tab.kind)
      const definition = tabs.get(tab.kind)
      out.push({ kind: tab.kind, title: definition?.title(tab.contentId) ?? tab.title })
    }
    return out
  }
  const sync = (): void => {
    const next = read()
    if (sameKinds(kinds, next)) return
    kinds = next
    publish()
  }
  const focus = (): void => {
    const active = controller.active()
    const current = controller.mounted.getSnapshot()
    focused = active === undefined || current === undefined ? undefined : { sessionId: current, tabId: active.id }
  }
  let storeSource: ReturnType<typeof stores.getSnapshot>
  const attach = (): void => {
    const next = controller.mounted.getSnapshot()
    if (next !== sessionId) {
      sessionId = next
      focus()
    }
    // The Session can mount before its store is adopted (the first attach sees
    // no store), so follow the store identity as well as the Session: a later
    // adoption must subscribe to the store's commits, or kinds never mirror.
    const current = stores.getSnapshot()
    if (current !== storeSource) {
      storeUnsubscribe?.()
      storeUnsubscribe = undefined
      storeSource = current
      if (current !== undefined) storeUnsubscribe = current.subscribe(sync)
    }
    // Re-read kinds on every adoption/store notification: the snapshot also
    // changes when the column is expanded or collapsed (open/close/park).
    sync()
  }
  const unsubscribeMounted = controller.mounted.subscribe(attach)
  const unsubscribeStores = stores.subscribe(attach)
  attach()

  const adapter: IdeRightbarTabs = {
    get kinds() { return kinds },
    open(kind) {
      const layout = sessionId === undefined ? undefined : stores.getSnapshot()?.getSnapshot().bySession[sessionId as string]?.layout
      if (layout === undefined) return
      const candidates = orderedTabs(layout).filter(tab => tab.kind === kind)
      const active = controller.active()
      // Already focused and shown: idempotent (no notify, no re-expand).
      if (layout.expanded && active !== undefined && active.kind === kind && focused !== undefined && focused.sessionId === sessionId && focused.tabId === active.id) return
      const target = candidates.find(tab => tab.id === active?.id) ?? candidates[0]
      if (target === undefined) {
        // Only a registered page kind can open; an unknown kind must not expand a panel.
        if (tabs.get(kind) === undefined) return
        controller.openTab(kind, { revealIfOpened: true })
      } else {
        controller.focus(target.id)
      }
      // LY-5/LY-6: the Workbench editor tab is the rightbar's presentation now.
      // The DSH panel must be expanded (it has no fullscreen/collapse chrome of
      // its own any more), otherwise its CSS keeps the panel at width 0.
      if (sessionId !== undefined) stores.getSnapshot()?.actions.setExpanded(sessionId, true)
      focus()
      sync()
    },
    close(kind) {
      const layout = sessionId === undefined ? undefined : stores.getSnapshot()?.getSnapshot().bySession[sessionId as string]?.layout
      if (layout === undefined) return
      for (const tab of orderedTabs(layout)) {
        if (tab.kind !== kind) continue
        try { controller.closeIn(sessionId as SessionId, tab.id) } catch { /* missing or last page */ }
      }
      // The sole docked guide is not closable through closeIn (DSH keeps the
      // guide page while the column is expanded). Closing its editor tab must
      // still collapse the kind: collapse the column, which drops kinds to [].
      const after = stores.getSnapshot()?.getSnapshot().bySession[sessionId as string]?.layout
      if (sessionId !== undefined && after !== undefined && after.expanded && orderedTabs(after).some(tab => tab.kind === kind)) {
        stores.getSnapshot()?.actions.setExpanded(sessionId, false)
      }
      focus()
      sync()
    },
    park() {
      if (sessionId === undefined) return
      stores.getSnapshot()?.actions.setExpanded(sessionId, false)
      focus()
      sync()
    },
    subscribe(listener) {
      if (disposed) return () => {}
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    },
  }
  bridge.setRightbarTabs(adapter)
  return () => {
    if (disposed) return
    disposed = true
    unsubscribeMounted()
    unsubscribeStores()
    storeUnsubscribe?.()
    listeners.clear()
    if (bridge.rightbarTabs === adapter) bridge.setRightbarTabs(undefined)
  }
}
