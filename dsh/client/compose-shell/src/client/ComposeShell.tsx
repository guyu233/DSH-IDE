/**
 * Thin root occupant for IDE compose mode: no AppFrame grid.
 * Slots render with `display:contents` so ViewPane adopt sees live nodes.
 */
import { useEffect, useMemo, type ReactNode } from 'react'

type RenderSlot = (name: string, owner?: object, opts?: { entryKey?: string | null }) => ReactNode

type ComposeShellProps = {
	readonly renderSlot: RenderSlot
	readonly usePanelInfo: (sel: (info: { activePanelId: string | null }) => unknown) => unknown
	readonly actions: {
		setSidebar: (px: number) => void
		setViewportWidth: (w: number) => void
	}
}

const SIDEBAR_OWNER = { collapsed: false, width: 280, drawer: false, animating: false } as const
const RIGHTBAR_OWNER = { width: 0, viewportWidth: 1200, canShow: false } as const

function MainPanel(props: { usePanelInfo: ComposeShellProps['usePanelInfo']; renderSlot: RenderSlot }) {
	const panelId = props.usePanelInfo(info => info.activePanelId) as string | null
	return (
		<div data-dsh-compose-main="" style={{ display: 'contents' }}>
			{props.renderSlot('main', {}, { entryKey: panelId ?? 'conversation' })}
		</div>
	)
}

export function ComposeShell(props: ComposeShellProps) {
	const { renderSlot, usePanelInfo, actions } = props

	useEffect(() => {
		actions.setViewportWidth(Math.max(typeof window !== 'undefined' ? window.innerWidth : 1200, 1200))
		actions.setSidebar(280)
	}, [actions])

	const sidebar = useMemo(
		() => renderSlot('sidebar', SIDEBAR_OWNER),
		[renderSlot],
	)
	const main = useMemo(
		() => <MainPanel usePanelInfo={usePanelInfo} renderSlot={renderSlot} />,
		[usePanelInfo, renderSlot],
	)
	const rightbar = useMemo(
		() => renderSlot('rightbar', RIGHTBAR_OWNER),
		[renderSlot],
	)
	const leading = useMemo(() => renderSlot('shell.leading', {}), [renderSlot])
	const bottom = useMemo(() => renderSlot('shell.bottom', {}), [renderSlot])
	const overlays = useMemo(() => renderSlot('shell.overlay', {}), [renderSlot])

	return (
		<div data-dsh-compose-shell="" style={{ display: 'contents' }}>
			{sidebar}
			{main}
			{rightbar}
			{leading}
			{bottom}
			{overlays}
		</div>
	)
}
