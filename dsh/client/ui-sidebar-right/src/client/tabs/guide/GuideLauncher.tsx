/**
 * Shared Start doorway: compass + pinned entry capsules + optional More tools.
 * Callers supply `onOpen(kind)` — this tree never mounts tool tab bodies.
 */
import { useCallback, useState, type ReactNode } from 'react'
import clsx from 'clsx'
import { Menu, ShortcutKeys, isDshIdeShell, openIdeTerminal } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { ShortcutCatalogEntry } from '@deepseek-ai/dsh-client-shortcuts/client'
import type { PropsRenderSlots } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { SidebarRightGuideActionsOwnerProps } from '../../contract/slots.ts'
import type { SidebarRightGuideBox } from '../../tab-registry.ts'
import type { UseSidebarRightTabInfo } from '../../contract/slots.ts'
import { CompassGlyph, CubeGlyph } from './GuideTitle.tsx'
import { GuideMoreIcon } from './GuideMoreIcon.tsx'
import { FIXED_GUIDE_KIND, guideEntryId } from './guide-pins.ts'
import css from './GuideBody.module.css'

/** Entry count past which descriptions drop to stay light. */
export const MAX_DESCRIBED_GUIDE_ENTRIES = 4

/** One entry capsule. */
function EntryBox({ entry, described, preview, onPick, shortcut }: {
  shortcut: ShortcutCatalogEntry | undefined
  entry: SidebarRightGuideBox
  described: boolean
  preview: boolean
  onPick: (entry: SidebarRightGuideBox) => void
}): ReactNode {
  const Icon = entry.icon ?? CubeGlyph
  const description = described && !preview ? entry.description?.() : undefined
  const iconSize = preview ? 16 : description === undefined ? 22 : 26
  return (
    <button
      type="button"
      className={clsx(css.entry, preview && css.entryPreview)}
      data-sidebar-right-guide-entry={entry.kind}
      aria-keyshortcuts={shortcut?.aria}
      onClick={() => { onPick(entry) }}
    >
      <span className={css.entryIcon}>
        <Icon size={iconSize} className={entry.icon === undefined ? css.placeholderInk : undefined} />
      </span>
      <span className={css.entryText}>
        <span className={css.entryTitle}>{entry.title()}</span>
        {description !== undefined && <span className={css.entryDescription}>{description}</span>}
      </span>
      {!preview && shortcut !== undefined && shortcut.keys.length > 0 && <ShortcutKeys keys={shortcut.keys} />}
    </button>
  )
}

type GuideMoreMenuProps =
  Omit<SidebarRightGuideActionsOwnerProps, 'onDismiss'>
  & { readonly label: string; readonly preview: boolean }
  & Partial<PropsRenderSlots<'sidebar.right.tab.guide.actions'>>

/** More card; rows come from `sidebar.right.tab.guide.actions` when `renderSlot` is provided. */
function GuideMoreMenu({ label, entries, onOpen, onPinnedChange, renderSlot, onMore, preview }: GuideMoreMenuProps & {
  readonly onMore?: () => void
}): ReactNode {
  const [open, setOpen] = useState(false)
  const onDismiss = useCallback((): void => { setOpen(false) }, [])
  // Header doorway has no guide.actions renderSlot (owned by the guide tab). Fall
  // back to onMore so the capsule still shows and can open the full Start page.
  if (renderSlot === undefined) {
    if (onMore === undefined) return null
    return (
      <button type="button" className={clsx(css.entry, preview && css.entryPreview)} aria-label={label} onClick={onMore}>
        <span className={css.entryIcon}><GuideMoreIcon /></span>
        <span className={css.entryText}><span className={css.entryTitle}>{label}</span></span>
      </button>
    )
  }
  return (
    <Menu open={open} onClose={onDismiss} portal autoFocus minWidthFromAnchor align="end"
      className={clsx(css.moreAnchor, preview && css.moreAnchorPreview)} listClassName={css.moreMenu}
      anchor={(
        <button type="button" className={clsx(css.entry, preview && css.entryPreview)} aria-label={label} aria-haspopup="menu" aria-expanded={open}
          onClick={() => { setOpen(value => !value) }}>
          <span className={css.entryIcon}><GuideMoreIcon /></span>
          <span className={css.entryText}><span className={css.entryTitle}>{label}</span></span>
        </button>
      )}>
      {renderSlot('sidebar.right.tab.guide.actions', { entries, onOpen, onPinnedChange, onDismiss })}
    </Menu>
  )
}

/** Compass frame around the doorway capsules. */
export function ShippedGuide({ children, compact, preview }: {
  children: ReactNode
  compact?: boolean
  preview?: boolean
}): ReactNode {
  return (
    <div
      className={clsx(compact ? css.launcher : css.guide, preview && css.preview)}
      data-sidebar-right-guide={compact ? 'launcher' : ''}
    >
      <span className={css.hero} aria-hidden="true">
        <CompassGlyph size={preview ? 32 : compact ? 40 : 56} />
      </span>
      {children}
    </div>
  )
}

/** Props for the reusable Start launcher surface. */
export interface GuideLauncherProps {
  readonly entries: readonly SidebarRightGuideBox[]
  readonly unpinned: readonly string[]
  readonly shortcuts: readonly ShortcutCatalogEntry[]
  readonly hasEntryActions: boolean
  readonly moreLabel: string
  readonly onOpen: (kind: string) => void
  readonly setPinned: (id: string, pinned: boolean) => void
  /** Compact layout for header Menu cards. */
  readonly compact?: boolean
  /** Preview rows: icon + title only, denser chrome (IDE Start / header card). */
  readonly preview?: boolean
  /**
   * Compact-only fallback when `renderSlot` is absent (header doorway): open the
   * full Start/guide page so More tools is reachable without claiming its slot.
   */
  readonly onMore?: () => void
  /** Optional keyed entry + More slots (guide tab). Header card uses EntryBox only. */
  readonly renderSlot?: PropsRenderSlots<'sidebar.right.tab.guide.entry' | 'sidebar.right.tab.guide.actions'>['renderSlot']
  readonly useTabInfo?: UseSidebarRightTabInfo
}

/**
 * Start doorway UI. Picking an entry only invokes `onOpen` — no tool body mounts here.
 */
export function GuideLauncher({
  entries, unpinned, shortcuts, hasEntryActions, moreLabel, onOpen, setPinned, compact, preview, onMore, renderSlot, useTabInfo,
}: GuideLauncherProps): ReactNode {
  const ide = isDshIdeShell()
  const openKind = useCallback((kind: string): void => {
    if (!ide) {
      onOpen(kind)
      return
    }
    if (kind === 'files') {
      void (globalThis as {
        __DSH_IDE__?: { request?: (method: string, payload?: { args?: unknown[] }) => Promise<{ ok?: boolean }> }
      }).__DSH_IDE__?.request?.('workbench.view.explorer')
      return
    }
    if (kind === 'terminal') {
      void openIdeTerminal()
      return
    }
    if (kind === 'browser') {
      void (globalThis as {
        __DSH_IDE__?: { request?: (method: string, payload?: { args?: unknown[] }) => Promise<{ ok?: boolean }> }
      }).__DSH_IDE__?.request?.('workbench.action.browser.open')
      return
    }
    onOpen(kind)
  }, [ide, onOpen])
  const pickEntry = useCallback((selected: SidebarRightGuideBox) => { openKind(selected.kind) }, [openKind])
  const openEntry = useCallback((id: string) => {
    const entry = entries.find(candidate => guideEntryId(candidate) === id)
    if (entry !== undefined) openKind(entry.kind)
  }, [entries, openKind])
  const visibleEntries = entries.filter(entry => entry.kind === FIXED_GUIDE_KIND || !unpinned.includes(guideEntryId(entry)))
  // IDE Start page + header card: preview rows (no long descriptions / shortcuts).
  const usePreview = preview === true || (preview !== false && isDshIdeShell())
  const described = !usePreview && visibleEntries.length <= MAX_DESCRIBED_GUIDE_ENTRIES
  // Guide tab: More only while actions are registered. Header doorway: always
  // show the capsule when onMore is provided (actions slot lives on the guide tab).
  const showMore = renderSlot !== undefined
    ? hasEntryActions
    : onMore !== undefined
  return (
    <ShippedGuide preview={usePreview} {...(compact === true ? { compact: true } as const : {})}>
      {visibleEntries.map((entry) => {
        const description = described ? entry.description?.() : undefined
        const fallback = (
          <EntryBox
            entry={entry}
            described={described}
            preview={usePreview}
            shortcut={shortcuts.find(shortcut => shortcut.id === entry.commandId)}
            onPick={pickEntry}
          />
        )
        if (renderSlot === undefined || useTabInfo === undefined) {
          return (
            <div key={JSON.stringify([entry.providerId, entry.id])} className={clsx(css.entryCell, usePreview && css.entryCellPreview)}>
              {fallback}
            </div>
          )
        }
        return (
          <div key={JSON.stringify([entry.providerId, entry.id])} className={clsx(css.entryCell, usePreview && css.entryCellPreview)}>
            {renderSlot('sidebar.right.tab.guide.entry', {
              entryId: entry.id, kind: entry.kind, title: entry.title(),
              ...description === undefined ? {} : { description },
            }, {
              entryKey: entry.providerId, hookContext: useTabInfo,
              fallback,
            })}
          </div>
        )
      })}
      {showMore && (
        <GuideMoreMenu
          label={moreLabel}
          preview={usePreview}
          entries={entries.filter(entry => entry.kind !== FIXED_GUIDE_KIND)
            .map(entry => ({ id: guideEntryId(entry), label: entry.title(), pinned: !unpinned.includes(guideEntryId(entry)) }))}
          onOpen={openEntry}
          onPinnedChange={setPinned}
          {...(renderSlot !== undefined ? { renderSlot } : {})}
          {...(onMore !== undefined ? { onMore } : {})}
        />
      )}
    </ShippedGuide>
  )
}
