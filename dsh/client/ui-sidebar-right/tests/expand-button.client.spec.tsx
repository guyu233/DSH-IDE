// @vitest-environment jsdom
import { contextMenuHook, responsiveHooks, themeHooks } from '@deepseek-ai/dsh-client-test-runtime'
/** The corner control tracks the main sidebar's collapsed state, not a session store. */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render } from '@testing-library/react'
import { useSyncExternalStore } from 'react'
import type { GlobalStandardProps, SessionStandardProps } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { ShortcutCatalogEntry } from '@deepseek-ai/dsh-client-shortcuts/client'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import { allowAllAccess } from '@deepseek-ai/dsh-client-test-runtime'
import { ExpandButton } from '../src/client/shell/ExpandButton.tsx'
import type { ExpandButtonProps } from '../src/client/shell/ExpandButton.tsx'

const SESSION = 's-test' as SessionId
afterEach(cleanup)
const unused = (): never => { throw new Error('This isolated component does not consume framework hooks') }
const standard: GlobalStandardProps & SessionStandardProps = {
  sessionId: SESSION, useSession: unused, useProjection: unused, useConversation: unused,
  useInput: unused, useChat: unused, useTrajectory: unused,
  usePanelInfo: unused, useSessions: unused, useSessionStatus: unused,
  useSessionRetainInfo: unused, useResource: unused, useWorkspaces: unused,
  ...allowAllAccess,
  useContextMenu: contextMenuHook(),
  ...responsiveHooks(), ...themeHooks(),
  inputActions: { insertQuote: () => false, captureInsertion: unused, insertText: unused, setDraft: unused, persistDraft: unused,
    addAttachments: unused, removeAttachment: unused, pruneAttachments: unused, submit: unused },
}

/** Test-local selector hook over a framework-neutral observable. */
function hookOf<T>(inst: { subscribe: (fn: () => void) => () => void; getSnapshot: () => T }) {
  return function useSelector<S>(sel: (s: T) => S): S {
    return sel(useSyncExternalStore(inst.subscribe, inst.getSnapshot))
  }
}

function mountButton(shortcuts: readonly ShortcutCatalogEntry[] = [], collapsed = true, mobile = false) {
  const listeners = new Set<() => void>()
  let value = collapsed
  const collapsedStore = {
    subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener) } },
    getSnapshot: () => value,
    set(next: boolean) { value = next; for (const listener of [...listeners]) listener() },
  }
  const toggleSidebar = vi.fn(() => { collapsedStore.set(!collapsedStore.getSnapshot()) })
  const props: ExpandButtonProps = {
    ...standard,
    ...responsiveHooks({ mobile }), ...themeHooks(),
    useShortcuts: <T,>(selector: (entries: readonly ShortcutCatalogEntry[]) => T): T => selector(shortcuts),
    useSidebarCollapsed: hookOf(collapsedStore),
    toggleSidebar,
    t: (key: string) => key,
  }
  const view = render(<ExpandButton {...props} />)
  const control = (): HTMLButtonElement | null => view.container.querySelector('[data-main-sidebar-expand]')
  return { collapsedStore, toggleSidebar, view, control }
}

describe('ExpandButton', () => {
  it('advertises the configured main-sidebar binding', async () => {
    const { control, view } = mountButton([{ id: 'sidebar.left.toggle' as never, label: 'Toggle', aliases: [],
      binding: null, keys: ['Ctrl', 'B'], aria: 'Control+B', modified: true, conflicts: [], issue: null }], true, true)
    expect(control()?.getAttribute('aria-keyshortcuts')).toBe('Control+B')
    fireEvent.pointerEnter(control()!)
    const tooltip = await view.findByRole('tooltip')
    expect(tooltip.textContent).toContain('chrome.expandMain')
    expect(Array.from(tooltip.querySelectorAll('kbd'), key => key.textContent)).toEqual(['Ctrl', 'B'])
  })

  it('toggles the main sidebar and is absent on desktop while expanded', () => {
    const { collapsedStore, toggleSidebar, control } = mountButton()
    const button = control()
    if (button === null) throw new Error('expected the expand control')
    expect(button.getAttribute('aria-label')).toBe('chrome.expandMainAria')
    fireEvent.click(button)
    expect(toggleSidebar).toHaveBeenCalledOnce()
    expect(collapsedStore.getSnapshot()).toBe(false)
    expect(control()).toBeNull()
  })

  it('keeps the disabled control mounted on mobile while expanded', () => {
    const { collapsedStore, control } = mountButton([], false, true)
    const button = control()
    if (button === null) throw new Error('expected the mobile expand control')
    expect(button.disabled).toBe(true)
    act(() => { collapsedStore.set(true) })
    expect(control()).toBe(button)
    expect(button.disabled).toBe(false)
  })
})
