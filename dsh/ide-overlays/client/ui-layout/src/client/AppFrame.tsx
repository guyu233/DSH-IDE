/**
 * Two-column shell frame, registered into the built-in 'root' slot (the web
 * shell renders only 'root'). Owns the grid tracks (centre | sidebar), the
 * sidebar drag handle (pointer capture + rAF throttle), the column solve
 * (columns.ts), and the child-slot render decisions: the sidebar slot receives
 * live parameters from that solve. The root-scoped main slot selects the
 * Conversation or a global panel. Each column occupant owns its Session
 * binding and reports the geometry it needs.
 *
 * DSH-IDE (LY-1 / LY-2): this frame is the embedded host box the Workbench
 * places in the Auxiliary Bar ViewPane, and it has exactly two columns: the
 * Conversation on the left and the main sidebar (ui-sidebar) on the right.
 * The official right panel owns no column here; the Workbench hosts it as an
 * editor tab, so the frame only portals the `rightbar` slot into the canvas the
 * IDE hands over (parked in a zero-box container while no tab is open). There
 * is no inline right column, no right drag handle, and no fallback shape.
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { createPortal } from 'react-dom'
import type {
  HostObservable, InjectFace, PropsLocale, PropsRenderSlots, PropsRuntime, PropsStore,
} from '@deepseek-ai/dsh-client-ui-slots/client'
import { computeColumns, resolveSidebarCollapsed, RIGHTBAR_DEFAULT_RATIO, RIGHTBAR_MIN, SIDEBAR_COLLAPSED, SIDEBAR_DEFAULT, SIDEBAR_DRAWER_BREAKPOINT } from './columns.ts'
import type { createLayoutStore } from './stores.ts'
import css from './AppFrame.module.css'

type CanvasBridge = {
  rightbar?: HTMLElement
  subscribe?: (listener: () => void) => () => void
}

function getCanvasBridge(): CanvasBridge | undefined {
  const value = (globalThis as { __DSH_IDE_CANVAS__?: unknown }).__DSH_IDE_CANVAS__
  return value && typeof value === 'object' && 'subscribe' in value ? value as CanvasBridge : undefined
}

/**
 * Wait for the IDE canvas bridge when it is not installed yet. The bridge is
 * normally published by the surface service before boot; this trap keeps the
 * editor-tab seat working when a host boots it later.
 */
function whenCanvasBridge(onReady: (bridge: CanvasBridge) => void): () => void {
  const existing = getCanvasBridge()
  if (existing) {
    onReady(existing)
    return () => { /* already live */ }
  }
  const g = globalThis as Record<string, unknown>
  let current = g.__DSH_IDE_CANVAS__
  let disposed = false
  const descriptor = Object.getOwnPropertyDescriptor(g, '__DSH_IDE_CANVAS__')
  const restore = (): void => {
    try {
      if (descriptor) Object.defineProperty(g, '__DSH_IDE_CANVAS__', descriptor)
      else {
        delete g.__DSH_IDE_CANVAS__
        if (current !== undefined) g.__DSH_IDE_CANVAS__ = current
      }
    } catch { /* may be non-configurable after the surface installs it */ }
  }
  try {
    Object.defineProperty(g, '__DSH_IDE_CANVAS__', {
      configurable: true,
      enumerable: true,
      get: () => current,
      set: (value: unknown) => {
        current = value
        if (disposed) return
        const bridge = getCanvasBridge()
        if (!bridge) return
        disposed = true
        restore()
        onReady(bridge)
      },
    })
  } catch {
    return () => { /* none */ }
  }
  return () => { disposed = true; restore() }
}

/** Track the IDE editor-tab canvas that hosts the `rightbar` slot. */
function useRightbarTarget(): HTMLElement | null {
  const [target, setTarget] = useState<HTMLElement | null>(() => getCanvasBridge()?.rightbar ?? null)
  useEffect(() => {
    let unsubscribe: (() => void) | undefined
    const attach = (bridge: CanvasBridge): void => {
      setTarget(bridge.rightbar ?? null)
      if (unsubscribe === undefined) unsubscribe = bridge.subscribe?.(() => setTarget(bridge.rightbar ?? null))
    }
    const stopWatch = whenCanvasBridge(attach)
    return () => { stopWatch(); unsubscribe?.() }
  }, [])
  return target
}

/** Measure the real editor canvas handed over by the Workbench (0 until mounted). */
function useCanvasWidth(el: HTMLElement | null): number {
  const [width, setWidth] = useState(0)
  useLayoutEffect(() => {
    if (!el) {
      setWidth(0)
      return
    }
    const measure = (): void => {
      const next = Math.round(el.getBoundingClientRect().width)
      setWidth(previous => previous === next ? previous : next)
    }
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [el])
  return width
}

/** Browser posture and sidebar occupancy supplied by the root registration. */
export interface AppFrameInjected {
  hooks: {
    foldedLandscape: HostObservable<boolean>
    /** Whether a plugin occupies the `sidebar` slot; an unoccupied frame reserves no sidebar column. */
    sidebarOccupied: HostObservable<boolean>
  }
}

/** Full composed props: runtime, child slots, store, locale, and injected posture. */
export type AppFrameProps =
  & PropsRuntime<'root'>
  & PropsRenderSlots<'sidebar' | 'main' | 'rightbar' | 'shell.bottom' | 'shell.overlay' | 'shell.leading'>
  & PropsStore<ReturnType<typeof createLayoutStore>>
  & PropsLocale<'common'>
  & InjectFace<AppFrameInjected>

/**
 * Inert attribute props. React 18 forwards `inert` only as a string, and React 19 treats an empty
 * string as false; a non-empty string sets the attribute under both. Typed `object` because React 18's
 * DOM types omit `inert` and React 19's declare it boolean.
 */
function inertProps(inert: boolean): object {
  return inert ? { inert: 'inert' } : {}
}

/** Centre column grid item (session-body building block). */
function CenterColumn(props: { children?: ReactNode; inert: boolean }) {
  return <div className={css.centerCol} data-frame-center {...inertProps(props.inert)}>{props.children}</div>
}

/** Subscribe to the main key without subscribing the column frame to each panel id. */
function MainPanel({ usePanelInfo, renderSlot }: Pick<PropsRuntime<'root'>, 'usePanelInfo'> & PropsRenderSlots<'main'>) {
  const panelId = usePanelInfo(info => info.activePanelId)
  return <div className={css.mainPanel} data-global-panel={panelId !== null || undefined}>
    {renderSlot('main', {}, { entryKey: panelId ?? 'conversation' })}
  </div>
}

/**
 * The sidebar's drag handle: pointer capture, rAF-throttled dx reports against
 * the drag-start origin. A press that never leaves its origin reports nothing,
 * so it cannot replace a width preference with the rendered drag base.
 */
function DragHandle(props: { left: number; onStart: () => void; onDrag: (dx: number) => void; onEnd: () => void }) {
  const [dragging, setDragging] = useState(false)
  const origin = useRef(0)
  const latest = useRef(0)
  const moved = useRef(false)
  const frame = useRef<number | null>(null)
  const capture = useRef<{ element: HTMLDivElement; id: number } | null>(null)
  const callbacks = useRef({ onStart: props.onStart, onDrag: props.onDrag, onEnd: props.onEnd })
  callbacks.current = { onStart: props.onStart, onDrag: props.onDrag, onEnd: props.onEnd }

  const endDrag = useCallback(() => {
    const active = capture.current
    if (active === null) return
    capture.current = null
    if (frame.current !== null) { cancelAnimationFrame(frame.current); frame.current = null }
    if (active.element.hasPointerCapture(active.id)) active.element.releasePointerCapture(active.id)
    setDragging(false)
    callbacks.current.onEnd()
  }, [])
  useEffect(() => endDrag, [endDrag])

  const onPointerDown = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || capture.current !== null) return
    e.preventDefault()
    e.currentTarget.setPointerCapture(e.pointerId)
    capture.current = { element: e.currentTarget, id: e.pointerId }
    origin.current = e.clientX
    latest.current = e.clientX
    moved.current = false
    callbacks.current.onStart()
    setDragging(true)
  }, [])
  const onPointerMove = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (capture.current?.id !== e.pointerId) return
    latest.current = e.clientX
    if (e.clientX !== origin.current) moved.current = true
    if (!moved.current) return
    frame.current ??= requestAnimationFrame(() => {
      frame.current = null
      callbacks.current.onDrag(latest.current - origin.current)
    })
  }, [])
  const onPointerUp = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (capture.current?.id !== e.pointerId) return
    if (moved.current || e.clientX !== origin.current) callbacks.current.onDrag(e.clientX - origin.current)
    endDrag()
  }, [endDrag])
  const onPointerCancel = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (capture.current?.id === e.pointerId) endDrag()
  }, [endDrag])

  return (
    <div
      className={css.handle}
      style={{ left: props.left }}
      data-dragging={dragging || undefined}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerCancel}
      onLostPointerCapture={onPointerCancel}
    />
  )
}

/** The two-column frame (see module doc). */
export function AppFrame({
  useStore,
  usePanelInfo,
  useFoldedLandscape,
  useSidebarOccupied,
  actions,
  renderSlot,
}: AppFrameProps) {
  const layoutInfo = useStore(state => state.layoutInfo)
  const frameRef = useRef<HTMLDivElement | null>(null)
  const viewport = layoutInfo.viewportWidth
  const foldedLandscape = useFoldedLandscape(matches => matches)
  const sidebarOccupied = useSidebarOccupied(occupied => occupied)
  // The Workbench hosts the rightbar surface as an editor tab; the frame only
  // portals the slot into that canvas. The canvas stays registered while no tab
  // is open (parked in a zero box), so the panel's React subtree never unmounts.
  const rightbarTarget = useRightbarTarget()
  const rightbarCanvasWidth = useCanvasWidth(rightbarTarget)

  // Track the frame's own box (not the window): rAF-throttled ResizeObserver.
  useLayoutEffect(() => {
    const el = frameRef.current
    /* v8 ignore next -- the ref is always attached by effect time: the frame div renders unconditionally. */
    if (el === null) return
    let raf: number | null = null
    let disposed = false
    const measure = () => {
      const width = el.getBoundingClientRect().width
      if (width > 0) actions.setViewportWidth(width)
    }
    measure()
    const observer = new ResizeObserver(() => {
      if (disposed) return
      raf ??= requestAnimationFrame(() => {
        raf = null
        measure()
      })
    })
    observer.observe(el)
    return () => {
      disposed = true
      observer.disconnect()
      if (raf !== null) cancelAnimationFrame(raf)
    }
  }, [actions])

  const windowsTitlebar = document.documentElement.hasAttribute('data-windows-titlebar')
  const drawer = sidebarOccupied && viewport < SIDEBAR_DRAWER_BREAKPOINT && !windowsTitlebar
  const centeredSidebar = foldedLandscape && viewport >= SIDEBAR_DRAWER_BREAKPOINT
  const sidebarCollapsed = resolveSidebarCollapsed(layoutInfo, sidebarOccupied)
  const drawerOpen = drawer && !sidebarCollapsed
  // Entering drawer mode from a collapsed rail hides the backing immediately.
  const [sidebarTransition, setSidebarTransition] = useState({ drawer, collapsed: sidebarCollapsed, instant: true })
  if (sidebarTransition.drawer !== drawer || sidebarTransition.collapsed !== sidebarCollapsed) {
    setSidebarTransition({ drawer, collapsed: sidebarCollapsed, instant: drawer && sidebarCollapsed && sidebarTransition.collapsed })
  }
  const sidebarPreference = sidebarCollapsed
    ? 0
    : layoutInfo.sidebar === 0 ? SIDEBAR_DEFAULT : layoutInfo.sidebar
  // Desktop reopen controls occupy the frame's shell.leading seat (macOS) or
  // the Windows caption row; neither platform keeps an icon rail.
  const darwin = document.documentElement.dataset.platform === 'darwin'
  const collapsedWidth = !sidebarOccupied || drawer || darwin || windowsTitlebar ? 0 : SIDEBAR_COLLAPSED
  const cols = computeColumns(viewport, drawer ? 0 : sidebarPreference, 0, collapsedWidth, centeredSidebar)
  const colsRef = useRef(cols)
  colsRef.current = cols

  // The drag base is the rendered width captured at drag start (grabbing a
  // concession-clamped panel must not jump back to the stored preference);
  // it stays frozen for the whole gesture so dx deltas do not compound.
  const sidebarBase = useRef(0)
  // Track-level transitions pause for the whole gesture: eased tracks would
  // detach the column edge from the pointer (AppFrame.module.css).
  const [dragging, setDragging] = useState(false)
  // Track easing is scoped to discrete open/close and fold changes: data-animating
  // goes up when the sidebar presentation flips and comes down at transition end
  // (timeout as the reduced-motion/covered-frame fallback). Steady-state viewport
  // updates stay instant (AppFrame.module.css), and so does a toggle arriving
  // together with a viewport change — that is the responsive auto-collapse firing
  // mid window-resize, where easing would chase the live window edge. The counter
  // restarts the settle window when a re-toggle interrupts a running transition.
  const [animating, setAnimating] = useState(0)
  const trackToggle = `${sidebarCollapsed}:${centeredSidebar}`
  const previousToggle = useRef(trackToggle)
  const previousViewport = useRef(viewport)
  // Arm the transition before child layout effects measure the new column widths.
  const animateTracks = previousViewport.current === viewport && (animating > 0 || previousToggle.current !== trackToggle)
  useLayoutEffect(() => {
    const viewportChanged = previousViewport.current !== viewport
    previousViewport.current = viewport
    if (viewportChanged) {
      previousToggle.current = trackToggle
      setAnimating(0)
      return
    }
    if (previousToggle.current === trackToggle) return
    previousToggle.current = trackToggle
    setAnimating(token => token + 1)
  }, [trackToggle, viewport])
  useEffect(() => {
    if (animating === 0) return
    const frame = frameRef.current
    /* v8 ignore next -- the ref is always attached by effect time: the frame div renders unconditionally. */
    if (frame === null) return
    const settle = () => { setAnimating(0) }
    const onTransitionEnd = (event: TransitionEvent) => {
      if (event.target === frame && event.propertyName === 'grid-template-columns') settle()
    }
    frame.addEventListener('transitionend', onTransitionEnd)
    const timer = setTimeout(settle, 600)
    return () => {
      frame.removeEventListener('transitionend', onTransitionEnd)
      clearTimeout(timer)
    }
  }, [animating])
  const onDragEnd = useCallback(() => { setDragging(false) }, [])
  const onSidebarStart = useCallback(() => { sidebarBase.current = colsRef.current.sidebar; setDragging(true) }, [])
  // The sidebar sits on the right edge now, so its handle moves the width the
  // other way round: dragging left widens the column (base - dx).
  const onSidebarDrag = useCallback((dx: number) => {
    actions.setSidebar(sidebarBase.current - dx)
  }, [actions])
  const sidebarWidth = drawer
    ? Math.min(layoutInfo.sidebar || SIDEBAR_DEFAULT, Math.max(0, viewport - 48))
    : cols.sidebar
  const sidebarAnimating = animateTracks && !dragging
  const sidebar = useMemo(() => renderSlot('sidebar', {
    collapsed: sidebarCollapsed,
    width: sidebarWidth,
    drawer,
    animating: sidebarAnimating,
  }), [renderSlot, sidebarCollapsed, sidebarWidth, drawer, sidebarAnimating])
  const main = useMemo(() => (
    <MainPanel usePanelInfo={usePanelInfo} renderSlot={renderSlot} />
  ), [usePanelInfo, renderSlot])
  const rightbarProps = {
    // The editor canvas is the occupant's frame: auto-width rules read that box,
    // not the host box. A parked canvas measures 0, which only has to keep the
    // parked subtree sized sanely.
    width: rightbarCanvasWidth > 0 ? rightbarCanvasWidth : (layoutInfo.rightbar ?? Math.max(RIGHTBAR_MIN, Math.round(viewport * RIGHTBAR_DEFAULT_RATIO))),
    viewportWidth: rightbarCanvasWidth > 0 ? rightbarCanvasWidth : viewport,
    // Hosting an editor tab means there is no frame-side width constraint: the
    // tab's own box decides. Reporting false here would collapse the panel's
    // state while it is merely parked.
    canShow: true,
  }
  const rightbar = useMemo(
    () => renderSlot('rightbar', rightbarProps),
    [renderSlot, rightbarProps.width, rightbarProps.viewportWidth],
  )
  const overlays = useMemo(() => renderSlot('shell.overlay', {}), [renderSlot])
  // The leading seat serves drawers and fully hidden macOS sidebars.
  // Windows native captions keep their controls in the caption row instead.
  // AppFrame.module.css reserves clearance for the seat's rendered controls.
  const leading = useMemo(() => renderSlot('shell.leading', {}), [renderSlot])
  const leadingMounted = drawer || darwin && sidebarCollapsed

  return (
    <div
      ref={frameRef}
      className={css.frame}
      style={{
        ...(windowsTitlebar
          ? { '--dsh-windows-sidebar-width': `${cols.sidebar}px` } : {}),
        // Centre first, sidebar second: the main sidebar is the right column now.
        // In drawer mode the sidebar is absolutely positioned and cols.sidebar is 0.
        gridTemplateColumns: `minmax(0, 1fr) ${cols.sidebar}px`,
      }}
      data-sidebar-collapsed={sidebarCollapsed || undefined}
      data-sidebar-drawer={drawer || undefined}
      data-sidebar-instant={drawer && sidebarCollapsed && sidebarTransition.instant || undefined}
      data-dragging={dragging || undefined}
      data-animating={animateTracks || undefined}
    >
      {drawer && <div className={css.drawerMask} data-sidebar-mask aria-hidden="true"
        onClick={drawerOpen ? () => { actions.toggleSidebar() } : undefined} />}
      <>
        <CenterColumn inert={drawerOpen}>{main}</CenterColumn>
        <div className={css.sidebarCol}
          data-frame-sidebar
          style={drawer ? { width: sidebarWidth } : undefined}
          {...inertProps(drawer && sidebarCollapsed)}>
          {sidebar}
        </div>
      </>
      <div className={css.bottomRow} data-shell-bottom {...inertProps(drawerOpen)}>
        {renderSlot('shell.bottom', {})}
      </div>
      <div className={css.overlayLayer} data-shell-overlay>
        {overlays}
      </div>
      {leadingMounted && (
        <div className={css.leadingSeat} data-shell-leading {...inertProps(drawerOpen)}>
          {leading}
        </div>
      )}
      {/* The collapsed rail is fixed-width: no resize handle while closed. */}
      {!drawer && !centeredSidebar && !sidebarCollapsed && <DragHandle left={Math.max(0, viewport - cols.sidebar)} onStart={onSidebarStart} onDrag={onSidebarDrag} onEnd={onDragEnd} />}
      {rightbarTarget !== null && createPortal(
        <div data-dsh-canvas-slot="rightbar" style={{ display: 'contents' }}>{rightbar}</div>,
        rightbarTarget,
      )}
    </div>
  )
}
