/** IDE conversation-header compass: opens the Start/rightbar guide editor tab. */
import { useCallback, type ReactNode } from 'react'
import { Button, Tooltip, isDshIdeShell } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { InjectFace, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { SidebarRightOpenTabOptions } from '../service.ts'
import { CompassGlyph } from '../tabs/guide/GuideTitle.tsx'
import css from './StartLauncherButton.module.css'

/** Injected navigation face for the header compass. */
export interface StartLauncherInjected {
  readonly openTab: (kind: string, options?: SidebarRightOpenTabOptions) => void
}

/** Header utility props. */
export type StartLauncherButtonProps =
  & PropsRuntime<'conversation.session.header.utilities'>
  & InjectFace<StartLauncherInjected>
  & PropsLocale<'sidebarRight'>

/** Directly open/reveal the Start tab in the IDE shell; no launcher card. */
export function StartLauncherButton({ openTab, t }: StartLauncherButtonProps): ReactNode {
  const ide = isDshIdeShell()
  const onClick = useCallback((): void => {
    if (ide) openTab('guide', { revealIfOpened: true })
  }, [ide, openTab])
  if (!ide) return null
  const label = t('tab.guide.title')
  return (
    <div className={css.anchor}>
      <Tooltip label={label} side="bottom" delayMs={500}>
        <Button
          size="sm"
          className={css.button}
          aria-label={label}
          data-sidebar-right-start-launcher=""
          onClick={onClick}
        >
          <CompassGlyph size={15} className={css.icon} />
        </Button>
      </Tooltip>
    </div>
  )
}
