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
const DSH_BLOCKS_GLOBAL = '__DSH_IDE_BLOCKS__'

type CanvasBridge = {
	main: HTMLElement | undefined
	sidebar: HTMLElement | undefined
	rightbar: HTMLElement | undefined
	subscribe: (listener: () => void) => () => void
}

type BlockBridge = {
	setNames: (names: readonly string[]) => void
}

function publishBlocks(scopes: Array<HTMLElement | null | undefined>): void {
	const bridge = (globalThis as Record<string, unknown>)[DSH_BLOCKS_GLOBAL] as BlockBridge | undefined
	if (!bridge || typeof bridge.setNames !== 'function') {
		return
	}
	const names = new Set<string>()
	for (const scope of scopes) {
		if (!scope) {
			continue
		}
		for (const element of scope.querySelectorAll<HTMLElement>('[data-slot]')) {
			const slot = element.getAttribute('data-slot')
			if (slot) {
				names.add(slot)
			}
		}
	}
	bridge.setNames([...names])
}

function getBridge(): CanvasBridge | undefined {
	const value = (globalThis as Record<string, unknown>)[DSH_CANVAS_GLOBAL]
	if (value && typeof value === 'object' && 'subscribe' in (value as object)) {
		return value as CanvasBridge
	}
	return undefined
}

/**
 * Wait for Surface to publish `__DSH_IDE_CANVAS__` — trap assignment, no interval poll.
 */
function whenCanvasBridge(onReady: (bridge: CanvasBridge) => void): () => void {
	const existing = getBridge()
	if (existing) {
		onReady(existing)
		return () => { /* already live */ }
	}

	const g = globalThis as Record<string, unknown>
	let current = g[DSH_CANVAS_GLOBAL]
	let disposed = false
	const descriptor = Object.getOwnPropertyDescriptor(g, DSH_CANVAS_GLOBAL)

	const restore = (): void => {
		try {
			if (descriptor) {
				Object.defineProperty(g, DSH_CANVAS_GLOBAL, descriptor)
			} else {
				delete g[DSH_CANVAS_GLOBAL]
				if (current !== undefined) {
					g[DSH_CANVAS_GLOBAL] = current
				}
			}
		} catch {
			/* property may be non-configurable after Surface installs it */
		}
	}

	const notify = (): void => {
		if (disposed) {
			return
		}
		const bridge = getBridge()
		if (!bridge) {
			return
		}
		disposed = true
		restore()
		onReady(bridge)
	}

	try {
		Object.defineProperty(g, DSH_CANVAS_GLOBAL, {
			configurable: true,
			enumerable: true,
			get: () => current,
			set: (value: unknown) => {
				current = value
				notify()
			},
		})
	} catch {
		return () => { /* none */ }
	}

	return () => {
		disposed = true
		restore()
	}
}

function useIdeCanvas(kind: 'main' | 'sidebar' | 'rightbar'): HTMLElement | null {
	const [target, setTarget] = useState<HTMLElement | null>(() => getBridge()?.[kind] ?? null)

	useEffect(() => {
		let unsubscribe: (() => void) | undefined
		let stopWatch: (() => void) | undefined

		const attach = (bridge: CanvasBridge): void => {
			setTarget(bridge[kind] ?? null)
			if (unsubscribe === undefined) {
				unsubscribe = bridge.subscribe(() => setTarget(bridge[kind] ?? null))
			}
		}

		stopWatch = whenCanvasBridge(attach)
		return () => {
			stopWatch?.()
			unsubscribe?.()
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
	// Publish the measured host-box width only — never inflate to a Desktop
	// AppFrame floor (was Math.max(..., 1200)). RightbarSeat uses
	// viewportWidth < 768 for autoFullscreen; a fake ≥1200 forced wide-desktop
	// layout decisions inside a narrow AuxBar/EditorPane (IDE-DEF-03 / G14).
	const rightbarOwner = useMemo(
		() => ({
			width: rightbarTarget ? Math.max(rightbarWidth, 320) : 0,
			viewportWidth,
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

	const parkRef = useRef<HTMLDivElement | null>(null)

	// DSH_IDE_BLOCKS: compose owns portal trees and publishes nested [data-slot] names.
	// Subtree observe stays on these hosts only — shell chrome never scans the document.
	useLayoutEffect(() => {
		const scopes = [sidebarTarget, mainTarget, rightbarTarget, parkRef.current]
		const publish = (): void => { publishBlocks(scopes) }
		publish()
		if (typeof MutationObserver === 'undefined') {
			return
		}
		const observer = new MutationObserver(publish)
		for (const scope of scopes) {
			if (scope) {
				observer.observe(scope, { childList: true, subtree: true })
			}
		}
		return () => { observer.disconnect() }
	}, [sidebarTarget, mainTarget, rightbarTarget])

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
			<div ref={parkRef} data-dsh-compose-shell="" data-dsh-compose-park="" style={parkStyle}>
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
