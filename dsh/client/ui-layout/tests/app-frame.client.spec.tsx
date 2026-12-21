// @vitest-environment jsdom
import { contextMenuHook, responsiveHooks, themeHooks } from '@deepseek-ai/dsh-client-test-runtime'
/** Frame interactions with a real store and explicitly driven browser measurements. */
import type { GlobalStandardProps, RenderOpts } from '@deepseek-ai/dsh-client-ui-slots/client'
import { allowAllAccess, bindSnapshotSelector } from '@deepseek-ai/dsh-client-test-runtime'
import { createSnapshotStore, type SnapshotStore } from '@deepseek-ai/dsh-client-store'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render } from '@testing-library/react'
import { AppFrame } from '../src/client/AppFrame.tsx'
import type { AppFrameProps } from '../src/client/AppFrame.tsx'
import type { MainPanelId, RightbarOwnerProps, SidebarOwnerProps } from '../src/client/index.ts'
import { createLayoutStore } from '../src/client/stores.ts'
import type { WorkspaceSnapshot } from '@deepseek-ai/dsh-api-workspace-controller/client'
import type { SessionId } from '@deepseek-ai/dsh-session/types'

const useResource = (() => ({ status: 'none' as const, value: undefined, failure: undefined })) as GlobalStandardProps['useResource']
let selectedSession: SessionId | undefined
let selectedSessionTitle: string | undefined
let workspacesReady = true
type AttentionSnapshot = Parameters<Parameters<AppFrameProps['useSessionStatus']>[0]>[0]
const noAttention: AttentionSnapshot = new Map()
const useSessionStatus: AppFrameProps['useSessionStatus'] = selector => selector(noAttention)

let observers: ResizeObserverStub[]
class ResizeObserverStub {
  disconnected = false
  constructor(private callback: ResizeObserverCallback) { observers.push(this) }
  observe(): void {}
  unobserve(): void {}
  disconnect(): void { this.disconnected = true }
  fire(): void { this.callback([], this) }
}

let frameWidth: number
let animationFrames: Map<number, FrameRequestCallback>
let nextFrame: number
let originalTitle: string
let foldedLandscape: SnapshotStore<boolean>
let sidebarOccupied: SnapshotStore<boolean>
const restoreProperties: (() => void)[] = []

function replaceProperty<T extends object, K extends keyof T>(target: T, key: K, value: T[K]): void {
  const descriptor = Object.getOwnPropertyDescriptor(target, key)
  restoreProperties.push(() => {
    if (descriptor === undefined) Reflect.deleteProperty(target, key)
    else Object.defineProperty(target, key, descriptor)
  })
  Object.defineProperty(target, key, { configurable: true, writable: true, value })
}

/** Flush one browser frame without depending on the worker's timer cadence. */
function flushFrames(): void {
  for (const [id, callback] of [...animationFrames]) {
    if (!animationFrames.delete(id)) continue
    callback(0)
  }
}

function resize(width: number): void {
  frameWidth = width
  act(() => {
    for (const observer of observers) if (!observer.disconnected) observer.fire()
    flushFrames()
  })
}

function mountFrame(windowWidth = frameWidth, content?: AppFrameProps['renderSlot']) {
  vi.stubGlobal('innerWidth', windowWidth)
  const instance = createLayoutStore().create()
  const slotCalls: { key: string; props: object; options: RenderOpts | undefined }[] = []
  const renderSlot: AppFrameProps['renderSlot'] = (key, owner, options) => {
    slotCalls.push({ key, props: owner, options })
    return content?.(key, owner, options) ?? <div data-testid={`${key}-content`} data-entry-key={options?.entryKey} />
  }
  const useSessions: AppFrameProps['useSessions'] = sel => sel({
    ids: selectedSession === undefined ? [] : [selectedSession],
    byId: selectedSession === undefined ? {} : {
      [selectedSession]: {
        id: selectedSession, displayTitle: 'Test', running: false, retainedBy: { mainView: 1 }, blank: false, updatedAt: 1,
        ...(selectedSessionTitle === undefined ? {} : { title: selectedSessionTitle }),
      },
    },
    phase: 'ready',
    projectionsBySession: {},
  })
  const workspaceState: WorkspaceSnapshot = {
    items: [], archivedSessionIds: [], pinnedSessionIds: [], state: 'idle', phase: 'ready', error: null,
    ...(workspacesReady ? {} : { state: 'loading' as const, phase: 'pending' as const }),
  }
  const useStore = bindSnapshotSelector(instance)
  const usePanelInfo = bindSnapshotSelector({
    getSnapshot: () => instance.getSnapshot().panelInfo,
    subscribe: listener => instance.subscribe(listener),
  })
  const element = () => (
    <AppFrame
      useStore={useStore}
      actions={instance.actions}
      renderSlot={renderSlot}
      useSessions={useSessions}
      usePanelInfo={usePanelInfo}
      useFoldedLandscape={bindSnapshotSelector(foldedLandscape)}
      useSidebarOccupied={bindSnapshotSelector(sidebarOccupied)}
      useSessionStatus={useSessionStatus}
      useSessionRetainInfo={() => undefined}
      useContextMenu={contextMenuHook()} useResource={useResource}
      useWorkspaces={sel => sel(workspaceState)}
      {...allowAllAccess}
      {...responsiveHooks()} {...themeHooks()}
      t={key => key === 'brand.localBuild' ? 'DSH Local Build' : key}
    />
  )
  const utils = render(element())
  const frame = utils.container.firstElementChild as HTMLElement
  return {
    ...utils, instance, frame, slotCalls,
    rerenderFrame: () => { utils.rerender(element()) },
    rightOwner: () => slotCalls.findLast(c => c.key === 'rightbar')!.props as RightbarOwnerProps,
    sidebarOwner: () => slotCalls.findLast(c => c.key === 'sidebar')!.props as SidebarOwnerProps,
  }
}
/* The frame is two columns now: centre (flex) then the main sidebar track. */
function tracks(frame: HTMLElement): { center: string; sidebar: number } {
  const match = /^minmax\(0, 1fr\) ([\d.]+)px$/.exec(frame.style.gridTemplateColumns)
  if (match === null) throw new Error(`unexpected template: ${frame.style.gridTemplateColumns}`)
  return { center: 'minmax(0, 1fr)', sidebar: Number(match[1]) }
}

function sidebarHandle(frame: HTMLElement): HTMLElement {
  const handle = frame.querySelector<HTMLElement>('[data-dragging], [class*="handle"]')
  if (handle === null) throw new Error('missing sidebar resize handle')
  return handle
}

function pointer(handle: Element, type: string, clientX: number, pointerId = 1, button = 0): void {
  act(() => { handle.dispatchEvent(new PointerEvent(type, { pointerId, clientX, button, bubbles: true })) })
}

function drag(handle: Element, fromX: number, toX: number): void {
  pointer(handle, 'pointerdown', fromX)
  pointer(handle, 'pointermove', toX)
  act(flushFrames)
  pointer(handle, 'pointerup', toX)
}

beforeEach(() => {
  originalTitle = document.title
  frameWidth = 1920
  selectedSession = 's-test' as SessionId
  selectedSessionTitle = undefined
  workspacesReady = true
  observers = []
  animationFrames = new Map()
  nextFrame = 1
  vi.stubEnv('DSH_CLIENT_TITLE', undefined)
  vi.stubGlobal('ResizeObserver', ResizeObserverStub)
  foldedLandscape = createSnapshotStore(false)
  sidebarOccupied = createSnapshotStore(true)
  vi.stubGlobal('matchMedia', () => ({ matches: false }))
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
    const id = nextFrame++
    animationFrames.set(id, callback)
    return id
  })
  vi.stubGlobal('cancelAnimationFrame', (id: number) => { animationFrames.delete(id) })
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(() => ({
    width: frameWidth, height: 1080, top: 0, left: 0, right: frameWidth, bottom: 1080,
    x: 0, y: 0, toJSON: () => ({}),
  }))
  const captured = new WeakMap<Element, number>()
  replaceProperty(Element.prototype, 'setPointerCapture', function (this: Element, id: number) { captured.set(this, id) })
  replaceProperty(Element.prototype, 'releasePointerCapture', function (this: Element) { captured.delete(this) })
  replaceProperty(Element.prototype, 'hasPointerCapture', function (this: Element, id: number) { return captured.get(this) === id })
})

afterEach(() => {
  try {
    cleanup()
  } finally {
    delete document.documentElement.dataset.platform
    for (const restore of restoreProperties.splice(0).reverse()) restore()
    document.title = originalTitle
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
  }
})

describe('AppFrame', () => {
  it('gives the centre the full width while no plugin occupies the sidebar', () => {
    sidebarOccupied.set(false)
    const { frame, sidebarOwner } = mountFrame()
    expect(tracks(frame)).toEqual({ center: 'minmax(0, 1fr)', sidebar: 0 })
    expect(frame.querySelector('[data-dragging], [class*="handle"]')).toBeNull()
    expect(sidebarOwner()).toMatchObject({ collapsed: true, drawer: false })
    resize(600)
    expect(tracks(frame).sidebar).toBe(0)
    expect(frame.hasAttribute('data-sidebar-drawer')).toBe(false)
    expect(frame.querySelector('[data-shell-leading]')).toBeNull()
    act(() => { sidebarOccupied.set(true) })
    resize(1920)
    expect(tracks(frame).sidebar).toBeGreaterThan(0)
  })

  it('renders owner props for the sidebar and the rightbar slot hosted in the editor canvas', () => {
    const { frame, rightOwner, sidebarOwner, slotCalls } = mountFrame()
    expect(tracks(frame)).toEqual({ center: 'minmax(0, 1fr)', sidebar: 280 })
    expect(sidebarOwner()).toEqual({ collapsed: false, width: 280, drawer: false, animating: false })
    // No editor canvas is registered in this jsdom: the rightbar slot is still
    // rendered (it is the panel React tree), just not mounted anywhere yet.
    expect(rightOwner()).toEqual({ width: 864, viewportWidth: 1920, canShow: true })
    expect(slotCalls.find(c => c.key === 'main')).toEqual({ key: 'main', props: {}, options: { entryKey: 'conversation' } })
    expect(frame.querySelector('[data-frame-sidebar]')).not.toBeNull()
    expect(frame.querySelector('[data-frame-center]')).not.toBeNull()
  })

  it('renders the column and bottom outlets without a current Session', () => {
    selectedSession = undefined
    const { frame, getByTestId } = mountFrame()
    expect(getByTestId('main-content').getAttribute('data-entry-key')).toBe('conversation')
    expect(getByTestId('sidebar-content')).toBeTruthy()
    expect(getByTestId('shell.bottom-content').parentElement?.hasAttribute('data-shell-bottom')).toBe(true)
    expect(tracks(frame).sidebar).toBe(280)
  })

  it('portals the rightbar slot into the registered editor canvas (never inline)', () => {
    const canvas = document.createElement('div')
    canvas.className = 'dsh-rightbar-canvas'
    document.body.append(canvas)
    const bridge = { rightbar: canvas, subscribe: () => () => {}, setRightbar: () => {} }
    ;(globalThis as { __DSH_IDE_CANVAS__?: unknown }).__DSH_IDE_CANVAS__ = bridge
    try {
      const { frame, getByTestId, unmount } = mountFrame()
      expect(getByTestId('rightbar-content')).toBeTruthy()
      expect(canvas.querySelector('[data-dsh-canvas-slot="rightbar"]')).not.toBeNull()
      expect(canvas.querySelector('[data-testid="rightbar-content"]')).not.toBeNull()
      expect(frame.querySelector('[data-dsh-canvas-slot="rightbar"]')).toBeNull()
      unmount()
    } finally {
      delete (globalThis as { __DSH_IDE_CANVAS__?: unknown }).__DSH_IDE_CANVAS__
      canvas.remove()
    }
  })

  it('renders both occupants before workspace baselines settle', () => {
    workspacesReady = false
    const { getByTestId } = mountFrame()
    expect(getByTestId('main-content').getAttribute('data-entry-key')).toBe('conversation')
    expect(getByTestId('sidebar-content')).toBeTruthy()
  })

  it.each([1920, 390])('keeps Windows caption controls mounted at %ipx with a zero-width collapsed column', (width) => {
    document.documentElement.setAttribute('data-windows-titlebar', '')
    try {
      const { frame, instance, sidebarOwner, getByTestId, queryByTestId } = mountFrame()
      if (width < 1024) resize(width)
      else act(() => { instance.actions.toggleSidebar() })
      expect(tracks(frame).sidebar).toBe(0)
      expect(sidebarOwner()).toMatchObject({ collapsed: true, width: 0, drawer: false })
      expect(getByTestId('sidebar-content')).toBeTruthy()
      expect(getByTestId('sidebar-content').closest('[inert]')).toBeNull()
      expect(queryByTestId('shell.leading-content')).toBeNull()
    } finally {
      document.documentElement.removeAttribute('data-windows-titlebar')
    }
  })

  it('keeps the closed sidebar mounted at its 56px rail without a handle', () => {
    const { frame, instance, sidebarOwner, getByTestId, queryByTestId } = mountFrame()
    act(() => { instance.actions.toggleSidebar() })
    expect(tracks(frame).sidebar).toBe(56)
    expect(sidebarOwner()).toEqual({ collapsed: true, width: 56, drawer: false, animating: true })
    expect(getByTestId('sidebar-content')).toBeTruthy()
    expect(frame.querySelector('[data-dragging], [class*="handle"]')).toBeNull()
    expect(queryByTestId('shell.leading-content')).toBeNull()
  })

  it('mounts the shell.leading seat only while the darwin collapse hides the column', () => {
    document.documentElement.dataset.platform = 'darwin'
    const { frame, instance, sidebarOwner, queryByTestId } = mountFrame()
    expect(queryByTestId('shell.leading-content')).toBeNull()
    act(() => { instance.actions.toggleSidebar() })
    expect(tracks(frame).sidebar).toBe(0)
    expect(sidebarOwner()).toEqual({ collapsed: true, width: 0, drawer: false, animating: true })
    expect(frame.querySelector('[data-shell-leading]')).not.toBeNull()
    expect(queryByTestId('shell.leading-content')).toBeTruthy()
    act(() => { instance.actions.toggleSidebar() })
    expect(queryByTestId('shell.leading-content')).toBeNull()
  })

  it('switches only the keyed main outlet when the active panel changes', () => {
    selectedSessionTitle = 'Session title'
    const { instance, frame, slotCalls, getByTestId } = mountFrame()
    const layoutInfo = instance.getSnapshot().layoutInfo
    for (const panelId of ['panel-a' as MainPanelId, 'panel-b' as MainPanelId, null]) {
      slotCalls.length = 0
      act(() => { instance.actions.selectPanel(panelId) })
      expect(slotCalls).toEqual([{ key: 'main', props: {}, options: { entryKey: panelId ?? 'conversation' } }])
      expect(getByTestId('main-content').getAttribute('data-entry-key')).toBe(panelId ?? 'conversation')
      expect(instance.getSnapshot().panelInfo).toEqual({ activePanelId: panelId })
      expect(tracks(frame).sidebar).toBe(280)
    }
  })
})

describe('AppFrame two-column solve (LY-1 / LY-4)', () => {
  it('centers the sidebar while folded in landscape and restores its width without remounting', () => {
    frameWidth = 951
    const { frame, instance, sidebarOwner, getByTestId, unmount } = mountFrame()
    act(() => { instance.actions.setSidebar(360); instance.actions.toggleSidebar() })
    const sidebar = getByTestId('sidebar-content')
    expect(tracks(frame).sidebar).toBe(360)
    fireEvent.transitionEnd(frame, { propertyName: 'grid-template-columns' })
    act(() => { foldedLandscape.set(true) })
    expect(tracks(frame).sidebar).toBe(475.5)
    expect(frame.dataset.animating).toBe('true')
    expect(sidebarOwner()).toEqual({ collapsed: false, width: 475.5, drawer: false, animating: true })
    expect(frame.querySelector('[data-dragging], [class*="handle"]')).toBeNull()
    expect(getByTestId('sidebar-content')).toBe(sidebar)
    act(() => { instance.actions.toggleSidebar() })
    expect(tracks(frame).sidebar).toBe(56)
    resize(767)
    expect(frame.dataset.animating).toBeUndefined()
    act(() => { instance.actions.toggleSidebar() })
    expect(sidebarOwner()).toEqual({ collapsed: false, width: 360, drawer: true, animating: true })
    resize(951)
    act(() => { instance.actions.toggleSidebar() })
    expect(tracks(frame).sidebar).toBe(475.5)
    fireEvent.transitionEnd(frame, { propertyName: 'grid-template-columns' })
    act(() => { foldedLandscape.set(false) })
    expect(tracks(frame).sidebar).toBe(360)
    expect(frame.dataset.animating).toBe('true')
    expect(frame.querySelector('[data-dragging], [class*="handle"]')).not.toBeNull()
    expect(instance.getSnapshot().layoutInfo.sidebar).toBe(360)
    unmount()
  })

  it('measures the frame, not the window, before choosing the first-open rightbar preference', () => {
    frameWidth = 1000
    const { instance, rightOwner } = mountFrame(1920)
    expect(instance.getSnapshot().layoutInfo.viewportWidth).toBe(1000)
    expect(rightOwner()).toEqual({ width: 450, viewportWidth: 1000, canShow: true })
    act(() => { instance.actions.openRightbar(true, false) })
    expect(instance.getSnapshot().layoutInfo.rightbar).toBe(450)
    resize(1920)
    expect(rightOwner().width).toBe(450)
  })

  it('auto-collapses only below 1024px and preserves the wide sidebar preference', () => {
    const { frame, instance } = mountFrame()
    act(() => { instance.actions.setSidebar(400) })
    resize(1024)
    expect(tracks(frame).sidebar).toBe(400)
    resize(1023)
    expect(tracks(frame).sidebar).toBe(56)
    act(() => { instance.actions.toggleSidebar() })
    expect(tracks(frame).sidebar).toBe(400)
    resize(980)
    expect(tracks(frame).sidebar).toBe(400)
    act(() => { instance.actions.toggleSidebar() })
    expect(tracks(frame).sidebar).toBe(56)
    resize(1920)
    expect(tracks(frame).sidebar).toBe(400)
  })

  it('re-expands a wide-closed sidebar at the default width while narrow', () => {
    const { frame, instance } = mountFrame()
    act(() => { instance.actions.toggleSidebar() })
    resize(980)
    act(() => { instance.actions.toggleSidebar() })
    expect(tracks(frame).sidebar).toBe(280)
    expect(instance.getSnapshot().layoutInfo.sidebar).toBe(0)
  })

  it('eases tracks only across a discrete toggle, never for viewport updates', () => {
    const { frame, instance } = mountFrame()
    expect(frame.dataset.animating).toBeUndefined()
    resize(1600)
    expect(frame.dataset.animating).toBeUndefined()
    act(() => { instance.actions.toggleSidebar() })
    expect(frame.dataset.animating).toBe('true')
    act(() => { frame.dispatchEvent(Object.assign(new Event('transitionend'), { propertyName: 'left' })) })
    expect(frame.dataset.animating).toBe('true')
    act(() => { frame.dispatchEvent(Object.assign(new Event('transitionend'), { propertyName: 'grid-template-columns' })) })
    expect(frame.dataset.animating).toBeUndefined()
  })

  it('lands the responsive auto-collapse instantly, keeping user toggles eased', () => {
    const { frame, instance } = mountFrame()
    resize(900)
    expect(frame.dataset.sidebarCollapsed).toBe('true')
    expect(frame.dataset.animating).toBeUndefined()
    act(() => { instance.actions.toggleSidebar() })
    expect(frame.dataset.animating).toBe('true')
  })

  it('skips drawer entry motion from a collapsed rail while retaining explicit toggle motion', () => {
    const { frame, instance } = mountFrame()
    resize(768)
    expect(frame.dataset.sidebarInstant).toBeUndefined()
    resize(767)
    expect(frame.dataset.sidebarInstant).toBe('true')
    resize(766)
    expect(frame.dataset.sidebarInstant).toBe('true')
    act(() => { instance.actions.toggleSidebar() })
    expect(frame.dataset.sidebarInstant).toBeUndefined()
    act(() => { instance.actions.toggleSidebar() })
    expect(frame.dataset.sidebarInstant).toBeUndefined()
    resize(768)
    resize(767)
    expect(frame.dataset.sidebarInstant).toBe('true')
  })

  it('retains drawer entry motion when resizing an expanded sidebar', () => {
    const { frame } = mountFrame()
    resize(767)
    expect(frame.dataset.sidebarCollapsed).toBe('true')
    expect(frame.dataset.sidebarInstant).toBeUndefined()
  })
})

describe('AppFrame pointer resizing (mirrored: the handle is on the sidebar left edge)', () => {
  it('widens when dragged left (setSidebar(base - dx)) and narrows when dragged right', () => {
    const { frame, instance } = mountFrame()
    const handle = sidebarHandle(frame)
    pointer(handle, 'pointerdown', 1640)
    expect(frame.dataset.dragging).toBe('true')
    pointer(handle, 'pointermove', 1580)
    pointer(handle, 'pointermove', 1540)
    expect(animationFrames.size).toBe(1)
    act(flushFrames)
    expect(tracks(frame).sidebar).toBe(380)
    pointer(handle, 'pointermove', 1520)
    act(flushFrames)
    expect(tracks(frame).sidebar).toBe(400)
    pointer(handle, 'pointerup', 1520)
    expect(instance.getSnapshot().layoutInfo.sidebar).toBe(400)
    expect(frame.dataset.dragging).toBeUndefined()
    expect(handle.hasPointerCapture(1)).toBe(false)
  })

  it('clamps the mirrored drag to the sidebar contract range', () => {
    const { frame, instance } = mountFrame()
    const handle = sidebarHandle(frame)
    drag(handle, 1640, 1000)
    expect(instance.getSnapshot().layoutInfo.sidebar).toBe(420)
    drag(handle, 1500, 1900)
    expect(instance.getSnapshot().layoutInfo.sidebar).toBe(264)
  })

  it('places the handle on the sidebar left border', () => {
    const { frame } = mountFrame()
    expect(sidebarHandle(frame).style.left).toBe('1640px')
    resize(1200)
    expect(sidebarHandle(frame).style.left).toBe('920px')
  })

  it('tells the sidebar its width eases with the tracks only outside a drag', () => {
    const { frame, instance, sidebarOwner } = mountFrame()
    expect(sidebarOwner().animating).toBe(false)
    act(() => { instance.actions.toggleSidebar() })
    act(() => { instance.actions.toggleSidebar() })
    expect(frame.hasAttribute('data-animating')).toBe(true)
    expect(sidebarOwner().animating).toBe(true)
    pointer(sidebarHandle(frame), 'pointerdown', 1640)
    expect(frame.hasAttribute('data-animating')).toBe(true)
    expect(sidebarOwner().animating).toBe(false)
  })

  it('commits the pointerup coordinate and cancels its pending animation frame', () => {
    const { frame, instance } = mountFrame()
    const handle = sidebarHandle(frame)
    pointer(handle, 'pointerdown', 1640)
    pointer(handle, 'pointermove', 1600)
    pointer(handle, 'pointerup', 1560)
    expect(instance.getSnapshot().layoutInfo.sidebar).toBe(360)
    expect(animationFrames.size).toBe(0)
    act(flushFrames)
    expect(instance.getSnapshot().layoutInfo.sidebar).toBe(360)
  })

  it('ignores uncaptured motion, secondary buttons, and a second pointer', () => {
    const { frame, instance } = mountFrame()
    const handle = sidebarHandle(frame)
    pointer(handle, 'pointermove', 1500, 9)
    pointer(handle, 'pointerup', 1500, 9)
    pointer(handle, 'pointercancel', 1500, 9)
    pointer(handle, 'pointerdown', 1500, 9, 2)
    expect(frame.dataset.dragging).toBeUndefined()
    pointer(handle, 'pointerdown', 1640)
    pointer(handle, 'pointerdown', 1500, 9)
    pointer(handle, 'pointermove', 1500, 9)
    pointer(handle, 'pointerup', 1500, 9)
    expect(animationFrames.size).toBe(0)
    expect(instance.getSnapshot().layoutInfo.sidebar).toBe(280)
    pointer(handle, 'pointerup', 1620)
    expect(instance.getSnapshot().layoutInfo.sidebar).toBe(300)
  })

  it.each(['pointercancel', 'lostpointercapture'])('ends %s without committing queued motion', (event) => {
    const { frame, instance } = mountFrame()
    const handle = sidebarHandle(frame)
    pointer(handle, 'pointerdown', 1640)
    pointer(handle, 'pointermove', 1580)
    if (event === 'lostpointercapture') handle.releasePointerCapture(1)
    pointer(handle, event, 1580)
    act(flushFrames)
    expect(instance.getSnapshot().layoutInfo.sidebar).toBe(280)
    expect(animationFrames.size).toBe(0)
    expect(frame.dataset.dragging).toBeUndefined()
    expect(handle.hasPointerCapture(1)).toBe(false)
  })

  it('cancels a pending drag when the sidebar collapses', () => {
    const { frame, instance, unmount } = mountFrame()
    const handle = sidebarHandle(frame)
    pointer(handle, 'pointerdown', 1640)
    pointer(handle, 'pointermove', 1500)
    act(() => { instance.actions.toggleSidebar() })
    const settled = instance.getSnapshot()
    act(flushFrames)
    expect(instance.getSnapshot()).toBe(settled)
    expect(instance.getSnapshot().layoutInfo.sidebar).toBe(0)
    expect(animationFrames.size).toBe(0)
    expect(handle.hasPointerCapture(1)).toBe(false)
    expect(frame.dataset.dragging).toBeUndefined()
    unmount()
  })
})

describe('AppFrame frame measurement lifecycle', () => {
  it('coalesces observer reports and publishes the latest frame measurement', () => {
    const { instance, rightOwner } = mountFrame()
    const observer = observers.at(-1)!
    act(() => {
      frameWidth = 900
      observer.fire()
      frameWidth = 1200
      observer.fire()
    })
    expect(animationFrames.size).toBe(1)
    expect(instance.getSnapshot().layoutInfo.viewportWidth).toBe(1920)
    act(flushFrames)
    expect(instance.getSnapshot().layoutInfo.viewportWidth).toBe(1200)
    expect(rightOwner().viewportWidth).toBe(1200)
    expect(instance.getSnapshot().layoutInfo.rightbar).toBeNull()
  })

  it('retains the last positive measurement while the frame is hidden', () => {
    const { instance, rightOwner } = mountFrame()
    resize(0)
    expect(instance.getSnapshot().layoutInfo.viewportWidth).toBe(1920)
    expect(rightOwner().viewportWidth).toBe(1920)
  })

  it('disconnects the observer and prevents queued or late reports after unmount', () => {
    const { instance, unmount } = mountFrame()
    const observer = observers.at(-1)!
    frameWidth = 800
    act(() => { observer.fire() })
    expect(animationFrames.size).toBe(1)
    unmount()
    expect(observer.disconnected).toBe(true)
    expect(animationFrames.size).toBe(0)
    act(() => { observer.fire(); flushFrames() })
    expect(instance.getSnapshot().layoutInfo.viewportWidth).toBe(1920)
    expect(animationFrames.size).toBe(0)
  })
})

describe('sidebar drawer (enters from the right edge)', () => {
  it('cancels an unfinished drawer toggle animation at the rail breakpoint', () => {
    frameWidth = 390
    const { frame, instance } = mountFrame()
    act(() => { instance.actions.toggleSidebar() })
    expect(frame.hasAttribute('data-animating')).toBe(true)
    resize(768)
    expect(frame.hasAttribute('data-animating')).toBe(false)
  })

  it('keeps the main content at full width while opening and closing the retained drawer', () => {
    frameWidth = 390
    const { frame, instance, sidebarOwner, getByTestId } = mountFrame()
    const sidebar = getByTestId('sidebar-content')
    const main = getByTestId('main-content')
    const leading = getByTestId('shell.leading-content')
    expect(tracks(frame).sidebar).toBe(0)
    expect(sidebarOwner()).toEqual({ collapsed: true, width: 280, drawer: true, animating: false })
    expect(sidebar.parentElement?.hasAttribute('inert')).toBe(true)
    const mask = frame.querySelector('[data-sidebar-mask]')
    expect(mask).not.toBeNull()
    fireEvent.click(mask!)
    expect(sidebarOwner().collapsed).toBe(true)
    act(() => { instance.actions.toggleSidebar() })
    expect(tracks(frame).sidebar).toBe(0)
    expect(sidebarOwner().collapsed).toBe(false)
    expect(sidebar.parentElement?.hasAttribute('inert')).toBe(false)
    expect(main.closest('[inert]')).not.toBeNull()
    expect(leading.closest('[inert]')).not.toBeNull()
    expect(frame.querySelector('[data-dragging], [class*="handle"]')).toBeNull()
    fireEvent.click(mask!)
    expect(sidebarOwner().collapsed).toBe(true)
    expect(main.closest('[inert]')).toBeNull()
    expect(getByTestId('sidebar-content')).toBe(sidebar)
    expect(getByTestId('main-content')).toBe(main)
    expect(getByTestId('shell.leading-content')).toBe(leading)
    expect(frame.querySelector('[data-sidebar-mask]')).toBe(mask)
  })

  it('closes the drawer on navigation and restores the rail at 768px', () => {
    frameWidth = 767
    const { frame, instance, sidebarOwner } = mountFrame()
    act(() => { instance.actions.toggleSidebar() })
    act(() => { instance.actions.selectPanel('plugins' as MainPanelId) })
    expect(sidebarOwner().collapsed).toBe(true)
    act(() => { instance.actions.toggleSidebar() })
    resize(768)
    expect(sidebarOwner()).toEqual({ collapsed: true, width: 56, drawer: false, animating: false })
    expect(tracks(frame).sidebar).toBe(56)
    resize(767)
    expect(sidebarOwner().collapsed).toBe(true)
    expect(tracks(frame).sidebar).toBe(0)
  })
})
