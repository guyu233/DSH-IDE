/** Resident conversation navigation and Session-specific header content. */
import clsx from 'clsx'
import {
	Button,
	IconPanelLeftOutlineRegular,
	isDshIdeShell,
} from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { ConversationHeaderProps } from '../contract/slots.ts'
import { conversationPhase } from '../contract/snapshot.ts'
import css from './ConversationRoot.module.css'

/**
 * IDE empty/home header: Host only mounts `[data-sidebar-right-expand]` on a
 * Session header corner. Compose-shell redirects that glyph to the Sessions
 * ViewPane — without a Session the affordance vanished. Keep one here.
 */
function IdeSessionsSidebarExpand() {
	return (
		<Button
			size="sm"
			className={css.ideSidebarExpand}
			aria-label="Open conversation sidebar"
			data-sidebar-right-expand
		>
			<IconPanelLeftOutlineRegular className={css.ideSidebarExpandIcon} />
		</Button>
	)
}

/**
 * Keeps global navigation available before a Session exists.
 * @param props - Optional Session sources and authorized header slots.
 * @returns The persistent header with any selected Session's title and views.
 */
export function ConversationHeader({ sessionId, useSession, useConversation, renderSlot }: ConversationHeaderProps) {
  const session = useSession(s => s)
  const conversation = useConversation(s => s)
  const blank = session === undefined || conversation === undefined
    || (session.blank && conversationPhase(session, conversation) === 'blank')
  const ideEmptyCorner = sessionId === undefined && isDshIdeShell()
  return (
    <header className={clsx(css.header, blank && css.headerBlank)} data-window-drag>
      <div className={css.headerLeading} data-conversation-header-leading="">
        {renderSlot('conversation.header.leading', {})}
      </div>
      {sessionId === undefined
        // The empty title row keeps the blank-Session header height, so the
        // Hero centers its input card at the same offset before a Session exists.
        // IDE: keep the Sessions-sidebar expand glyph (compose-shell → ViewPane).
        ? (
          <div className={css.titleRow}>
            {ideEmptyCorner ? (
              <div className={css.headerCorner} data-conversation-header-corner="">
                <IdeSessionsSidebarExpand />
              </div>
            ) : null}
          </div>
        )
        : renderSlot('conversation.session.header', { hideChrome: blank })}
    </header>
  )
}
