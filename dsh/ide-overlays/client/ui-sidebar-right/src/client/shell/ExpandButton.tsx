/**
 * The way into the hidden main sidebar: one button in the conversation header's
 * corner seat, visible only while that sidebar is collapsed. The button reads
 * `ctx.layout.sidebarCollapsed` and calls `ctx.layout.toggleSidebar()`; it never
 * touches this package's per-session right-sidebar store. Desktop renders
 * nothing while the main sidebar is expanded; mobile keeps the disabled button
 * mounted to preserve the title width during the drawer slide.
 *
 * The glyph is the panel icon mirrored so the divider sits on the right edge,
 * matching the main sidebar's right-column placement.
 */
import type { ShortcutCatalogEntry } from '@deepseek-ai/dsh-client-shortcuts/client'
import type { InjectFace, HostObservable } from '@deepseek-ai/dsh-client-ui-slots/client'
import { useCallback, type ReactNode } from 'react'
import { Button, IconPanelLeftOutlineRegular, Tooltip } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import type {} from '@deepseek-ai/dsh-client-ui-conversation/client'
// Type-only: the `useMobile` standard prop merge.
import type {} from '@deepseek-ai/dsh-client-ui-responsive/client'
import css from './ExpandButton.module.css'

/** The button's props: the header corner seat, layout hooks, and copy. */
export type ExpandButtonProps =
  & PropsRuntime<'conversation.session.header.corner'>
  & PropsLocale<'sidebarRight'>
  & InjectFace<{
    toggleSidebar: () => void
    hooks: {
      shortcuts: HostObservable<readonly ShortcutCatalogEntry[]>
      sidebarCollapsed: HostObservable<boolean>
    }
  }>

/** Expands the collapsed main sidebar; desktop hides it while expanded. */
export function ExpandButton({ t, useShortcuts, useSidebarCollapsed, toggleSidebar, useMobile }: ExpandButtonProps): ReactNode {
  const shortcut = useShortcuts(entries => entries.find(entry => entry.id === 'sidebar.left.toggle'))
  const collapsed = useSidebarCollapsed(value => value)
  const mobile = useMobile()
  const expand = useCallback(() => { toggleSidebar() }, [toggleSidebar])
  if (!collapsed && !mobile) return null
  return (
    <Tooltip label={t('chrome.expandMain')} shortcutKeys={shortcut?.keys} side="bottom" delayMs={500} disabled={!collapsed}>
      <Button
        size="sm"
        className={css.button}
        disabled={!collapsed}
        aria-label={t('chrome.expandMainAria')}
        aria-keyshortcuts={shortcut?.aria}
        data-main-sidebar-expand
        onClick={expand}
      >
        <IconPanelLeftOutlineRegular className={css.icon} />
      </Button>
    </Tooltip>
  )
}
