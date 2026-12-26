/**
 * The plugin's wiring, and its removal when the plugin goes.
 *
 * The registry and the navigation controller are real, because "provided"
 * means what those faces do; the slot, locale, frame, and resource faces are
 * recorders, because what matters here is what was handed to them — two seats
 * over one store, the guide's body under its own id, the frame reports, the
 * on-screen Session — and that every registration is gone after dispose, which
 * is what makes a reload safe. The seats' components have their own specs.
 */
import { describe, expect, it, onTestFinished, vi } from 'vitest'
import { Context } from '@deepseek-ai/cordis'
import { MenuRegistry } from '@deepseek-ai/dsh-client-ui-context-menu/src/client/registry.ts'
import { IconCloseOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives/client'
import { createSnapshotStore } from '@deepseek-ai/dsh-client-store'
import type { SlotRegistry } from '@deepseek-ai/dsh-client-ui-renderer/client'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import type { Shortcuts, ShortcutCommand } from '@deepseek-ai/dsh-client-shortcuts/client'
import { TabMenuContent } from '../src/client/shell/TabMenuContent.tsx'
import { apply, inject } from '../src/client/index.ts'
import type { GuideInjected, SidebarRightInjected, TabId } from '../src/client/index.ts'
import { apply as hostApply } from '../src/index.ts'
import { SidebarRightController } from '../src/client/service.ts'
import { SidebarRightTabRegistry } from '../src/client/tab-registry.ts'
import type { createSidebarRightStore } from '../src/client/stores.ts'
import * as sidebarStores from '../src/client/stores.ts'
import { RightbarSeat } from '../src/client/shell/SidebarRight.tsx'
import { RightbarRoot } from '../src/client/shell/RightbarRoot.tsx'
import { ExpandButton } from '../src/client/shell/ExpandButton.tsx'
import { StartLauncherButton } from '../src/client/shell/StartLauncherButton.tsx'
import { GuideBody } from '../src/client/tabs/guide/GuideBody.tsx'
import { GuideTitle } from '../src/client/tabs/guide/GuideTitle.tsx'
import { GUIDE_ID } from '../src/client/tabs/guide/definition.ts'
import { en, ja, zh, es, fr, de, ru, pt } from '../src/client/locales.ts'
import { readFileSync } from 'node:fs'
import * as ideBridge from '@deepseek-ai/dsh-client-ui-primitives/client'

const SHORTCUT_CATALOG: readonly never[] = []

const SESSION = 's-test' as SessionId

interface Recorded {
  name: string
  key?: string
  locale?: string
  store?: unknown
  children?: unknown
  inject?: (sessionId: SessionId) => unknown
  component: unknown
}

async function boot(shortcuts: Partial<Shortcuts> = {}) {
  const ctx = new Context()
  const registered: Recorded[] = []
  const slots = {
    inject: vi.fn((_name: string, register: Parameters<SlotRegistry['inject']>[1]) => ctx.effect(register)),
    register: vi.fn((options: Omit<Recorded, 'component'>, component: unknown) => {
      const entry: Recorded = { ...options, component }
      registered.push(entry)
      return () => { registered.splice(registered.indexOf(entry), 1) }
    }),
    entriesOfSlot: vi.fn((name: string) => registered.filter(entry => entry.name === name)),
    subscribe: vi.fn((_name: string, _listener: () => void) => () => {}),
  }
  const dictionaries = new Map<string, unknown>()
  const locale = {
    // Copy is the dictionary's contract; the key stands in for the translation.
    bind: vi.fn(() => (key: string) => key),
    register: vi.fn((ns: string, dicts: unknown) => {
      dictionaries.set(ns, dicts)
      return () => { dictionaries.delete(ns) }
    }),
  }
  const layout = {
    toggleSidebar: vi.fn(),
    sidebarCollapsed: createSnapshotStore<boolean>(true),
    panelInfo: createSnapshotStore<{ activePanelId: string | null }>({ activePanelId: null }),
  }
  const current = createSnapshotStore<{ key: SessionId | undefined }>({ key: undefined })
  const resources = { pin: vi.fn<(address: string, signal: AbortSignal) => void>() }
  const menus = new MenuRegistry(vi.fn())
  onTestFinished(() => { menus.dispose() })
  ctx.provide('contextMenus', { register: menus.register.bind(menus), open: vi.fn() } as never)
  ctx.provide('slots', slots as never)
  ctx.provide('locale', locale as never)
  ctx.provide('shortcuts', { runtime: 'web', register: () => () => {},
    catalog: { getSnapshot: () => SHORTCUT_CATALOG, subscribe: () => () => {} }, ...shortcuts } as never)
  ctx.provide('layout', layout as never)
  ctx.provide('resources', resources as never)
  const sessions = { retain: vi.fn(() => ({ ready: Promise.resolve(), release: vi.fn() })) }
  ctx.provide('sessions', sessions as never)
  ctx.provide('uiSession', { adapter: { current } } as never)
  ctx.provide('uiResponsive', {} as never)
  const fiber = ctx.plugin({ inject: [...inject], apply })
  await fiber.await()
  const seat = (name: string): Recorded => {
    const entry = registered.find(candidate => candidate.name === name)
    if (entry === undefined) throw new Error(`expected a registration into ${name}`)
    return entry
  }
  const injectedOf = (entry: Recorded): unknown => {
    if (entry.inject === undefined) throw new Error(`expected ${entry.name} to inject`)
    return entry.inject(SESSION)
  }
  return { ctx, menus, slots, registered, dictionaries, layout, current, resources, sessions, fiber, seat, injectedOf }
}

describe('ui-sidebar-right apply', () => {
  it('keeps the host Loader entry inert', () => {
    expect(hostApply).not.toThrow()
  })
  it('registers the three IDE start-page entry capsules without opening DSH kinds', async () => {
    const launcher = readFileSync(new URL('../src/client/shell/StartLauncherButton.tsx', import.meta.url), 'utf8')
    const isIde = vi.spyOn(ideBridge, 'isDshIdeShell').mockReturnValue(true)
    const { ctx, fiber } = await boot()
    isIde.mockRestore()
    onTestFinished(async () => { await fiber.dispose() })
    const entries = ctx.sidebarRightTabs.guide().map(entry => entry.id)
    expect(entries).toEqual(['ide/files', 'ide/terminal', 'ide/browser'])
    expect(ctx.sidebarRightTabs.get('files')).toBeUndefined()
    expect(ctx.sidebarRightTabs.get('terminal')).toBeUndefined()
    expect(ctx.sidebarRightTabs.get('browser')).toBeUndefined()
    expect(launcher.includes("openTab('guide', { revealIfOpened: true })")).toBe(true)
  })

  it('routes native close through the shortcut service and contains bridge rejections', async () => {
    onTestFinished(() => { vi.unstubAllGlobals(); vi.restoreAllMocks() })
    const closeWindow = vi.fn<() => Promise<void>>().mockResolvedValue()
    const commands = new Map<string, ShortcutCommand>()
    const h = await boot({ runtime: 'desktop',
      closeWindow,
      register: (command) => { commands.set(command.id, command); return () => { commands.delete(command.id) } },
    })
    onTestFinished(async () => { await h.ctx.fiber.dispose() })
    const close = commands.get('page.close')!.resolve({ region: 'page', modal: null, target: null })
    expect(close.status).toBe('handled')
    if (close.status !== 'handled') throw new Error('Expected native close')
    close.run()
    expect(closeWindow).toHaveBeenCalledExactlyOnceWith()
    const failure = new Error('Window unavailable')
    closeWindow.mockRejectedValueOnce(failure)
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    close.run()
    await vi.waitFor(() => { expect(error).toHaveBeenCalledExactlyOnceWith('Window close failed', failure) })
  })

  it('provides both faces, and registers the guide through the same two-stage path as any other type', async () => {
    const isIde = vi.spyOn(ideBridge, 'isDshIdeShell').mockReturnValue(false)
    const { ctx, registered, dictionaries, layout, seat, injectedOf } = await boot()
    isIde.mockRestore()
    expect(ctx.sidebarRightTabs).toBeInstanceOf(SidebarRightTabRegistry)
    expect(ctx.sidebarRight).toBeInstanceOf(SidebarRightController)
    expect('adopt' in ctx.sidebarRight).toBe(false)
    expect(dictionaries.get('sidebarRight')).toEqual({ zh, en, ja, es, fr, de, ru, pt })
    const guide = ctx.sidebarRightTabs.get('guide')
    expect(guide?.id).toBe(GUIDE_ID)
    expect(guide?.priority).toBe('builtin')
    expect(guide?.title('sidebar://guide')).toBe('tab.guide.title')
    // The guide body binds the dictionary for its More card; the chip title draws no product copy.
    expect(registered.map(entry => [entry.name, entry.key, entry.locale, entry.component])).toEqual([
      ['contextMenu.icon', 'sidebar.close', undefined, IconCloseOutlineRegular],
      ['contextMenu.content', 'tab', undefined, TabMenuContent],
      ['rightbar', undefined, undefined, RightbarRoot],
      ['rightbar.session', undefined, 'sidebarRight', RightbarSeat],
      ['conversation.session.header.corner', undefined, 'sidebarRight', ExpandButton],
      ['conversation.session.header.utilities', undefined, 'sidebarRight', StartLauncherButton],
      ['sidebar.right.pane.tab', GUIDE_ID, 'sidebarRight', GuideBody],
      ['sidebar.right.pane.tab.title', GUIDE_ID, undefined, GuideTitle],
    ])
    // The panel declares the extension seats; the guide declares its chain child.
    expect(Object.keys(seat('rightbar.session').children as object)).toEqual([
      'sidebar.right.pane.tab', 'sidebar.right.pane.tab.title',
    ])
    expect(seat('sidebar.right.pane.tab').children).toMatchObject({ 'sidebar.right.tab.guide': { kind: 'chain', scope: 'session' } })
    // The panel keeps its per-session store; the corner button reads the layout hook instead.
    expect(seat('rightbar.session').store).toBeDefined()
    const corner = injectedOf(seat('conversation.session.header.corner')) as { toggleSidebar: () => void; hooks: { sidebarCollapsed: { getSnapshot(): boolean } } }
    expect(corner.hooks.sidebarCollapsed.getSnapshot()).toBe(true)
    corner.toggleSidebar()
    expect(layout.toggleSidebar).toHaveBeenCalledOnce()
  })

  it('names the selected Session as on screen while the Conversation fills the main column', async () => {
    const isIde = vi.spyOn(ideBridge, 'isDshIdeShell').mockReturnValue(false)
    const { ctx, layout, current } = await boot()
    isIde.mockRestore()
    expect(ctx.sidebarRight.mounted.getSnapshot()).toBeUndefined()
    current.set({ key: SESSION })
    expect(ctx.sidebarRight.mounted.getSnapshot()).toBe(SESSION)
    layout.panelInfo.set({ activePanelId: 'plugins' })
    expect(ctx.sidebarRight.mounted.getSnapshot()).toBeUndefined()
    layout.panelInfo.set({ activePanelId: null })
    expect(ctx.sidebarRight.mounted.getSnapshot()).toBe(SESSION)
    current.set({ key: undefined })
    expect(ctx.sidebarRight.mounted.getSnapshot()).toBeUndefined()
  })

  it('retains a background Session view through ctx.sessions until released', async () => {
    const { ctx, sessions, seat } = await boot()
    onTestFinished(async () => { await ctx.fiber.dispose() })
    const handle = seat('rightbar.session').store as ReturnType<typeof createSidebarRightStore>
    const pending = ctx.sidebarRight.retain(SESSION, new AbortController().signal)
    expect(sessions.retain).toHaveBeenCalledExactlyOnceWith(SESSION, { source: 'sidebarView', facets: { conversation: true } })
    handle.create(SESSION)
    const release = await pending
    const reference = sessions.retain.mock.results[0]!.value as { release: ReturnType<typeof vi.fn> }
    expect(reference.release).not.toHaveBeenCalled()
    release()
    expect(reference.release).toHaveBeenCalledOnce()
  })

  it.each(['close', 'navigate', 'unregister'])('releases a pending hidden body on %s before mount', async (action) => {
    const { ctx, sessions, seat } = await boot()
    onTestFinished(async () => { await ctx.fiber.dispose() })
    const unregister = ctx.sidebarRightTabs.register({ id: 'test/page', kind: 'page', keepMounted: true, title: () => 'Page' })
    const handle = seat('rightbar.session').store as ReturnType<typeof createSidebarRightStore>
    const pending = ctx.sidebarRight.retain(SESSION, new AbortController().signal)
    handle.create(SESSION)
    const release = await pending
    const reference = sessions.retain.mock.results[0]!.value as { release: ReturnType<typeof vi.fn> }
    const options = { openMode: 'background-eager' } as const
    const id = ctx.sidebarRight.openTabIn(SESSION, 'page', options)!
    release()
    expect(ctx.sidebarRight.openTabIn(SESSION, 'page', options)).toBe(id)
    const removeOther = ctx.sidebarRightTabs.register({ id: 'test/other', kind: 'other', title: () => 'Other' })
    removeOther()
    expect(reference.release).not.toHaveBeenCalled()

    if (action === 'close') ctx.sidebarRight.closeIn(SESSION, id)
    if (action === 'navigate') ctx.sidebarRight.openTabIn(SESSION, 'page', { openMode: 'background-lazy' })
    if (action === 'unregister') unregister()
    expect(reference.release).toHaveBeenCalledOnce()
    if (action !== 'unregister') unregister()
  })

  it('hands the panel seat the room rule, the opens, the observable registry, and the Tab domain', async () => {
    const isIde = vi.spyOn(ideBridge, 'isDshIdeShell').mockReturnValue(false)
    const { ctx, layout, current, resources, seat, injectedOf } = await boot()
    isIde.mockRestore()
    const injected = injectedOf(seat('rightbar.session')) as SidebarRightInjected
    // The registry, observable: what the seat dispatches a kind to.
    expect(injected.hooks.tabTypes.getSnapshot().find(type => type.kind === 'guide')?.id).toBe(GUIDE_ID)
    const seen = vi.fn()
    const unsubscribe = injected.hooks.tabTypes.subscribe(seen)
    ctx.sidebarRightTabs.register({ id: 'spec/text', kind: 'text', patterns: ['dsh-resource://file/**'], title: () => 'text' })
    expect(seen).toHaveBeenCalledOnce()
    unsubscribe()
    // The runtime mints each Session's store from the handle the registration
    // declared; selecting the Session puts it on screen, and the service acts on
    // its adopted store.
    const handle = seat('rightbar.session').store as ReturnType<typeof createSidebarRightStore>
    handle.create().clearPersisted()
    const instance = handle.create(SESSION)
    vi.stubGlobal('document', { activeElement: null, querySelectorAll: () => [] })
    onTestFinished(() => { vi.unstubAllGlobals() })
    expect(injectedOf(seat('conversation.session.header.corner'))).toHaveProperty('hooks.shortcuts')
    current.set({ key: SESSION })
    injected.openTab('guide', { revealIfOpened: false })
    const surface = instance.getSnapshot().bySession[SESSION]
    expect(surface?.layout.expanded).toBe(true)
    expect(Object.values(surface?.layout.tabs ?? {}).map(tab => tab.kind)).toEqual(['guide'])
    // Holding a record pins its address through the resource model.
    if (surface === undefined) throw new Error('expected a surface')
    expect(resources.pin).toHaveBeenCalledWith('sidebar://guide', expect.any(AbortSignal))
    // The seat reports the room rule its kit measured; a narrow pane is not split.
    const panes = () => Object.values(instance.getSnapshot().bySession[SESSION]?.layout.nodes ?? {}).filter(node => node.kind === 'pane')
    injected.measureRoom(() => false)
    injected.splitPane(surface.layout.activePaneId)
    expect(panes()).toHaveLength(1)
    injected.measureRoom(() => true)
    injected.splitPane(surface.layout.activePaneId)
    expect(panes()).toHaveLength(2)
    // A global panel takes the Conversation's place: no Session is on screen.
    layout.panelInfo.set({ activePanelId: 'plugins' })
    expect(() => { ctx.sidebarRight.toggleExpanded() }).toThrow('no session surface is mounted')
  })

  it('keeps a tab dropped outside the Sidebar in place only when a drop-outside listener accepts it', async () => {
    const { ctx, seat, injectedOf } = await boot()
    const { dropOutside } = injectedOf(seat('rightbar.session')) as SidebarRightInjected
    if (dropOutside === undefined) throw new Error('expected the Session seat to handle drops outside the Sidebar')
    const tab = 'tab-dropped' as TabId
    expect(dropOutside(tab, 10, 20)).toBe(false)
    const listener = vi.fn((): true | undefined => true)
    const dispose = ctx.on('sidebar-right/drop-outside', listener)
    expect(dropOutside(tab, 10, 20)).toBe(true)
    expect(listener).toHaveBeenCalledWith(SESSION, tab, 10, 20)
    dispose()
    expect(dropOutside(tab, 10, 20)).toBe(false)
  })

  it('adopts each session\'s store instance as the runtime mints it, so a tab\'s own actions land with no seat bound', async () => {
    const { ctx, resources, seat } = await boot()
    const handle = seat('rightbar.session').store as ReturnType<typeof createSidebarRightStore>
    // The corner seat reads layout hooks; only the panel mints the rightbar store.
    const instance = handle.create(SESSION)
    instance.actions.open(SESSION)
    // The first expansion seeds the guide; a second tab beside it makes it closable.
    instance.actions.setExpanded(SESSION, true)
    instance.actions.openContent(SESSION, { kind: 'text', contentId: 'dsh-resource://file/session/s/a.txt', title: 'a' }, () => {})
    const guide = Object.values(instance.getSnapshot().bySession[SESSION]?.layout.tabs ?? {}).find(tab => tab.kind === 'guide')
    if (guide === undefined) throw new Error('expected the seeded guide')
    // Held and pinned from the store's own commit: no seat synced anything.
    const occurrence = ctx.sidebarRight.tabDomain.occurrence(SESSION, guide)
    expect(resources.pin).toHaveBeenCalledWith('sidebar://guide', occurrence.signal)
    occurrence.tabActions.close()
    expect(instance.getSnapshot().bySession[SESSION]?.layout.tabs[guide.id]).toBeUndefined()
    expect(occurrence.signal.aborted).toBe(true)
    expect(ctx.sidebarRight.openTabs.getSnapshot().length).toBeGreaterThan(0)
    instance.clearPersisted()
    expect(ctx.sidebarRight.openTabs.getSnapshot()).toEqual([])
  })

  it('releases replaced store adoptions once and keeps the latest store for each Session', async () => {
    const isIde = vi.spyOn(ideBridge, 'isDshIdeShell').mockReturnValue(false)
    const originalFactory = sidebarStores.createSidebarRightStore
    const stops: Array<ReturnType<typeof vi.fn<() => void>>> = []
    const factory = vi.spyOn(sidebarStores, 'createSidebarRightStore').mockImplementation((seed) => {
      const handle = originalFactory(seed)
      return {
        ...handle,
        create(scopeKey) {
          const instance = handle.create(scopeKey)
          return {
            ...instance,
            subscribe(listener) {
              const stop = vi.fn(instance.subscribe(listener))
              stops.push(stop)
              return stop
            },
          }
        },
      }
    })
    let b: Awaited<ReturnType<typeof boot>> | undefined
    try {
      b = await boot()
      isIde.mockRestore()
      const handle = b.seat('rightbar.session').store as ReturnType<typeof createSidebarRightStore>
      const other = 's-other' as SessionId
      handle.create(SESSION)
      handle.create(other)
      handle.create(SESSION)
      handle.create(other)
      const current = handle.create(SESSION)
      const currentOther = handle.create(other)
      expect(stops.map(stop => stop.mock.calls.length)).toEqual([1, 1, 1, 1, 0, 0])
      current.actions.setExpanded(SESSION, true)
      currentOther.actions.setExpanded(other, true)
      expect(new Set(b.ctx.sidebarRight.openTabs.getSnapshot().map(tab => tab.sessionId)))
        .toEqual(new Set([SESSION, other]))
      await b.fiber.dispose()
      expect(stops.map(stop => stop.mock.calls.length)).toEqual([1, 1, 1, 1, 1, 1])
    } finally {
      await b?.ctx.fiber.dispose()
      factory.mockRestore()
    }
  })

  it('hands the guide body the registry\'s entry boxes, observable', async () => {
    const isIde = vi.spyOn(ideBridge, 'isDshIdeShell').mockReturnValue(false)
    const { ctx, seat, injectedOf } = await boot()
    isIde.mockRestore()
    const { hooks: { guideEntries } } = injectedOf(seat('sidebar.right.pane.tab')) as GuideInjected
    expect(guideEntries.getSnapshot().map(entry => entry.kind)).toEqual([])
    const seen = vi.fn()
    guideEntries.subscribe(seen)
    ctx.sidebarRightTabs.register({
      id: 'spec/files',
      kind: 'files',
      title: () => 'Files',
      guide: [{ id: 'default', order: 10, title: () => 'Files' }],
    })
    expect(seen).toHaveBeenCalledOnce()
    expect(guideEntries.getSnapshot().map(entry => entry.kind)).toEqual(['files'])
  })

  it('hands the guide body its pin list, pin mutation, and the actions registration state', async () => {
    const isIde = vi.spyOn(ideBridge, 'isDshIdeShell').mockReturnValue(false)
    const { slots, seat, injectedOf } = await boot()
    isIde.mockRestore()
    const { hooks: { entryPins, entryActions }, setPinned } = injectedOf(seat('sidebar.right.pane.tab')) as GuideInjected
    expect(entryPins.getSnapshot()).toEqual([])
    setPinned('terminal:shell', false)
    expect(entryPins.getSnapshot()).toEqual(['terminal:shell'])
    const listener = vi.fn()
    entryActions.subscribe(listener)
    expect(slots.subscribe).toHaveBeenCalledWith('sidebar.right.tab.guide.actions', listener)
    expect(entryActions.getSnapshot()).toBe(false)
    slots.register({ name: 'sidebar.right.tab.guide.actions' }, () => null)
    expect(entryActions.getSnapshot()).toBe(true)
  })

  it('takes every registration and both faces back when disposed, aborting the open records, so a reload registers again', async () => {
    const isIde = vi.spyOn(ideBridge, 'isDshIdeShell').mockReturnValue(false)
    const { ctx, registered, dictionaries, current, fiber, seat, injectedOf } = await boot()
    isIde.mockRestore()
    const injected = injectedOf(seat('rightbar.session')) as SidebarRightInjected
    const handle = seat('rightbar.session').store as ReturnType<typeof createSidebarRightStore>
    // Minted under the session key, so the instance is adopted and the teardown releases it.
    const instance = handle.create(SESSION)
    current.set({ key: SESSION })
    injected.openTab('guide')
    const surface = instance.getSnapshot().bySession[SESSION]
    const guide = Object.values(surface?.layout.tabs ?? {})[0]
    if (guide === undefined) throw new Error('expected the guide tab')
    const { signal, tabActions } = ctx.sidebarRight.tabDomain.occurrence(SESSION, guide)
    await fiber.dispose()
    expect(signal.aborted).toBe(true)
    // The adoption went with the plugin: a late action from the dead occurrence changes nothing.
    tabActions.close()
    expect(instance.getSnapshot().bySession[SESSION]?.layout.tabs[guide.id]).toBeDefined()
    expect(ctx.get('sidebarRight')).toBeUndefined()
    expect(ctx.get('sidebarRightTabs')).toBeUndefined()
    expect(registered).toEqual([])
    expect(dictionaries.size).toBe(0)
    await ctx.plugin({ inject: [...inject], apply }).await()
    expect(ctx.sidebarRightTabs.get('guide')?.id).toBe(GUIDE_ID)
    expect(registered).toHaveLength(8)
  })
})

it('closes captured pane tabs and rechecks tabs moved or closed while their menu was open', async () => {
  const isIde = vi.spyOn(ideBridge, 'isDshIdeShell').mockReturnValue(false)
  const h = await boot()
  isIde.mockRestore()
  onTestFinished(async () => { await h.ctx.fiber.dispose() })
  vi.stubGlobal('document', { activeElement: null, querySelectorAll: () => [] })
  onTestFinished(() => { vi.unstubAllGlobals() })
  const handle = h.seat('rightbar.session').store as ReturnType<typeof createSidebarRightStore>
  const instance = handle.create(SESSION)
  instance.clearPersisted()
  instance.actions.open(SESSION)
  instance.actions.setExpanded(SESSION, true)
  const surface = instance.getSnapshot().bySession[SESSION]!
  const guide = Object.values(surface.layout.tabs)[0]!
  const guideTarget = { kind: 'tab', value: { sessionId: SESSION, paneId: surface.layout.activePaneId, tab: guide } } as const
  const empty = h.menus.resolve(guideTarget)
  expect(empty.source.getSnapshot()).toEqual([])
  empty.dispose()
  const run = vi.fn()
  const remove = h.menus.register({ id: 'plugin.guide', target: 'tab', order: 200,
    resolve: () => [{ id: 'inspect', label: 'Inspect', run }],
  })
  const extended = h.menus.resolve(guideTarget)
  expect(extended.source.getSnapshot().map(action => action.id)).toEqual(['plugin.guide/inspect'])
  extended.select('plugin.guide/inspect')
  expect(run).toHaveBeenCalledOnce()
  remove()
  const add = (name: string) => {
    instance.actions.openContent(SESSION, { kind: 'text', contentId: `dsh-resource://file/session/s/${name}`, title: name }, () => {})
    return Object.values(instance.getSnapshot().bySession[SESSION]!.layout.tabs).find(tab => tab.title === name)!
  }
  const first = add('first'), second = add('second'), third = add('third')
  const paneId = instance.getSnapshot().bySession[SESSION]!.layout.activePaneId
  const target = (tab: typeof first) => ({ kind: 'tab', value: { sessionId: SESSION, paneId, tab } }) as const
  const right = h.menus.resolve(target(first))
  expect(right.source.getSnapshot().map(action => [action.id, action.icon !== undefined])).toEqual([
    ['sidebar.close/close', true], ['sidebar.close/others', false], ['sidebar.close/right', false],
  ])
  h.ctx.sidebarRight.closeIn(SESSION, second.id)
  right.select('sidebar.close/right')
  expect(instance.getSnapshot().bySession[SESSION]!.layout.tabs[third.id]).toBeUndefined()
  expect(instance.getSnapshot().bySession[SESSION]!.layout.tabs[first.id]).toBeDefined()
  const others = h.menus.resolve(target(first))
  others.select('sidebar.close/others')
  expect(Object.keys(instance.getSnapshot().bySession[SESSION]!.layout.tabs)).toEqual([first.id])
  const close = h.menus.resolve(target(first))
  close.select('sidebar.close/close')
  expect(instance.getSnapshot().bySession[SESSION]!.layout.tabs[first.id]).toBeUndefined()
  const fresh = add('fresh')
  const stale = h.menus.resolve(target(fresh))
  h.ctx.sidebarRight.closeIn(SESSION, fresh.id)
  stale.select('sidebar.close/close')
  expect(instance.getSnapshot().bySession[SESSION]!.layout.tabs[fresh.id]).toBeUndefined()
  instance.clearPersisted()
})
