/**
 * Compose-shell client plugin — same Cordis contract as ui-layout, thin root.
 * Built `lib/client.js` registers as `@deepseek-ai/dsh-client-ui-layout` so
 * Host bootClient required-entry audit still passes.
 */
import type { Context as ClientContext } from '@deepseek-ai/cordis'
import type { HostObservable } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { ShortcutCommandId } from '@deepseek-ai/dsh-client-shortcuts/client'
import { createLayoutStore } from '../../../ui-layout/src/client/stores.ts'
import { LayoutController, type PanelInfo } from '../../../ui-layout/src/client/service.ts'
import { ThemePresenter } from '../../../ui-layout/src/client/theme-presenter.ts'
import { en, ja, es, fr, de, ru, pt, zh } from '../../../ui-layout/src/client/shortcut-locales.ts'
import { ComposeShell } from './ComposeShell.tsx'

export { ComposeShell, LayoutController }
export type { PanelInfo }

export const inject = ['slots', 'theme', 'locale', 'shortcuts'] as const

export function apply(ctx: ClientContext): void {
	ctx.effect(() => ctx.locale.register('shortcuts.layout', { zh, en, ja, es, fr, de, ru, pt }), 'compose-shell: command labels')
	const t = ctx.locale.bind('shortcuts.layout')

	ctx.effect(() => {
		const query = typeof matchMedia === 'function'
			? matchMedia('(device-posture: folded) and (orientation: landscape)')
			: undefined
		const foldedLandscape: HostObservable<boolean> = {
			getSnapshot: () => query?.matches ?? false,
			subscribe: (listener) => {
				query?.addEventListener('change', listener)
				return () => { query?.removeEventListener('change', listener) }
			},
		}
		const handle = createLayoutStore()
		const instance = handle.create()
		const store: typeof handle = { ...handle, create: () => instance }
		const retainMainPanels = (): void => {
			instance.actions.retainMainPanels(ctx.slots.entries('main').flatMap(entry =>
				entry.options.key === undefined ? [] : [entry.options.key]))
		}
		const panelInfo: HostObservable<PanelInfo> = {
			getSnapshot: () => instance.getSnapshot().panelInfo,
			subscribe: listener => instance.subscribe(listener),
		}
		const layout = new LayoutController(
			instance.actions,
			id => ctx.slots.entries('main').some(entry => entry.options.key === id),
			panelInfo,
		)
		const disposePanelInfo = ctx.slots.provideRoot({ hooks: { panelInfo: layout.panelInfo } })
		const disposeService = ctx.reflect.provide('layout', layout)
		const disposeRegistration = ctx.slots.register({
			name: 'root',
			locale: 'common',
			children: {
				'sidebar': { kind: 'single', scope: 'root' },
				'main': { kind: 'keyed', scope: 'root' },
				'rightbar': { kind: 'single', scope: 'root' },
				'shell.bottom': { kind: 'single', scope: 'root' },
				'shell.overlay': { kind: 'list', scope: 'root' },
				'shell.leading': { kind: 'single', scope: 'root' },
			},
			store,
			inject: () => ({ hooks: { foldedLandscape } }),
		}, ComposeShell)
		const disposeShortcut = ctx.shortcuts.register({
			id: 'sidebar.left.toggle' as ShortcutCommandId,
			label: () => t('toggle'),
			aliases: ['sidebar', 'toggle left sidebar'],
			defaults: {
				'desktop:macos': { code: 'KeyB', modifiers: ['primary'] },
				'desktop:windows': { code: 'KeyB', modifiers: ['primary'] },
				'desktop:linux': { code: 'KeyB', modifiers: ['primary'] },
				'web:macos': { code: 'KeyB', modifiers: ['primary', 'alt'] },
				'web:windows': { code: 'KeyB', modifiers: ['primary', 'alt'] },
			},
			regions: ['page', 'editable'],
			modals: ['sidebar'],
			resolve: ({ modal }) => modal !== null && modal !== 'sidebar'
				? { status: 'pass' }
				: { status: 'handled', run: () => { layout.toggleSidebar() } },
		})
		const disposePanels = ctx.slots.subscribe('main', retainMainPanels)
		retainMainPanels()
		return () => {
			disposeShortcut()
			layout.dispose()
			disposePanels()
			disposeRegistration()
			disposePanelInfo()
			void disposeService()
		}
	}, 'compose-shell: service + root registration')

	ctx.effect(() => {
		const presenter = new ThemePresenter()
		presenter.start()
		type IdeThemeBridge = {
			subscribe?(listener: () => void): () => void
			applyHostPreference?(preference: 'light' | 'dark' | 'system'): void
		}
		const paint = (snapshot = ctx.theme.getTheme()) => {
			presenter.apply(snapshot)
			// DSH Appearance owns workbench chrome: push preference across the IDE bridge.
			const preference = snapshot.preference === 'light' || snapshot.preference === 'dark' || snapshot.preference === 'system'
				? snapshot.preference
				: snapshot.active.colorScheme
			try {
				(globalThis as { __DSH_IDE_THEME__?: IdeThemeBridge }).__DSH_IDE_THEME__
					?.applyHostPreference?.(preference)
			} catch {
				/* bridge optional outside IDE */
			}
		}
		paint()
		const offTheme = ctx.on('theme/change', paint)
		// Roots change and workbench colorScheme flips both notify here; ThemePresenter
		// resolves Host `system` against the bridge so AuxBar panels stay opaque.
		const bridge = (globalThis as { __DSH_IDE_THEME__?: IdeThemeBridge }).__DSH_IDE_THEME__
		const offRoots = bridge?.subscribe?.(() => { paint() })
		return () => {
			offTheme()
			offRoots?.()
			presenter.dispose()
		}
	}, 'compose-shell: theme presenter')
}
