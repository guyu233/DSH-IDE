/**
 * IDE conversation-header Start doorway: left of the Session list toggle.
 * The Menu card is a pure launcher (GuideLauncher); picking an entry reveals
 * the Rightbar editor tab and opens that kind — never mounts a tool body here.
 */
import { useCallback, useEffect, useState, type ReactNode } from 'react'
import {
  Button, Menu, Tooltip, isDshIdeShell,
} from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { ShortcutCatalogEntry } from '@deepseek-ai/dsh-client-shortcuts/client'
import type { ObservableSnapshot } from '@deepseek-ai/dsh-client-store'
import type { InjectFace, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { SidebarRightGuideBox } from '../tab-registry.ts'
import type { SidebarRightOpenTabOptions } from '../service.ts'
import { CompassGlyph } from '../tabs/guide/GuideTitle.tsx'
import { GuideLauncher } from '../tabs/guide/GuideLauncher.tsx'
import css from './StartLauncherButton.module.css'

/** Event: open this Start card (optional external triggers). */
export const OPEN_START_LAUNCHER = 'dsh-ide:open-start-launcher'

/** Injected guide catalog + navigation face for the header launcher. */
export interface StartLauncherInjected {
  readonly hooks: {
    readonly shortcuts: ObservableSnapshot<readonly ShortcutCatalogEntry[]>
    readonly guideEntries: ObservableSnapshot<readonly SidebarRightGuideBox[]>
    readonly entryPins: ObservableSnapshot<readonly string[]>
    readonly entryActions: ObservableSnapshot<boolean>
  }
  readonly setPinned: (id: string, pinned: boolean) => void
  readonly openTab: (kind: string, options?: SidebarRightOpenTabOptions) => void
}

/** Header utility props. */
export type StartLauncherButtonProps =
  & PropsRuntime<'conversation.session.header.utilities'>
  & InjectFace<StartLauncherInjected>
  & PropsLocale<'sidebarRight'>

/**
 * Compass control that opens the Start launcher card in the IDE shell only.
 * Card rows are preview-sized; More opens the full Start page in Rightbar.
 */
export function StartLauncherButton({
  useGuideEntries, useEntryPins, useShortcuts, useEntryActions, setPinned, openTab, t,
}: StartLauncherButtonProps): ReactNode {
  const ide = isDshIdeShell()
  const [open, setOpen] = useState(false)
  const shortcuts = useShortcuts(entries => entries)
  const entries = useGuideEntries(entries => entries)
  const unpinned = useEntryPins(ids => ids)
  const hasEntryActions = useEntryActions(registered => registered)

  const close = useCallback((): void => { setOpen(false) }, [])
  const toggle = useCallback((): void => { setOpen(value => !value) }, [])

  const onOpen = useCallback((kind: string): void => {
    setOpen(false)
    // IDE Integrated Browser — do not open a DSH Rightbar browser tab.
    if (kind === 'browser') {
      const bridge = (globalThis as { __DSH_IDE__?: { request?: (method: string, payload?: unknown) => Promise<{ ok: boolean }> } }).__DSH_IDE__
      if (typeof bridge?.request === 'function') {
        // W3 bridge bus: Promise reply — only a real {ok:true} counts as handled.
        void bridge.request('workbench.action.browser.open', { args: [] }).then((result) => {
          if (result?.ok !== true) openTab(kind)
        })
        return
      }
    }
    // openTab (launcher) places the dockkit page and publishes it to the IDE tabs.
    openTab(kind)
  }, [openTab])

  const onMore = useCallback((): void => { onOpen('guide') }, [onOpen])

  useEffect(() => {
    if (!ide) return
    const onOpenLauncher = (): void => { setOpen(true) }
    window.addEventListener(OPEN_START_LAUNCHER, onOpenLauncher)
    return () => { window.removeEventListener(OPEN_START_LAUNCHER, onOpenLauncher) }
  }, [ide])

  if (!ide) return null

  const label = t('tab.guide.title')
  return (
    <Menu
      open={open}
      onClose={close}
      portal
      autoFocus
      align="end"
      side="bottom"
      className={css.anchor}
      listClassName={css.card}
      anchor={(
        <Tooltip label={label} side="bottom" delayMs={500}>
          <Button
            size="sm"
            className={css.button}
            aria-label={label}
            aria-haspopup="menu"
            aria-expanded={open}
            data-sidebar-right-start-launcher=""
            onClick={toggle}
          >
            <CompassGlyph size={15} className={css.icon} />
          </Button>
        </Tooltip>
      )}
    >
      <GuideLauncher
        compact
        preview
        entries={entries}
        unpinned={unpinned}
        shortcuts={shortcuts}
        hasEntryActions={hasEntryActions}
        moreLabel={t('tab.guide.more')}
        onOpen={onOpen}
        onMore={onMore}
        setPinned={setPinned}
      />
    </Menu>
  )
}
