/*---------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------*/

/**
 * DSH settings-section UI (wave-3 canonical home; migrated from
 * `packages/host/catalog/src/30-catalog-ui.ts`).
 *
 * Pure browser React/DOM components for the DSH-IDE settings page: open-IDE
 * button, startup-window policy row, Editor AI slot pickers, and the settings
 * nav icon. The Host catalog registers these into the DSH client's
 * `settings.section` slot (Desktop shell stays Host) and embeds this file at
 * build time (`packages/host/scripts/build-catalog-client.mjs`), so Desktop and
 * IDE share ONE source of truth.
 *
 * The ambient declarations below name the Host-catalog-scope helpers the
 * components use when embedded; they are type-only and erased by esbuild.
 */

declare const React: any
declare function EditorMenuIcon(): any
declare const STARTUP_ROUTE: string
declare const EDITOR_AI_ROUTE: string
declare function isEmbeddedInDshIde(): boolean
declare function openEditorWithoutFolder(t: (key: string) => string, notify: (message: string, ok?: boolean) => void): void
declare function openIdeSettings(t: (key: string) => string, notify: (message: string, ok?: boolean) => void): void
declare function fetchEditorAiSlots(): Promise<{ tab: any; inlineEdit: any }>
declare function loadEditorAiCatalog(remote: any, llm: any): Promise<any[]>
declare function editorAiOptionKey(provider: string, model: string): string
declare function normalizeEditorAiSlot(value: any): any

/**
 * New-Session row option: the global "open the editor" entry.
 *
 * `conversation.hero.options` is the row's only plugin seat — "compact options
 * right-aligned in the New Session row after the workspace and preset
 * controls" — so this lands beside the other row options, not glued to the
 * mode button. It starts an IDE with nothing open; the context-menu rows keep
 * their session/workspace directory.
 */
export function EditorHeroOption({ t, notify }: { t: (key: string) => string; notify: (message: string, ok?: boolean) => void }) {
	if (isEmbeddedInDshIde()) return null
	return React.createElement('button', {
		type: 'button',
		'aria-label': t('menu'),
		title: t('menu'),
		'data-dsh-ide-hero-option': 'editor',
		style: {
			display: 'inline-flex',
			alignItems: 'center',
			gap: '6px',
			height: '28px',
			padding: '0 8px',
			border: 'none',
			borderRadius: '6px',
			background: 'transparent',
			color: 'var(--dsw-alias-label-secondary, inherit)',
			font: 'inherit',
			cursor: 'pointer',
		},
		onClick: () => { void openEditorWithoutFolder(t, notify) },
	}, React.createElement(EditorMenuIcon), React.createElement('span', null, t('menu')))
}

/**
 * Settings entry "DSH-IDE".
 * - Desktop: launch/focus the last IDE window and show its settings tab.
 * - Inside DSH-IDE: open the settings editor tab directly (no relaunch).
 */
export function DshIdeSettingsSection({ t, notify, getLlm, getRemote }: { t: (key: string) => string; notify: (message: string, ok?: boolean) => void; getLlm: () => any; getRemote: () => any }) {
	const embedded = isEmbeddedInDshIde()
	const onClick = () => {
		if (embedded) {
			// C4 typed facade (stage-6): no `(window as any).__DSH_IDE__`; the bridge
			// shape lives in dshClientBridge.ts and this file is bundled standalone
			// into the Host catalog, so read the same global shape structurally.
			type SettingsBridge = {
				readonly runCommand?: (id: string, ...args: unknown[]) => Promise<unknown>
			}
			const bridge = (window as unknown as { __DSH_IDE__?: SettingsBridge }).__DSH_IDE__
			if (bridge && typeof bridge.runCommand === 'function') {
				// W3: runCommand is a Promise bus request — success means {ok:true}, not "dispatched".
				void bridge.runCommand('dsh.openSettings').then((result: unknown) => {
					if (result !== null && typeof result === 'object' && (result as { ok?: unknown }).ok === true) return
					notify(t('failure'), false)
				})
				return
			}
			notify(t('failure'), false)
			return
		}
		void openIdeSettings(t, notify)
	}
	return React.createElement('div', {
		style: { display: 'flex', flexDirection: 'column', gap: '8px', padding: '4px 0' },
	},
		React.createElement('button', {
			type: 'button',
			'data-dsh-ide-settings-open': 'editor',
			style: {
				display: 'inline-flex',
				alignItems: 'center',
				gap: '8px',
				alignSelf: 'flex-start',
				height: '32px',
				padding: '0 12px',
				border: '1px solid var(--dsw-alias-border-l3, rgba(128,128,128,0.35))',
				borderRadius: '6px',
				background: 'transparent',
				color: 'var(--dsw-alias-label-primary, inherit)',
				font: 'inherit',
				cursor: 'pointer',
			},
			onClick,
		}, React.createElement(EditorMenuIcon), React.createElement('span', null, t('settingsOpenIde'))),
		React.createElement('span', {
			style: { color: 'var(--dsw-alias-label-tertiary, inherit)', fontSize: '12px' },
		}, t('settingsOpenIdeHint')),
		React.createElement(DshStartupWindowRow, { t, notify }),
		React.createElement(DshEditorAiSettingsRow, { t, notify, getLlm, getRemote }),
	)
}

/** The three product startup targets, in render order. */
export const STARTUP_TARGETS = ['ide', 'desktop', 'last']

/** Locale keys stay flat: the DICT generator emits identifier-style keys only. */
export const STARTUP_LABEL_KEYS = {
	ide: 'startupIde',
	desktop: 'startupDesktop',
	last: 'startupLast',
}
export const STARTUP_HINT_KEYS = {
	ide: 'startupIdeHint',
	desktop: 'startupDesktopHint',
	last: 'startupLastHint',
}

/**
 * Startup-window policy control.
 *
 * `GET/POST /dsh-ide/startup` is the only wire: the Launch layer owns the
 * decision, so the panel never invents a second copy of it.
 */
export function DshStartupWindowRow({ t, notify }: { t: (key: string) => string; notify: (message: string, ok?: boolean) => void }) {
	const [target, setTarget] = React.useState(null)
	const [saved, setSaved] = React.useState(null)
	/** @type {{ kind: 'load' | 'save', detail: string } | null} */
	const [failed, setFailed] = React.useState(null)
	const [saving, setSaving] = React.useState(false)

	React.useEffect(() => {
		let cancelled = false
		fetch(STARTUP_ROUTE, {
			method: 'GET',
			credentials: 'same-origin',
			headers: { accept: 'application/json' },
		}).then(response => (response.ok ? response.json() : Promise.reject(new Error(String(response.status)))))
			.then(payload => {
				if (cancelled) return
				const value = typeof payload?.target === 'string' ? payload.target : null
				setTarget(value)
				setSaved(value)
			})
			.catch(error => {
				if (!cancelled) setFailed({ kind: 'load', detail: String(error?.message ?? error).slice(0, 120) })
			})
		return () => { cancelled = true }
	}, [])

	const select = (value: any) => {
		if (saving || value === target) return
		setSaving(true)
		setFailed(null)
		fetch(STARTUP_ROUTE, {
			method: 'POST',
			credentials: 'same-origin',
			headers: { 'content-type': 'application/json', accept: 'application/json' },
			body: JSON.stringify({ target: value }),
		}).then(async response => {
			if (!response.ok) {
				const text = await response.text().catch(() => '')
				throw new Error(text || String(response.status))
			}
			return response.json()
		}).then(payload => {
			const next = typeof payload?.target === 'string' ? payload.target : value
			setTarget(next)
			setSaved(next)
			notify(t('menu'), true)
		}).catch(error => {
			// `saved` is null until the initial GET resolves. Falling back to the
			// current target keeps a click that raced the load from clearing the
			// selection the user just saw.
			setTarget(saved ?? target)
			setFailed({ kind: 'save', detail: String(error?.message ?? error).slice(0, 120) })
			notify(`${t('startupSaveFailed')}`, false)
		}).finally(() => {
			setSaving(false)
		})
	}

	const rowStyle = {
		display: 'flex',
		flexDirection: 'column',
		gap: '6px',
		paddingTop: '8px',
		borderTop: '1px solid var(--dsw-alias-border-l2, rgba(128,128,128,0.2))',
	}
	const optionStyle = (active: boolean) => ({
		display: 'flex',
		flexDirection: 'column',
		alignItems: 'flex-start',
		gap: '2px',
		padding: '6px 10px',
		border: `1px solid var(--dsw-alias-border-${active ? 'l1' : 'l2'}, rgba(128,128,128,${active ? 0.6 : 0.25}))`,
		borderRadius: '6px',
		background: active ? 'var(--dsw-alias-surface-l2, rgba(128,128,128,0.12))' : 'transparent',
		color: 'var(--dsw-alias-label-primary, inherit)',
		font: 'inherit',
		textAlign: 'left',
		cursor: saving ? 'progress' : 'pointer',
	})

	return React.createElement('div', {
		style: rowStyle,
		role: 'radiogroup',
		'aria-label': t('startupTitle'),
		'data-dsh-ide-startup': 'row',
	},
		React.createElement('div', {
			style: { display: 'flex', flexDirection: 'column', gap: '2px' },
		},
			React.createElement('span', {
				style: { color: 'var(--dsw-alias-label-primary, inherit)', fontSize: '13px' },
			}, t('startupTitle')),
			React.createElement('span', {
				style: { color: 'var(--dsw-alias-label-tertiary, inherit)', fontSize: '12px' },
			}, t('startupHint')),
		),
		...STARTUP_TARGETS.map(value => React.createElement('button', {
			key: value,
			type: 'button',
			role: 'radio',
			'aria-checked': target === value ? 'true' : 'false',
			'data-dsh-ide-startup-option': value,
			disabled: saving,
			style: optionStyle(target === value),
			onClick: () => select(value),
		},
			React.createElement('span', { style: { fontSize: '13px' } }, t((STARTUP_LABEL_KEYS as Record<string, string>)[value])),
			React.createElement('span', {
				style: { color: 'var(--dsw-alias-label-tertiary, inherit)', fontSize: '12px' },
			}, t((STARTUP_HINT_KEYS as Record<string, string>)[value])),
		)),
		failed === null ? null : React.createElement('span', {
			role: 'alert',
			'data-dsh-ide-startup-error': failed.kind,
			style: { color: 'var(--dsw-alias-label-error, #d93f3f)', fontSize: '12px' },
		}, t(failed.kind === 'save' ? 'startupSaveFailed' : 'startupLoadFailed')),
	)
}

/**
 * Tab / single-shot generation model + reasoning-effort pickers.
 * Catalog = Host `remote.models.catalog()` (same as 「模型」页 / composer)，
 * with lazy `llm.listProviders` only as fallback.
 *
 * Wave 4 perf: the saved slots (GET /dsh-ide/editor-ai) are read ONCE; only the
 * model catalog is retried while the Host catalog / lazy llm is still landing,
 * with a short bounded backoff instead of 40 × 250 ms unconditional polling.
 */
export function DshEditorAiSettingsRow({ t, notify, getLlm, getRemote }: { t: (key: string) => string; notify: (message: string, ok?: boolean) => void; getLlm: () => any; getRemote: () => any }) {
	const [catalog, setCatalog] = React.useState([])
	const [slots, setSlots] = React.useState({ tab: null, inlineEdit: null })
	const [failed, setFailed] = React.useState(null)
	const [saving, setSaving] = React.useState(false)
	const [catalogReady, setCatalogReady] = React.useState(false)

	React.useEffect(() => {
		let cancelled = false
		let tries = 0
		let timer: number | undefined
		const backoffMs = [250, 500, 1000, 2000]
		const loadCatalog = async () => {
			try {
				const remote = typeof getRemote === 'function' ? getRemote() : undefined
				const llm = typeof getLlm === 'function' ? getLlm() : undefined
				const options = await loadEditorAiCatalog(remote, llm)
				if (cancelled) return
				setCatalog(options)
				// Host catalog / lazy llm may land a beat after Settings mounts — retry the
				// catalog only, bounded (4 attempts, max 2 s backoff), never re-GET the slots.
				if (options.length === 0 && tries < backoffMs.length) {
					const delay = backoffMs[tries] ?? 2000
					tries += 1
					setCatalogReady(tries > 1)
					timer = window.setTimeout(() => { if (!cancelled) void loadCatalog() }, delay)
					return
				}
				setCatalogReady(true)
			} catch (error) {
				if (!cancelled) {
					setFailed({ kind: 'load', detail: String((error as any)?.message ?? error).slice(0, 120) })
					setCatalogReady(true)
				}
			}
		}
		const load = async () => {
			try {
				const policy = await fetchEditorAiSlots()
				if (cancelled) return
				setSlots({ tab: policy.tab, inlineEdit: policy.inlineEdit })
			} catch (error) {
				if (cancelled) return
				// IDE-DEF-27: keep the saved slots untouched; no default fallback here.
				setFailed({ kind: 'load', detail: String((error as any)?.message ?? error).slice(0, 120) })
				setCatalogReady(true)
				return
			}
			await loadCatalog()
		}
		void load()
		return () => { cancelled = true; if (timer !== undefined) window.clearTimeout(timer) }
	}, [getLlm, getRemote])

	const persist = (kind: string, nextSlot: any) => {
		if (saving) return
		setSaving(true)
		setFailed(null)
		const body = { [kind]: nextSlot }
		fetch(EDITOR_AI_ROUTE, {
			method: 'POST',
			credentials: 'same-origin',
			headers: { 'content-type': 'application/json', accept: 'application/json' },
			body: JSON.stringify(body),
		}).then(async response => {
			if (!response.ok) {
				const text = await response.text().catch(() => '')
				throw new Error(text || String(response.status))
			}
			return response.json()
		}).then(payload => {
			setSlots({
				tab: normalizeEditorAiSlot(payload?.tab) ?? (kind === 'tab' ? nextSlot : slots.tab),
				inlineEdit: normalizeEditorAiSlot(payload?.inlineEdit)
					?? (kind === 'inlineEdit' ? nextSlot : slots.inlineEdit),
			})
			notify(t('menu'), true)
		}).catch(error => {
			setFailed({ kind: 'save', detail: String((error as any)?.message ?? error).slice(0, 120) })
			notify(`${t('editorAiSaveFailed')}`, false)
		}).finally(() => {
			setSaving(false)
		})
	}

	const rowStyle = {
		display: 'flex',
		flexDirection: 'column',
		gap: '8px',
		paddingTop: '8px',
		borderTop: '1px solid var(--dsw-alias-border-l2, rgba(128,128,128,0.2))',
	}
	const selectStyle = {
		height: '28px',
		maxWidth: '100%',
		padding: '0 8px',
		border: '1px solid var(--dsw-alias-border-l2, rgba(128,128,128,0.35))',
		borderRadius: '6px',
		background: 'var(--dsw-alias-surface-l1, transparent)',
		color: 'var(--dsw-alias-label-primary, inherit)',
		font: 'inherit',
		fontSize: '12px',
	}

	const renderSlot = (kind: string, labelKey: string) => {
		const slot = (slots as Record<string, any>)[kind]
		const selectedKey = slot ? editorAiOptionKey(slot.provider, slot.model) : ''
		const selected = catalog.find((row: any) => row.key === selectedKey) ?? null
		const efforts = selected?.efforts ?? []
		const onModelChange = (event: any) => {
			const key = event?.target?.value ?? ''
			const row = catalog.find((entry: any) => entry.key === key)
			if (!row) return
			const minEffort = row.efforts[0]
			persist(kind, {
				provider: row.provider,
				model: row.model,
				...(minEffort ? { reasoningEffort: minEffort } : {}),
			})
		}
		const onEffortChange = (event: any) => {
			const value = event?.target?.value ?? ''
			if (!slot) return
			persist(kind, {
				provider: slot.provider,
				model: slot.model,
				...(value ? { reasoningEffort: value } : {}),
			})
		}
		return React.createElement('div', {
			key: kind,
			'data-dsh-ide-editor-ai-slot': kind,
			style: { display: 'flex', flexDirection: 'column', gap: '4px' },
		},
			React.createElement('span', {
				style: { color: 'var(--dsw-alias-label-primary, inherit)', fontSize: '13px' },
			}, t(labelKey)),
			React.createElement('label', {
				style: { display: 'flex', flexDirection: 'column', gap: '2px', fontSize: '12px' },
			},
				React.createElement('span', {
					style: { color: 'var(--dsw-alias-label-tertiary, inherit)' },
				}, t('editorAiModel')),
				React.createElement('select', {
					'data-dsh-ide-editor-ai-model': kind,
					value: selectedKey,
					disabled: saving || catalog.length === 0,
					style: selectStyle,
					onChange: onModelChange,
					'aria-label': `${t(labelKey)} ${t('editorAiModel')}`,
				},
					catalog.length === 0
						? React.createElement('option', { value: '' }, catalogReady ? t('editorAiCatalogEmpty') : '…')
						: [
							!selectedKey ? React.createElement('option', { key: '', value: '' }, t('editorAiEffortDefault')) : null,
							...catalog.map((row: any) => React.createElement('option', {
								key: row.key,
								value: row.key,
							}, row.label)),
						],
				),
			),
			efforts.length === 0 ? null : React.createElement('label', {
				style: { display: 'flex', flexDirection: 'column', gap: '2px', fontSize: '12px' },
			},
				React.createElement('span', {
					style: { color: 'var(--dsw-alias-label-tertiary, inherit)' },
				}, t('editorAiEffort')),
				React.createElement('select', {
					'data-dsh-ide-editor-ai-effort': kind,
					value: slot?.reasoningEffort && efforts.includes(slot.reasoningEffort)
						? slot.reasoningEffort
						: (efforts[0] ?? ''),
					disabled: saving || !slot,
					style: selectStyle,
					onChange: onEffortChange,
					'aria-label': `${t(labelKey)} ${t('editorAiEffort')}`,
				},
					...efforts.map((effort: string) => React.createElement('option', {
						key: effort,
						value: effort,
					}, effort)),
				),
			),
		)
	}

	return React.createElement('div', {
		style: rowStyle,
		'data-dsh-ide-editor-ai': 'row',
	},
		React.createElement('div', {
			style: { display: 'flex', flexDirection: 'column', gap: '2px' },
		},
			React.createElement('span', {
				style: { color: 'var(--dsw-alias-label-primary, inherit)', fontSize: '13px' },
			}, t('editorAiTitle')),
			React.createElement('span', {
				style: { color: 'var(--dsw-alias-label-tertiary, inherit)', fontSize: '12px' },
			}, t('editorAiHint')),
		),
		renderSlot('tab', 'editorAiTab'),
		renderSlot('inlineEdit', 'editorAiInlineEdit'),
		failed === null ? null : React.createElement('span', {
			role: 'alert',
			'data-dsh-ide-editor-ai-error': failed.kind,
			style: { color: 'var(--dsw-alias-label-error, #d93f3f)', fontSize: '12px' },
		}, t(failed.kind === 'save' ? 'editorAiSaveFailed' : 'editorAiLoadFailed')),
	)
}

/** Nav glyph for the DSH-IDE settings row; same brand mark as the menu icon. */
export function DshIdeSettingsIcon({ size }: { size: number }) {
	return React.createElement('svg', {
		viewBox: '0 0 64 64', width: size, height: size, 'aria-hidden': true,
		focusable: false, fill: 'none', style: { display: 'block' },
	},
		React.createElement('rect', { x: 6, y: 10, width: 40, height: 30, rx: 3.5, fill: '#3D5A80' }),
		React.createElement('rect', { x: 9, y: 13, width: 34, height: 22, rx: 1.5, fill: '#E8F1FF' }),
		React.createElement('path', {
			d: 'M14 18.5 L17.5 22 L14 25.5', stroke: '#4D6BFE', strokeWidth: 1.8,
			strokeLinecap: 'round', strokeLinejoin: 'round',
		}),
		React.createElement('path', {
			d: 'M22 18.5 L18.5 22 L22 25.5', stroke: '#4D6BFE', strokeWidth: 1.8,
			strokeLinecap: 'round', strokeLinejoin: 'round',
		}),
		React.createElement('path', {
			d: 'M25.5 27.5h6.5M25.5 30.5h10M25.5 33.5h8', stroke: '#6B8CFF', strokeWidth: 1.6,
			strokeLinecap: 'round',
		}),
		React.createElement('path', {
			d: 'M4 40.5 H48 C49.2 40.5 50 41.3 50 42.2 C50 43.3 49 44 47.6 44 H6.4 C5 44 4 43.3 4 42.2 C4 41.3 4.8 40.5 6 40.5 Z',
			fill: '#2F4566',
		}),
		React.createElement('path', {
			d: 'M38.2 28.5 C42.8 25.2 49.5 26.8 54.2 30.6 C56.4 32.4 57.8 35.1 58.2 38.1 C58.5 40.6 57.6 43.1 55.8 44.7 C53.2 47 49.4 47.6 46 46.4 C42.8 45.3 40.4 43 38.2 40.1 C36.5 37.8 35.4 35.1 35.8 32.2 C36.1 30.6 36.8 29.3 38.2 28.5 Z',
			fill: '#0B1220',
		}),
		React.createElement('path', {
			d: 'M41.2 38.8 C43.6 42.2 47.5 44.4 51.4 44.2 C53.6 44.1 55.4 43.1 56.4 41.4 C54.8 43.6 51.8 44.5 48.8 43.6 C45.8 42.6 43.5 40.6 41.8 38.2 C41.5 38.4 41.3 38.6 41.2 38.8 Z',
			fill: '#F5F8FF',
		}),
		React.createElement('path', {
			d: 'M45.6 32.2 C46.9 31.4 48.6 31.8 49.2 33.1 C49.7 34.2 49.1 35.5 47.9 35.9 C46.6 36.4 45.2 35.6 44.8 34.3 C44.5 33.3 44.9 32.6 45.6 32.2 Z',
			fill: '#F5F8FF',
		}),
		React.createElement('circle', { cx: 46.6, cy: 34.1, r: 1.15, fill: '#0B1220' }),
		React.createElement('path', {
			d: 'M50.2 29.8 C52.4 27.2 55.8 26.4 58.2 27.8 C55.6 28.2 53.2 29.6 51.4 31.8 C50.9 31 50.5 30.3 50.2 29.8 Z',
			fill: '#0B1220',
		}),
		React.createElement('path', {
			d: 'M35.6 34.6 C33.2 33.2 30.6 34.4 29.4 36.6 C31.4 35.8 33.6 36.2 35.2 37.6 C35.5 36.5 35.6 35.5 35.6 34.6 Z',
			fill: '#0B1220',
		}),
	)
}
