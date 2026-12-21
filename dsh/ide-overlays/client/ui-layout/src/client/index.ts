/**
 * Layout plugin, browser half: one register() call contributes AppFrame into
 * the runtime's built-in 'root' slot and, in the same breath, declares the
 * child slots (declaration = exclusive render authority), seats the
 * layout store (panel geometry, whose widths persist in localStorage), and
 * wires the panel-action service face.
 * ctx.layout selects the main panel and controls column geometry; Session
 * selection belongs to the Session Controller. A second effect seats the theme
 * presenter, which projects ctx.theme snapshots onto document.body.
 *
 * R-16: this file is the **render outlet only**. `AppFrame.tsx` is a whole-file
 * fork that portals the six slots into IDE canvases; the service face below
 * (`provide('layout')`, panel-info root hook, shortcut registration) is
 * upstream's and must not be re-implemented — `ctx.layout` stays the single
 * owner of panel selection and column geometry.
 */
import type { Context as ClientContext } from '@deepseek-ai/cordis'
import { createSnapshotStore } from '@deepseek-ai/dsh-client-store'
import type {} from '@deepseek-ai/dsh-client-locale/client'
import type {} from '@deepseek-ai/dsh-client-ui-renderer/client'
import type {} from '@deepseek-ai/dsh-client-ui-session/client'
import type {} from '@deepseek-ai/dsh-client-ui-theme/client'
import type { HostObservable, SnapshotSelectorHook } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { PanelInfo } from './service.ts'
import { AppFrame } from './AppFrame.tsx'
import type { AppFrameInjected } from './AppFrame.tsx'
import { resolveSidebarCollapsed } from './columns.ts'
import { createLayoutStore, LAYOUT_WIDTHS_STORAGE_KEY, saveLayoutWidths } from './stores.ts'
import { LayoutController } from './service.ts'
import type { ShortcutCommandId } from '@deepseek-ai/dsh-client-shortcuts/client'
import { en, ja, es, fr, de, ru, pt, zh } from './shortcut-locales.ts'
import { ThemePresenter } from './theme-presenter.ts'

// Contract exports only (export-convergence rule: cross-package consumers
// keep a symbol exported; test-only/package-internal symbols live off /src).
// ILayout: the ctx.layout face consumers and test fakes type against.
// OwnerShare contracts below are the render-side halves registrants compose
// against; the frame components and the store factory are package-internal.
export { LayoutController } from './service.ts'
export type { ILayout, MainPanelId, PanelInfo } from './service.ts'

/** Selector hook over root-scoped panel selection. */
export type UsePanelInfo = SnapshotSelectorHook<PanelInfo>

declare module '@deepseek-ai/cordis' {
  interface Context {
    /** The outward face only; the concrete service stays inside this plugin. */
    layout: import('./service.ts').ILayout
  }
}

declare module '@deepseek-ai/dsh-client-ui-slots/client' {
  interface LocaleNamespaceMap {
    /** Layout keyboard command labels. */
    'shortcuts.layout': keyof typeof zh
  }

  interface GlobalStandardProps {
    /** Subscribe to the selected main panel independently of parent renders. */
    usePanelInfo: UsePanelInfo
  }

  interface SlotMap {
    // The 'root' entry itself is the runtime's built-in slot (declared
    // there); these are the frame's children, declared by the same
    // register() call that contributes AppFrame. Session owners never pass
    // sessionId: the framework injects it as a standard prop.
    /**
     * The whole left column. OCCUPIED by ui-sidebar's SidebarRoot, which
     * declares the workspace and settings seats inside it — registering here
     * replaces the navigation column outright rather than adding to it, and
     * the seats it declares disappear with it. To add something to the
     * sidebar, register into one of those inner seats instead.
     *
     * The occupant receives the frame's collapsed state, width and drawer mode.
     * Drawer content stays mounted while hidden; other browser columns retain
     * a compact control rail while collapsed.
     */
    'sidebar': { kind: 'single'; scope: 'root'; owner: SidebarOwnerProps }
    /**
     * Central panel selected by sidebar entry id. The reserved `conversation`
     * key hosts the Conversation; other keys receive no Session binding.
     */
    'main': { kind: 'keyed'; scope: 'root' }
    /**
     * The right column: a track the centre makes room for, or nothing. OCCUPIED
     * by the right Sidebar, which uses the resolved column width in normal
     * mode and covers the viewport in fullscreen, retaining the wide-screen
     * column reservation underneath.
     *
     * Whether the panel is shown, and whether it takes a track, is the
     * occupant's own recorded business — it reports the composition of its
     * expanded and presentation state through `ctx.layout`, and the frame sizes
     * the track and places the resize handle from that. The expand control is
     * not this column's: it is a button in the conversation header. The root
     * occupant decides when to render its Session-bound content.
     */
    'rightbar': { kind: 'single'; scope: 'root'; owner: RightbarOwnerProps }
    /**
     * Full-width bottom content below all three columns. Its rendered height
     * reduces the columns' available height; empty content reserves no space.
     * The occupant owns its height, visibility, and controls. It receives no
     * Session binding and remains mounted across main-panel navigation.
     */
    'shell.bottom': { kind: 'single'; scope: 'root' }
    /**
     * Frame-wide floating layer, above every column and outside their scroll
     * containers. Deliberately generic and unowned by any feature: a badge, a
     * toast stack or a status pill all belong here, and entries order among
     * themselves. The layer itself is click-through — entries opt back into
     * pointer events — so an occupant never blocks the app underneath.
     *
     * This is the additive seat for a frame-wide surface of your own: a fresh
     * `id` is added beside the shipped entries instead of replacing them.
     */
    'shell.overlay': { kind: 'list'; scope: 'root' }
    /**
     * Window-chrome seat at the frame's top-left, over every main panel.
     * Mounted for narrow drawers and collapsed macOS desktop sidebars. macOS
     * traffic lights sit before it outside native fullscreen; browser controls
     * start at the frame edge.
     * OCCUPIED by ui-sidebar's reopen/New Session controls.
     *
     * While the seat is mounted the frame publishes
     * `--dsh-frame-leading-clearance` (the inline inset the seat's band
     * occupies, measured from the frame's left edge); a main panel whose
     * content reaches the top-left corner pads by it so nothing lands under
     * the lights or the controls.
     */
    'shell.leading': { kind: 'single'; scope: 'root' }
  }
}

// OwnerShare contracts — the render-side share the slot owner supplies at
// renderSlot. Registrants IMPORT these and compose their full component props
// from the framework-derived shares. Conversation business state and actions arrive through
// framework-standard hooks and each registrant's inject face, not owner props.

/** Sidebar owner share: live column state from the frame's concession solve. */
export interface SidebarOwnerProps {
  /** True when closed; a drawer is hidden, while other browser columns retain a rail. */
  collapsed: boolean
  /** Rendered sidebar width in px; a hidden drawer retains its expanded width. */
  width: number
  /** Present the retained sidebar content as an overlay drawer. */
  drawer: boolean
  /**
   * True while the frame eases its column tracks after a collapse, expand, or fold change, and false during a
   * resize drag or a viewport change; a sidebar that sets its own width eases it on the same curve meanwhile.
   */
  animating: boolean
}

/** Right column owner share: resolved normal geometry and opening eligibility. */
export interface RightbarOwnerProps {
  /** Resolved normal panel width in px, not the saved preference; zero if it cannot fit. */
  width: number
  /** Current frame width in px. */
  viewportWidth: number
  /**
   * Whether a normal right panel can retain 300px beside a 400px center.
   * Before a narrow opening, includes the space from collapsing the left sidebar.
   */
  canShow: boolean
}

/** Required services (cordis fiber inject — the loader passes all module exports as an object plugin). */
export const inject = ['slots', 'theme', 'locale', 'shortcuts']

/**
 * Client plugin body: provide ctx.layout, then one register() call — AppFrame
 * into 'root' with its child-slot declarations, the layout store seat,
 * and the shared root instance supplying commands and the panel-info source.
 * @param ctx - client root context.
 */
export function apply(ctx: ClientContext): void {
  ctx.effect(() => ctx.locale.register('shortcuts.layout', { zh, en, ja, es, fr, de, ru, pt }), 'layout: command labels')
  const t = ctx.locale.bind('shortcuts.layout')

  ctx.effect(() => {
    // Headless profiles can instantiate client registrations without browser media APIs.
    const query = typeof matchMedia === 'function'
      ? matchMedia('(device-posture: folded) and (orientation: landscape)') : undefined
    const foldedLandscape: HostObservable<boolean> = {
      getSnapshot: () => query?.matches ?? false,
      subscribe: (listener) => {
        query?.addEventListener('change', listener)
        return () => { query?.removeEventListener('change', listener) }
      },
    }
    const savedWidths = createSnapshotStore<unknown>(null, { persist: { name: LAYOUT_WIDTHS_STORAGE_KEY } })
    const handle = createLayoutStore(savedWidths.getSnapshot())
    const instance = handle.create()
    const store: typeof handle = { ...handle, create: () => instance }
    const disposeWidths = saveLayoutWidths(instance, savedWidths)
    const retainMainPanels = (): void => {
      instance.actions.retainMainPanels(ctx.slots.entries('main').flatMap(entry =>
        entry.options.key === undefined ? [] : [entry.options.key]))
    }
    const panelInfo: HostObservable<PanelInfo> = {
      getSnapshot: () => instance.getSnapshot().panelInfo,
      subscribe: listener => instance.subscribe(listener),
    }
    const sidebarOccupied: HostObservable<boolean> = {
      getSnapshot: () => ctx.slots.entries('sidebar').length > 0,
      subscribe: listener => ctx.slots.subscribe('sidebar', listener),
    }
    // Surfaces outside the frame (the conversation header's corner seat) draw
    // their own open/close control; it follows the same collapse solve the
    // frame uses, so the two can never disagree.
    const sidebarCollapsed: HostObservable<boolean> = {
      getSnapshot: () => resolveSidebarCollapsed(instance.getSnapshot().layoutInfo, sidebarOccupied.getSnapshot()),
      subscribe: (listener) => {
        const stopLayout = instance.subscribe(listener)
        const stopSlots = ctx.slots.subscribe('sidebar', listener)
        return () => {
          stopLayout()
          stopSlots()
        }
      },
    }
    const layout = new LayoutController(instance.actions, id =>
      ctx.slots.entries('main').some(entry => entry.options.key === id), panelInfo, sidebarCollapsed)
    const disposePanelInfo = ctx.slots.provideRoot({ hooks: { panelInfo: layout.panelInfo } })
    const disposeService = ctx.reflect.provide('layout', layout)
    const disposeRegistration = ctx.slots.register({
      name: 'root',
      locale: 'common',
      children: {
        'sidebar': { kind: 'single', scope: 'root' },
        'main': { kind: 'keyed', scope: 'root' },
        'rightbar': { kind: 'single', scope: 'root' },
        'shell.bottom': { kind: 'single', scope: 'root' },
        'shell.overlay': { kind: 'list', scope: 'root' },
        'shell.leading': { kind: 'single', scope: 'root' },
      },
      store,
      inject: (): AppFrameInjected => ({ hooks: { foldedLandscape, sidebarOccupied } }),
    }, AppFrame)
    const disposeShortcut = ctx.shortcuts.register({
      id: 'sidebar.left.toggle' as ShortcutCommandId, label: () => t('toggle'), aliases: ['sidebar', 'toggle left sidebar'],
      defaults: {
        'desktop:macos': { code: 'KeyB', modifiers: ['primary'] },
        'desktop:windows': { code: 'KeyB', modifiers: ['primary'] },
        'desktop:linux': { code: 'KeyB', modifiers: ['primary'] },
        'web:macos': { code: 'KeyB', modifiers: ['primary', 'alt'] },
        'web:windows': { code: 'KeyB', modifiers: ['primary', 'alt'] },
      },
      regions: ['page', 'editable'], modals: ['sidebar'],
      resolve: ({ modal }) => modal !== null && modal !== 'sidebar'
        ? { status: 'pass' }
        : { status: 'handled', run: () => { layout.toggleSidebar() } },
    })
    const disposePanels = ctx.slots.subscribe('main', retainMainPanels)
    retainMainPanels()
    return () => {
      disposeShortcut()
      layout.dispose()
      disposePanels()
      disposeRegistration()
      disposePanelInfo()
      disposeWidths()
      // provide()'s disposer settles asynchronously; teardown is synchronous fire-and-forget.
      void disposeService()
    }
  }, 'ui-layout: service + root registration')

  // Theme presentation: pure DOM writes from resolved snapshots — initial
  // state through the getter once, then event-driven only; no React path.
  ctx.effect(() => {
    const presenter = new ThemePresenter()
    presenter.start()
    type IdeThemeBridge = {
      subscribe?(listener: () => void): () => void
      applyHostPreference?(preference: 'light' | 'dark' | 'system'): void
      getRoots?(): readonly HTMLElement[]
    }
    // DSH-IDE (WB-Q4): the IDE rewrites DSH global CSS onto its theme hosts, so
    // the tokens ThemePresenter writes to document.body must also reach every
    // bridge root (host box, rightbar canvas, floating portal, adopted portals).
    // Mirror only the custom properties / dark attribute the presenter owns.
    const mirrored = new Map<HTMLElement, string[]>()
    const mirrorRoots = (): void => {
      const bridge = (globalThis as { __DSH_IDE_THEME__?: IdeThemeBridge }).__DSH_IDE_THEME__
      const roots = bridge?.getRoots?.() ?? []
      const bodyStyle = document.body.style
      const source = document.documentElement.getAttribute('data-ds-theme-source')
      const colorScheme = document.documentElement.style.colorScheme
      const dark = document.body.hasAttribute('data-ds-dark-theme')
      for (const root of roots) {
        const previous = mirrored.get(root)
        if (previous) for (const name of previous) root.style.removeProperty(name)
        const next: string[] = []
        for (let index = 0; index < bodyStyle.length; index++) {
          const name = bodyStyle.item(index)
          if (!name.startsWith('--')) continue
          root.style.setProperty(name, bodyStyle.getPropertyValue(name))
          next.push(name)
        }
        mirrored.set(root, next)
        root.toggleAttribute('data-ds-dark-theme', dark)
        if (source === null) root.removeAttribute('data-ds-theme-source')
        else root.setAttribute('data-ds-theme-source', source)
        root.style.colorScheme = colorScheme
      }
      for (const root of [...mirrored.keys()]) {
        if (!roots.includes(root)) {
          const previous = mirrored.get(root)
          if (previous) for (const name of previous) root.style.removeProperty(name)
          root.removeAttribute('data-ds-dark-theme')
          root.removeAttribute('data-ds-theme-source')
          root.style.colorScheme = ''
          mirrored.delete(root)
        }
      }
    }
    const paint = (snapshot = ctx.theme.getTheme()) => {
      presenter.apply(snapshot)
      mirrorRoots()
      // DSH Appearance owns workbench chrome: push the preference across the IDE bridge.
      const preference = snapshot.preference === 'light' || snapshot.preference === 'dark' || snapshot.preference === 'system'
        ? snapshot.preference
        : snapshot.active.colorScheme
      try {
        (globalThis as { __DSH_IDE_THEME__?: IdeThemeBridge }).__DSH_IDE_THEME__
          ?.applyHostPreference?.(preference)
      } catch {
        /* bridge optional outside IDE */
      }
    }
    paint()
    const off = ctx.on('theme/change', paint)
    // Roots change and workbench colorScheme flips both notify here; ThemePresenter
    // resolves Host `system` against the bridge so AuxBar panels stay opaque.
    const bridge = (globalThis as { __DSH_IDE_THEME__?: IdeThemeBridge }).__DSH_IDE_THEME__
    const offRoots = bridge?.subscribe?.(() => { paint() })
    return () => {
      off()
      offRoots?.()
      presenter.dispose()
      for (const root of mirrored.keys()) {
        const previous = mirrored.get(root)
        if (previous) for (const name of previous) root.style.removeProperty(name)
        root.removeAttribute('data-ds-dark-theme')
        root.removeAttribute('data-ds-theme-source')
        root.style.colorScheme = ''
      }
      mirrored.clear()
    }
  }, 'ui-layout: theme presenter')
}
