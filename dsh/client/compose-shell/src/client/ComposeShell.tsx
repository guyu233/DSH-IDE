/**
 * Dual-canvas compose root: one React mount, sidebar/main portaled into IDE
 * ViewPane canvases via `globalThis.__DSH_IDE_CANVAS__`. No AppFrame grid, no
 * display:contents steal shell for SlotHost adopt.
 */
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

type RenderSlot = (name: string, owner?: object, opts?: { entryKey?: string | null }) => ReactNode

type ComposeShellProps = {
	readonly renderSlot: RenderSlot
	readonly usePanelInfo: (sel: (info: { activePanelId: string | null }) => unknown) => unknown
	readonly actions: {
		setSidebar: (px: number) => void
		setViewportWidth: (w: number) => void
	}
}

const DSH_CANVAS_GLOBAL = '__DSH_IDE_CANVAS__'

type CanvasBridge = {
	main: HTMLElement | undefined
	sidebar: HTMLElement | undefined
	subscribe: (listener: () => void) => () => void
}

function getBridge(): CanvasBridge | undefined {
	const value = (globalThis as Record<string, unknown>)[DSH_CANVAS_GLOBAL]
	if (value && typeof value === 'object' && 'subscribe' in (value as object)) {
		return value as CanvasBridge
	}
	return undefined
}

function useIdeCanvas(kind: 'main' | 'sidebar'): HTMLElement | null {
	const [target, setTarget] = useState<HTMLElement | null>(() => getBridge()?.[kind] ?? null)

	useEffect(() => {
		let unsubscribe: (() => void) | undefined
		let poll: number | undefined

		const sync = (): void => {
			const bridge = getBridge()
			setTarget(bridge?.[kind] ?? null)
			if (bridge && unsubscribe === undefined) {
				unsubscribe = bridge.subscribe(() => setTarget(bridge[kind] ?? null))
				if (poll !== undefined) {
					window.clearInterval(poll)
					poll = undefined
				}
			}
		}

		sync()
		// Bridge is installed by the IDE surface service; poll briefly until present.
		poll = window.setInterval(sync, 100)
		return () => {
			unsubscribe?.()
			if (poll !== undefined) {
				window.clearInterval(poll)
			}
		}
	}, [kind])

	return target
}

function useCanvasWidth(el: HTMLElement | null, fallback: number): number {
	const [width, setWidth] = useState(fallback)
	const lastWidth = useRef(0)
	useLayoutEffect(() => {
		if (!el) {
			lastWidth.current = fallback
			setWidth(fallback)
			return
		}
		// Sash drags resize the canvas every frame, and publishing every frame
		// re-renders the whole compose shell plus every transcript row. Publish
		// the first change immediately — a discrete toggle (sidebar on/off) must
		// never lay out at the stale width — then coalesce the rest of a burst
		// into one trailing update.
		let timer: number | undefined
		let pending: number | undefined
		const publish = (next: number): void => {
			lastWidth.current = next
			setWidth(next)
		}
		const flush = (): void => {
			timer = undefined
			const next = pending
			pending = undefined
			if (next === undefined || !el.isConnected) {
				return
			}
			publish(next)
		}
		const schedule = (next: number): void => {
			if (next <= 0) {
				// A hidden canvas (collapsed ViewPane) has zero width; report it so
				// the shell does not keep laying out at a stale column width.
				lastWidth.current = 0
				pending = undefined
				setWidth(0)
				return
			}
			if (Math.abs(next - lastWidth.current) < 1 && timer === undefined) {
				return
			}
			if (timer === undefined) {
				publish(next)
				timer = window.setTimeout(flush, 80)
				return
			}
			pending = next
		}
		const initial = el.clientWidth
		if (initial > 0) {
			lastWidth.current = initial
			setWidth(initial)
		} else {
			lastWidth.current = 0
			setWidth(0)
		}
		if (typeof ResizeObserver === 'undefined') {
			return
		}
		const observer = new ResizeObserver(entries => {
			const entry = entries.at(-1)
			if (entry !== undefined) {
				schedule(entry.contentRect.width)
			}
		})
		observer.observe(el)
		return () => {
			if (timer !== undefined) {
				window.clearTimeout(timer)
			}
			observer.disconnect()
		}
	}, [el, fallback])
	return width
}

const canvasFillStyle: CSSProperties = {
	width: '100%',
	height: '100%',
	minWidth: 0,
	minHeight: 0,
	display: 'flex',
	flexDirection: 'column',
	overflow: 'hidden',
	boxSizing: 'border-box',
}

function MainPanel(props: { usePanelInfo: ComposeShellProps['usePanelInfo']; renderSlot: RenderSlot }) {
	const panelId = props.usePanelInfo(info => info.activePanelId) as string | null
	return (
		<div data-dsh-compose-main="" style={canvasFillStyle}>
			{props.renderSlot('main', {}, { entryKey: panelId ?? 'conversation' })}
		</div>
	)
}

export function ComposeShell(props: ComposeShellProps) {
	const { renderSlot, usePanelInfo, actions } = props
	const sidebarTarget = useIdeCanvas('sidebar')
	const mainTarget = useIdeCanvas('main')
	const mainWidth = useCanvasWidth(mainTarget, 0)
	const measuredSidebarWidth = useCanvasWidth(sidebarTarget, -1)
	const sidebarWidth = measuredSidebarWidth > 0 ? measuredSidebarWidth : 280
	// Each canvas renders one column on its own, so the conversation must solve
	// its responsive layout against its real column width. Summing both columns
	// makes the header lay out at the frame width and overflow the 420px pane.
	const viewportWidth = Math.max(mainWidth > 0 ? mainWidth : 320, 320)

	useEffect(() => {
		// The frame width is the sum of the actual IDE canvases, not the whole
		// workbench window: an AuxBar-hosted chat must solve its responsive
		// layout against its own column or content overflows the pane.
		actions.setViewportWidth(viewportWidth)
		// Prefer canvas width; do not fight ViewPane with a fixed AppFrame preference.
		actions.setSidebar(Math.max(sidebarWidth, 200))
	}, [actions, sidebarWidth, viewportWidth])

	const sidebarOwner = useMemo(
		() => ({ collapsed: false, width: Math.max(sidebarWidth, 200), drawer: false, animating: false }),
		[sidebarWidth],
	)
	const rightbarOwner = useMemo(
		() => ({ width: 0, viewportWidth: 1200, canShow: false }),
		[],
	)

	const sidebar = useMemo(
		() => renderSlot('sidebar', sidebarOwner),
		[renderSlot, sidebarOwner],
	)
	const main = useMemo(
		() => <MainPanel usePanelInfo={usePanelInfo} renderSlot={renderSlot} />,
		[usePanelInfo, renderSlot],
	)
	const rightbar = useMemo(
		() => renderSlot('rightbar', rightbarOwner),
		[renderSlot, rightbarOwner],
	)
	const leading = useMemo(() => renderSlot('shell.leading', {}), [renderSlot])
	const bottom = useMemo(() => renderSlot('shell.bottom', {}), [renderSlot])
	const overlays = useMemo(() => renderSlot('shell.overlay', {}), [renderSlot])

	const parkStyle: CSSProperties = {
		position: 'fixed',
		left: 0,
		top: 0,
		width: 0,
		height: 0,
		overflow: 'hidden',
		visibility: 'hidden',
		pointerEvents: 'none',
		zIndex: -1,
	}

	return (
		<>
			{sidebarTarget
				? createPortal(
					<div data-dsh-canvas-slot="sidebar" style={{ ...canvasFillStyle, width: measuredSidebarWidth > 0 ? measuredSidebarWidth : '100%' }}>{sidebar}</div>,
					sidebarTarget,
				)
				: null}
			{mainTarget
				? createPortal(
					<div
						data-dsh-canvas-slot="main"
						style={{ ...canvasFillStyle, position: 'relative', width: mainWidth > 0 ? mainWidth : '100%' }}
						onPointerOverCapture={event => {
							const trigger = (event.target as HTMLElement | null)?.closest<HTMLElement>('[data-sidebar-right-expand]')
							if (trigger === null || trigger === undefined) {
								return
							}
							const label = 'Open conversation sidebar'
							if (trigger.getAttribute('aria-label') !== label) {
								trigger.setAttribute('aria-label', label)
								trigger.setAttribute('title', label)
							}
						}}
						onClickCapture={event => {
							// The DSH right sidebar is not a product surface; its header
							// toggle now opens the conversation sidebar ViewPane instead.
							const trigger = (event.target as HTMLElement | null)?.closest('[data-sidebar-right-expand]')
							if (trigger === null || trigger === undefined) {
								return
							}
							event.preventDefault()
							event.stopPropagation()
							window.dispatchEvent(new CustomEvent('dsh-ide:toggle-sidebar-panel'))
						}}
					>
						{main}
					</div>,
					mainTarget,
				)
				: null}
			<div data-dsh-compose-shell="" data-dsh-compose-park="" style={parkStyle}>
				{!sidebarTarget ? <div data-dsh-canvas-slot="sidebar-park">{sidebar}</div> : null}
				{!mainTarget ? <div data-dsh-canvas-slot="main-park">{main}</div> : null}
				{rightbar}
				{leading}
				{bottom}
				{overlays}
			</div>
		</>
	)
}
