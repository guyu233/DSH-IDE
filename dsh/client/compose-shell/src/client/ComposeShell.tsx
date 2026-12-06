/**
 * Dual-canvas compose root: one React mount, sidebar/main/rightbar portaled
 * into IDE ViewPane / editor canvases via `globalThis.__DSH_IDE_CANVAS__`.
 * No AppFrame grid, no display:contents steal shell for SlotHost adopt.
 *
 * Geometry ownership: the IDE hosts own canvases. This shell never writes
 * width, height, position or transform onto a canvas or its slot wrapper.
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
	rightbar: HTMLElement | undefined
	subscribe: (listener: () => void) => () => void
}

function getBridge(): CanvasBridge | undefined {
	const value = (globalThis as Record<string, unknown>)[DSH_CANVAS_GLOBAL]
	if (value && typeof value === 'object' && 'subscribe' in (value as object)) {
		return value as CanvasBridge
	}
	return undefined
}

function useIdeCanvas(kind: 'main' | 'sidebar' | 'rightbar'): HTMLElement | null {
	const [target, setTarget] = useState<HTMLElement | null>(() => getBridge()?.[kind] ?? null)

	useEffect(() => {
		let unsubscribe: (() => void) | undefined
		let poll: number | undefined

		const attach = (bridge: NonNullable<ReturnType<typeof getBridge>>): void => {
			setTarget(bridge[kind] ?? null)
			if (unsubscribe === undefined) {
				unsubscribe = bridge.subscribe(() => setTarget(bridge[kind] ?? null))
			}
			if (poll !== undefined) {
				window.clearInterval(poll)
				poll = undefined
			}
		}

		const existing = getBridge()
		if (existing) {
			attach(existing)
			return () => {
				unsubscribe?.()
			}
		}

		const sync = (): void => {
			const bridge = getBridge()
			if (bridge) {
				attach(bridge)
			}
		}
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
		const publish = (next: number): void => {
			lastWidth.current = next
			setWidth(next)
		}
		let timer: number | undefined
		const schedule = (next: number): void => {
			if (next <= 0) {
				if (timer !== undefined) {
					window.clearTimeout(timer)
					timer = undefined
				}
				lastWidth.current = 0
				setWidth(0)
				return
			}
			if (Math.abs(next - lastWidth.current) < 1 && timer === undefined) {
				return
			}
			if (timer !== undefined) {
				window.clearTimeout(timer)
			}
			timer = window.setTimeout(() => {
				timer = undefined
				publish(next)
			}, 80)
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
	alignItems: 'stretch',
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
	const rightbarTarget = useIdeCanvas('rightbar')
	const mainWidth = useCanvasWidth(mainTarget, 0)
	const measuredSidebarWidth = useCanvasWidth(sidebarTarget, -1)
	const rightbarWidth = useCanvasWidth(rightbarTarget, 0)
	const sidebarWidth = measuredSidebarWidth > 0 ? measuredSidebarWidth : 280
	const viewportWidth = Math.max(mainWidth > 0 ? mainWidth : 320, 320)
	const published = useRef({ viewport: -1, sidebar: -1 })

	useEffect(() => {
		if (published.current.viewport !== viewportWidth) {
			published.current.viewport = viewportWidth
			actions.setViewportWidth(viewportWidth)
		}
		if (published.current.sidebar !== sidebarWidth) {
			published.current.sidebar = sidebarWidth
			actions.setSidebar(Math.max(sidebarWidth, 200))
		}
	}, [actions, sidebarWidth, viewportWidth])

	const sidebarOwner = useMemo(
		() => ({ collapsed: false, width: undefined, drawer: false, animating: false }),
		[],
	)
	const rightbarOwner = useMemo(
		() => ({
			width: rightbarTarget ? Math.max(rightbarWidth, 320) : 0,
			viewportWidth: Math.max(viewportWidth, 1200),
			canShow: !!rightbarTarget,
		}),
		[rightbarTarget, rightbarWidth, viewportWidth],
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
	const mainSlotStyle = useMemo(() => ({ ...canvasFillStyle, position: 'relative' as const }), [])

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
					<div data-dsh-canvas-slot="sidebar" data-slot="sidebar" style={canvasFillStyle}>{sidebar}</div>,
					sidebarTarget,
				)
				: null}
			{mainTarget
				? createPortal(
					<div
						data-dsh-canvas-slot="main"
						data-slot="main"
						style={mainSlotStyle}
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
							// Header right-panel glyph → session sidebar ViewPane (not official rightbar).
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
			{rightbarTarget
				? createPortal(
					<div data-dsh-canvas-slot="rightbar" data-slot="rightbar" style={canvasFillStyle}>{rightbar}</div>,
					rightbarTarget,
				)
				: null}
			<div data-dsh-compose-shell="" data-dsh-compose-park="" style={parkStyle}>
				{!sidebarTarget ? <div data-dsh-canvas-slot="sidebar-park">{sidebar}</div> : null}
				{!mainTarget ? <div data-dsh-canvas-slot="main-park">{main}</div> : null}
				{!rightbarTarget ? <div data-dsh-canvas-slot="rightbar-park">{rightbar}</div> : null}
				{leading}
				{bottom}
				{overlays}
			</div>
		</>
	)
}
