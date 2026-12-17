(() => {
// Editor = DSH open-in-app × VS Code open-folder.
//
//   1) open-in-app half: selectSessionDirectory → POST { app, path }
//   2) VS Code half:     Host spawns  <ide> … <path>  (same as `code <folder>`)
//
// Create-or-focus is VS Code's single-instance job; we do not track windows.
// Official `/open-in-app/open` catalog can't list this fork, so the wire is
// `/dsh-ide/launch` with the same { app, path } shape.
const NS = 'dsh-ide'
const APP_ID = 'dsh-ide'
const LAUNCH_ROUTE = '/dsh-ide/launch'
const STARTUP_ROUTE = '/dsh-ide/startup'
const EDITOR_AI_ROUTE = '/dsh-ide/editor-ai'
const EDITOR_AI_KINDS = Object.freeze(['tab', 'inlineEdit'])
const LAUNCH_TIMEOUT_MS = 20_000
/** Last resolved routes for getEditorModel / lazy UI (kind → route). */
const lastEditorAiRoutes = { tab: null, inlineEdit: null }
let React
let launchBusy = false
let launchRevision = 0

const launchListeners = new Set()
const pendingControllers = new Set()
/**
 * Reset per-mount launch state. The four counters/sets below are module-level
 * only because the ModuleLoader loads one browser module per package; they
 * must be cleared when installBridge() unmounts, or a second apply() in the
 * same page sees a stale busy flag and a dead listener set.
 */
function resetBridgeState() {
	launchBusy = false
	launchRevision = 0
	launchListeners.clear()
	pendingControllers.clear()
	// Editor-AI route cache is per-mount: a stale route would pin the previous
	// Host generation's model after remount. Cleared with the rest (LAYERS.md).
	lastEditorAiRoutes.tab = null
	lastEditorAiRoutes.inlineEdit = null
}
const launchStore = {
	getSnapshot: () => launchRevision,
	subscribe(listener) {
		launchListeners.add(listener)
		return () => launchListeners.delete(listener)
	},
	publish() {
		for (const listener of [...launchListeners]) listener()
	},
}

// Runtime strings (ModuleLoader browser half cannot require package JSON).
// Catalog/meta truth stays in catalog/locale/*.json - regenerate via scripts/sync-client-locale.mjs.
const DICT = {
	zh: {
		menu: '编辑器',
		settingsNav: 'DSH-IDE',
		settingsOpenIde: '打开 IDE 设置',
		settingsOpenIdeHint: '打开上一次的 DSH-IDE 窗口并显示设置标签页。',
		startupTitle: '启动时打开',
		startupHint: '决定 DeepSeek Harness 启动时默认打开哪个窗口。',
		startupIde: 'DSH-IDE',
		startupIdeHint: '总是打开编辑器窗口。',
		startupDesktop: 'DeepSeek Harness 桌面端',
		startupDesktopHint: '只打开桌面端，不自动打开编辑器。',
		startupLast: '上次最后关闭的窗口',
		startupLastHint: '接着上次用的界面：上次停在编辑器就重开编辑器（恢复上次那个窗口），否则只开桌面端。',
		startupSaveFailed: '无法保存启动设置',
		startupLoadFailed: '无法读取启动设置',
		editorAiTitle: '编辑器 AI 模型',
		editorAiHint: 'Tab 补全与 Inline Edit 各自独立选模型。Fix 与终端生成复用 Inline Edit。默认取目录首个模型及其最低思考强度，无需打开会话。',
		editorAiTab: 'Tab 补全',
		editorAiInlineEdit: 'Inline Edit',
		editorAiModel: '模型',
		editorAiEffort: '思考强度',
		editorAiEffortDefault: '默认',
		editorAiCatalogEmpty: '当前没有可用模型，请先在「模型」页配置提供商。',
		editorAiSaveFailed: '无法保存编辑器 AI 设置',
		editorAiLoadFailed: '无法读取编辑器 AI 设置',
		opening: '正在打开编辑器…',
		failure: '无法打开编辑器',
		failureTransport: '无法打开编辑器，请检查连接后重试。',
		failureWithReason: '无法打开编辑器：{reason}',
		failureNoDirectory: '所选对象没有可打开的工作目录。',
		failureBusy: '编辑器正在打开。',
		failureForbidden: '访问被拒绝，请重新连接 DeepSeek Harness 后重试。',
		failureInvalidRequest: '编辑器无法打开该目录。',
		failureLaunch: '编辑器窗口启动失败。',
		retry: '重试',
		errorNoModel: '没有可用的 DSH 模型：请先在「模型」页配置提供商，或在 DSH-IDE 设置中选择模型。',
		errorLlmUnavailable: 'DSH 模型服务不可用。',
		errorEmptyPrompt: 'complete 请求缺少 user 文本。',
	},
	en: {
		menu: 'Editor',
		settingsNav: 'DSH-IDE',
		settingsOpenIde: 'Open IDE Settings',
		settingsOpenIdeHint: 'Opens the last DSH-IDE window and shows its settings tab.',
		startupTitle: 'Open at startup',
		startupHint: 'Choose which window DeepSeek Harness opens when it starts.',
		startupIde: 'DSH-IDE',
		startupIdeHint: 'Always open the editor window.',
		startupDesktop: 'DeepSeek Harness app',
		startupDesktopHint: 'Open the app window only; never open the editor.',
		startupLast: 'Last closed window',
		startupLastHint: 'Resume where you left off: reopen the editor (with its last window) if that is where you were.',
		startupSaveFailed: 'Could not save the startup setting',
		startupLoadFailed: 'Could not read the startup setting',
		editorAiTitle: 'Editor AI models',
		editorAiHint: 'Tab completions and Inline Edit each use their own model. Fix and terminal generate follow Inline Edit. Defaults to the first catalog model and its lowest reasoning effort — no Conversation session required.',
		editorAiTab: 'Tab completions',
		editorAiInlineEdit: 'Inline Edit',
		editorAiModel: 'Model',
		editorAiEffort: 'Reasoning effort',
		editorAiEffortDefault: 'Default',
		editorAiCatalogEmpty: 'No models in the DSH catalog yet. Configure a provider under Models.',
		editorAiSaveFailed: 'Could not save editor AI settings',
		editorAiLoadFailed: 'Could not read editor AI settings',
		opening: 'Opening the editor…',
		failure: 'Could not open the editor',
		failureTransport: 'Could not open the editor. Check the connection and try again.',
		failureWithReason: 'Could not open the editor: {reason}',
		failureNoDirectory: 'The selected item has no workspace directory to open.',
		failureBusy: 'The editor is already opening.',
		failureForbidden: 'Access was refused. Reconnect to DeepSeek Harness and try again.',
		failureInvalidRequest: 'The editor could not open that directory.',
		failureLaunch: 'The editor window could not be started.',
		retry: 'Retry',
		errorNoModel: 'No DSH model is available. Configure a provider under Models, or pick one in DSH-IDE settings.',
		errorLlmUnavailable: 'The DSH model service is unavailable.',
		errorEmptyPrompt: 'The completion request is missing user text.',
	},
}

function localizedFailure(t, status, code, reason) {
	if (status === 401 || status === 403 || code === 'forbidden') return t('failureForbidden')
	if (code === 'launch-busy') return t('failureBusy')
	if (code === 'not-found' || code === 'bad-request' || code === 'unsupported-media-type'
		|| code === 'payload-too-large' || (status >= 400 && status < 500)) {
		return t('failureInvalidRequest')
	}
	// Always prefer the concrete Host/L2 reason when present (install / lock / spawn / …).
	if (typeof reason === 'string' && reason.trim().length > 0) {
		return t('failureWithReason', { reason: reason.trim().slice(0, 200) })
	}
	if (code === 'install-incomplete' || status === 503
		|| code === 'launch-failed' || code === 'launch-contract' || status === 502) {
		return t('failureLaunch')
	}
	return t('failureTransport')
}

function registerDictionaries(locale) {
	return locale.register(NS, Object.freeze({
		zh: DICT.zh,
		en: DICT.en,
	}))
}

function selectWorkspacePathForSession(workspacesSnapshot, sessionId) {
	const rows = workspacesSnapshot?.workspaces ?? workspacesSnapshot?.items ?? workspacesSnapshot
	if (!Array.isArray(rows) || !sessionId) return undefined
	for (const row of rows) {
		if (row && typeof row.path === 'string' && Array.isArray(row.sessionIds) && row.sessionIds.includes(sessionId)) {
			return row.path
		}
	}
	return undefined
}

// Session-directory helpers mirror `@deepseek-ai/dsh-api-session-controller`'s
// client `directories` module. They are inlined because the browser module
// table exposes the package's `./client` bundle only - a `require()` of the
// package's internal `./client/directories` path fails at factory time.
function projectedString(values, key) {
	if (values === undefined) return undefined
	const value = Reflect.get(values, key)
	return typeof value === 'string' ? value : undefined
}

function selectSessionDirectory(state, sessionId) {
	if (!state || !sessionId) return undefined
	return projectedString(state.projectionsBySession?.[sessionId]?.values, 'workingDirectory')
		?? projectedString(state.byId?.[sessionId]?.projectionValues, 'workingDirectory')
		?? state.byId?.[sessionId]?.cwd
}

function sessionDirectory(sessions, sessionId) {
	if (!sessions || !sessionId) return undefined
	const live = sessions.binding?.(sessionId)?.session?.projections?.faceOf?.('workingDirectory')?.getSnapshot?.()
	return (typeof live === 'string' ? live : undefined) ?? selectSessionDirectory(sessions.list?.getSnapshot?.(), sessionId)
}

function normalizeWorkspacePath(path) {
	if (typeof path !== 'string') return undefined
	const trimmed = path.trim()
	return trimmed.length > 0 ? trimmed : undefined
}

/**
 * True when this catalog client is running inside the DSH-IDE workbench
 * (CanvasHost portals share that window). Desktop Harness has neither marker.
 * Open-editor menu rows are Desktop-only — redundant once already in the IDE.
 */
function isEmbeddedInDshIde() {
	try {
		return !!(window.__DSH_IDE_CANVAS__ || window.__DSH_IDE_THEME__)
	} catch {
		return false
	}
}

/**
 * Same live workspace → focus-only (omit path); otherwise open that folder.
 * Page-half equality only — Host L2 has no folder memory; Peer/CLI decide.
 */
function launchBodyForPath(path) {
	const want = normalizeWorkspacePath(path)
	if (!want) return null
	const live = normalizeWorkspacePath(window.__DSH_IDE__?.getWorkspace?.())
	if (live && pathsEqualLoose(live, want)) {
		// Intentional menu click: forceFocus so the IDE window is brought forward.
		return { app: APP_ID, focus: true }
	}
	return { app: APP_ID, path: want, focus: true }
}

function pathsEqualLoose(a, b) {
	const norm = (p) => p.replace(/[\\/]+$/, '').toLowerCase()
	return norm(a) === norm(b)
}

/**
 * Same handoff as open-in-app: one busy gate, JSON `{ app, path? }`, retryable notice.
 * `path` is optional on the wire — an omitted folder is a cold IDE with nothing open.
 */
async function launchWithBody(body, t, notify) {
	if (launchBusy) {
		notify(t('failureBusy'), false)
		return
	}
	launchBusy = true
	launchRevision += 1
	launchStore.publish()
	const controller = new AbortController()
	const timeout = setTimeout(() => controller.abort(), LAUNCH_TIMEOUT_MS)
	pendingControllers.add(controller)
	let failed = false
	try {
		const response = await fetch(LAUNCH_ROUTE, {
			method: 'POST',
			credentials: 'same-origin',
			signal: controller.signal,
			headers: {
				'content-type': 'application/json',
				accept: 'application/json',
			},
			body: JSON.stringify(body),
		})
		if (!response.ok) {
			const text = await response.text().catch(() => '')
			let code
			let reason
			try {
				const parsed = JSON.parse(text)
				if (typeof parsed?.code === 'string') code = parsed.code
				// Prefer `error` (L2 detail) when present; fall back to `message`.
				const detail = [parsed?.error, parsed?.message]
					.find((value) => typeof value === 'string' && value.trim().length > 0)
				if (detail) reason = detail.trim().slice(0, 200)
			} catch {
				if (text.trim()) reason = text.trim().slice(0, 200)
			}
			failed = true
			notify(localizedFailure(t, response.status, code, reason), false, {
				label: t('retry'),
				run: () => launchWithBody(body, t, notify),
				failureLabel: t('failure'),
			})
		}
	} catch (error) {
		failed = true
		const reason = error?.name === 'AbortError'
			? 'launch timed out'
			: String(error?.message ?? error).slice(0, 200)
		notify(reason ? t('failureWithReason', { reason }) : t('failureTransport'), false, {
			label: t('retry'),
			run: () => launchWithBody(body, t, notify),
			failureLabel: t('failure'),
		})
	} finally {
		clearTimeout(timeout)
		pendingControllers.delete(controller)
		launchBusy = false
		launchRevision += 1
		launchStore.publish()
	}
	if (!failed) notify(t('menu'), true)
}

/** Context menus always carry a directory; a missing one is a real failure. */
function launchEditor(path, t, notify) {
	const body = launchBodyForPath(path)
	if (!body) {
		notify(t('failureNoDirectory'), false)
		return undefined
	}
	return launchWithBody(body, t, notify)
}

/**
 * Global entry: open the IDE with no folder at all (Cursor's "Open IDE" shape).
 * The Host treats an omitted `path` as a cold start without a directory argument.
 */
function openEditorWithoutFolder(t, notify) {
	return launchWithBody({ app: APP_ID, focus: true }, t, notify)
}

/**
 * Settings handoff (Cursor-style): bring up the last IDE window and show its
 * settings tab. `openSettings` makes the Host pass `--dsh-open-settings`, which
 * the IDE workbench turns into the settings editor tab after restore.
 */
function openIdeSettings(t, notify) {
	return launchWithBody({ app: APP_ID, focus: true, openSettings: true }, t, notify)
}

/** Colored laptop + orca mark — same brand as icon.svg / workbench dsh-whale.svg. */
function EditorMenuIcon() {
	return React.createElement('svg', {
		viewBox: '0 0 64 64', width: 16, height: 16, 'aria-hidden': true,
		focusable: false, fill: 'none', style: { display: 'block', flex: 'none' },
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

/**
 * The one seam the IDE is allowed to touch on this side.
 *   compose / focus / setWorkspace / getWorkspace / runCommand
 *
 * setWorkspace projects workbench folders[0] as this window's workspace
 * identity (default session cwd / sidebar scope). It is not a path jail.
 *
 * Composer contract = ui-conversation ComposerContentEditable:
 *   data-composer-input + contenteditable (tests query `[data-composer-input]`).
 */
const COMPOSER_SELECTOR = '[data-composer-input][contenteditable="true"]'

/**
 * New-Session row option: the global "open the editor" entry.
 *
 * `conversation.hero.options` is the row's only plugin seat — "compact options
 * right-aligned in the New Session row after the workspace and preset
 * controls" — so this lands beside the other row options, not glued to the
 * mode button. It starts an IDE with nothing open; the context-menu rows keep
 * their session/workspace directory.
 */
function EditorHeroOption({ t, notify }) {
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
function DshIdeSettingsSection({ t, notify, getLlm, getRemote }) {
	const embedded = isEmbeddedInDshIde()
	const onClick = () => {
		if (embedded) {
			const bridge = window.__DSH_IDE__
			if (bridge && typeof bridge.runCommand === 'function') {
				// W3: runCommand is a Promise bus request — success means {ok:true}, not "dispatched".
				void bridge.runCommand('dsh.openSettings').then((result) => {
					if (result !== null && typeof result === 'object' && result.ok === true) return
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
const STARTUP_TARGETS = ['ide', 'desktop', 'last']

/** Locale keys stay flat: the DICT generator emits identifier-style keys only. */
const STARTUP_LABEL_KEYS = {
	ide: 'startupIde',
	desktop: 'startupDesktop',
	last: 'startupLast',
}
const STARTUP_HINT_KEYS = {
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
function DshStartupWindowRow({ t, notify }) {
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

	const select = (value) => {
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
	const optionStyle = (active) => ({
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
			React.createElement('span', { style: { fontSize: '13px' } }, t(STARTUP_LABEL_KEYS[value])),
			React.createElement('span', {
				style: { color: 'var(--dsw-alias-label-tertiary, inherit)', fontSize: '12px' },
			}, t(STARTUP_HINT_KEYS[value])),
		)),
		failed === null ? null : React.createElement('span', {
			role: 'alert',
			'data-dsh-ide-startup-error': failed.kind,
			style: { color: 'var(--dsw-alias-label-error, #d93f3f)', fontSize: '12px' },
		}, t(failed.kind === 'save' ? 'startupSaveFailed' : 'startupLoadFailed')),
	)
}

/**
 * Tab / Inline Edit model + reasoning-effort pickers.
 * Catalog = Host `remote.models.catalog()` (same as 「模型」页 / composer)，
 * with lazy `llm.listProviders` only as fallback.
 */
function DshEditorAiSettingsRow({ t, notify, getLlm, getRemote }) {
	const [catalog, setCatalog] = React.useState([])
	const [slots, setSlots] = React.useState({ tab: null, inlineEdit: null })
	const [failed, setFailed] = React.useState(null)
	const [saving, setSaving] = React.useState(false)
	const [catalogReady, setCatalogReady] = React.useState(false)

	React.useEffect(() => {
		let cancelled = false
		let tries = 0
		const load = async () => {
			try {
				const remote = typeof getRemote === 'function' ? getRemote() : undefined
				const llm = typeof getLlm === 'function' ? getLlm() : undefined
				const [policy, options] = await Promise.all([
					fetchEditorAiSlots(),
					loadEditorAiCatalog(remote, llm),
				])
				if (cancelled) return
				setSlots({ tab: policy.tab, inlineEdit: policy.inlineEdit })
				setCatalog(options)
				// Host catalog / lazy llm may land a beat after Settings mounts — retry briefly.
				if (options.length === 0 && tries < 40) {
					tries += 1
					setCatalogReady(tries > 2)
					window.setTimeout(() => { if (!cancelled) void load() }, 250)
					return
				}
				setCatalogReady(true)
			} catch (error) {
				if (!cancelled) {
					setFailed({ kind: 'load', detail: String(error?.message ?? error).slice(0, 120) })
					setCatalogReady(true)
				}
			}
		}
		void load()
		return () => { cancelled = true }
	}, [getLlm, getRemote])

	const persist = (kind, nextSlot) => {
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
			setFailed({ kind: 'save', detail: String(error?.message ?? error).slice(0, 120) })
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

	const renderSlot = (kind, labelKey) => {
		const slot = slots[kind]
		const selectedKey = slot ? editorAiOptionKey(slot.provider, slot.model) : ''
		const selected = catalog.find((row) => row.key === selectedKey) ?? null
		const efforts = selected?.efforts ?? []
		const onModelChange = (event) => {
			const key = event?.target?.value ?? ''
			const row = catalog.find((entry) => entry.key === key)
			if (!row) return
			const minEffort = row.efforts[0]
			persist(kind, {
				provider: row.provider,
				model: row.model,
				...(minEffort ? { reasoningEffort: minEffort } : {}),
			})
		}
		const onEffortChange = (event) => {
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
							...catalog.map((row) => React.createElement('option', {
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
					...efforts.map((effort) => React.createElement('option', {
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
function DshIdeSettingsIcon({ size }) {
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

function visibleComposer() {
	const node = document.querySelector(COMPOSER_SELECTOR)
	if (!node) return null
	const element = node
	if (element.offsetParent === null && element.getClientRects().length === 0) return null
	return element
}

function writeComposer(element, text) {
	if (!(element instanceof HTMLElement) || !element.isContentEditable) return false
	element.focus()
	document.execCommand('insertText', false, text)
	element.dispatchEvent(new InputEvent('input', { bubbles: true, data: text, inputType: 'insertText' }))
	return true
}

/**
 * Append Markdown-compatible `#L12` / `#L12-L18` to an `@mention` (inside quotes when quoted).
 * Open-back parsers strip this fragment from the filesystem path.
 * Mention spelling matches `@deepseek-ai/dsh-file-reference/grammar` `formatFileMention`
 * (catalog cannot require that package).
 */
function withMentionLineFragment(mention, start, end) {
	if (start === undefined) return mention
	const frag = end !== undefined && end !== start ? `#L${start}-L${end}` : `#L${start}`
	if (mention.startsWith('@"') && mention.endsWith('"')) {
		return `${mention.slice(0, -1)}${frag}"`
	}
	return `${mention}${frag}`
}

function formatFileMention(path, kind) {
	if (typeof path !== 'string' || path.length === 0) return undefined
	const normalized = path.replace(/\\/g, '/')
	if (/[\u0000-\u001f\u007f-\u009f"]/u.test(normalized)) return undefined
	const value = kind === 'directory' || kind === 'folder'
		? (normalized.endsWith('/') ? normalized : `${normalized}/`)
		: normalized
	if (/\s/u.test(value)) {
		return kind === 'directory' || kind === 'folder' ? `@"${value}` : `@"${value}"`
	}
	return `@${value}`
}

function pathBasename(path) {
	const parts = String(path).replace(/\\/g, '/').split('/').filter(Boolean)
	return parts.at(-1) ?? String(path)
}

/** Main-view Session binding, else first retained binding. */
function resolveComposerBinding(pluginCtx) {
	const sessions = pluginCtx.sessions
	if (!sessions?.list?.getSnapshot || typeof sessions.binding !== 'function') return undefined
	const byId = sessions.list.getSnapshot().byId ?? {}
	const ids = Object.keys(byId)
	let mainId
	for (const id of ids) {
		const retained = byId[id]?.retainedBy?.mainView ?? 0
		if (retained > 0) {
			mainId = id
			break
		}
	}
	const preferred = mainId ?? ids[0]
	if (preferred === undefined) return undefined
	return sessions.binding(preferred)
}

function resolveSessionInput(pluginCtx) {
	const conversation = pluginCtx.conversation
	if (!conversation?.input || typeof conversation.input.for !== 'function') return undefined
	const binding = resolveComposerBinding(pluginCtx)
	if (!binding?.ctx) return undefined
	try {
		return conversation.input.for(binding.ctx)
	} catch {
		return undefined
	}
}

function sleep(ms) {
	return new Promise(resolve => setTimeout(resolve, ms))
}

function normalizeFsPath(path) {
	return String(path).replace(/\\/g, '/').replace(/\/+$/u, '')
}

/**
 * Prefer absolute paths (Desktop ui-reference style). Relative paths join
 * the IDE workspace root when known.
 */
function resolveMentionPath(path, workspaceRoot) {
	const trimmed = String(path).trim().replace(/\\/g, '/')
	if (trimmed.length === 0) return trimmed
	if (/^[a-zA-Z]:\//u.test(trimmed) || trimmed.startsWith('/') || trimmed.startsWith('//')) {
		return trimmed
	}
	if (typeof workspaceRoot === 'string' && workspaceRoot.length > 0) {
		const root = normalizeFsPath(workspaceRoot)
		return `${root}/${trimmed.replace(/^\.\//u, '')}`
	}
	return trimmed
}

/**
 * Resolve a Host workspace row for this IDE window.
 * Only match `workspaceRoot` (folders[0]). Never fall back to Host `items[0]` —
 * that would open a Desktop leftover when the IDE has no folder open.
 */
function pickWorkspaceForIde(pluginCtx, workspaceRoot) {
	const want = typeof workspaceRoot === 'string' ? normalizeFsPath(workspaceRoot) : ''
	if (want.length === 0) return undefined
	const items = pluginCtx.workspaces?.list?.getSnapshot?.()?.items
	if (!Array.isArray(items) || items.length === 0) return undefined
	return items.find(item => normalizeFsPath(item.path) === want)
}

/**
 * Reveal an editable main-view Session so chips/quotes can land.
 * Single path: uiWorkspace.openWorkspace (connect blank + reveal). No
 * sessions.create degradation lane when that API is missing.
 * Empty IDE (no folders[0]): refuse — do not adopt a foreign Host workspace.
 */
async function ensureEditableSession(pluginCtx, workspaceRoot) {
	const input = resolveSessionInput(pluginCtx)
	if (input && typeof input.canInsertReferences === 'function' && input.canInsertReferences()) {
		return true
	}
	const want = normalizeWorkspacePath(workspaceRoot)
	if (!want) return false
	const uiWorkspace = pluginCtx.uiWorkspace
	const workspace = pickWorkspaceForIde(pluginCtx, want)
	if (!uiWorkspace || !workspace?.workspaceId || typeof uiWorkspace.openWorkspace !== 'function') {
		return false
	}
	try {
		await uiWorkspace.openWorkspace(workspace.workspaceId)
		return true
	} catch {
		return false
	}
}

function readComposerPhase(input) {
	return input?.state?.getSnapshot?.()?.phase ?? input?.snapshot?.phase
}

/**
 * Why Chip/Quote cannot land right now (for IDE toasts).
 * @returns {string|null} blocker code, or null when attach should work.
 */
function attachBlocker(pluginCtx) {
	const input = resolveSessionInput(pluginCtx)
	if (!input) return 'no-session'
	const phase = readComposerPhase(input)
	if (phase === 'adjudicating' || phase === 'submitting' || phase === 'sending') return 'busy'
	if (typeof input.canInsertReferences === 'function' && !input.canInsertReferences()) {
		return 'blocked'
	}
	// Quotes need plain; claimed (/ command) still accepts chips alone.
	if (phase && phase !== 'plain') return 'claimed'
	return null
}

async function ensureAttachReady(pluginCtx, workspaceRoot, timeoutMs = 5000) {
	const deadline = Date.now() + Math.max(200, timeoutMs)
	/** @type {string} */
	let attemptedWant = ''
	while (Date.now() < deadline) {
		const input = resolveSessionInput(pluginCtx)
		// ROOT: method existence ≠ editable. Require real canInsertReferences.
		if (input && typeof input.canInsertReferences === 'function' && input.canInsertReferences()) {
			return true
		}
		// IDE-DEF-26: root may arrive after the first null attempt — re-open when path appears.
		const root = typeof workspaceRoot === 'function' ? workspaceRoot() : workspaceRoot
		const want = normalizeWorkspacePath(root) || ''
		if (want !== '' && want !== attemptedWant) {
			attemptedWant = want
			await ensureEditableSession(pluginCtx, root)
		}
		await sleep(50)
	}
	const finalInput = resolveSessionInput(pluginCtx)
	if (!finalInput || typeof finalInput.canInsertReferences !== 'function') return false
	return finalInput.canInsertReferences()
}

function normalizeReferenceInsert(raw) {
	if (!raw || typeof raw !== 'object') return undefined
	const ref = typeof raw.ref === 'string' ? raw.ref : undefined
	const label = typeof raw.label === 'string' ? raw.label : undefined
	if (!ref || !label) return undefined
	const appearance = raw.appearance === 'file' || raw.appearance === 'folder' || raw.appearance === 'session'
		? raw.appearance
		: undefined
	return {
		source: typeof raw.source === 'string' && raw.source.length > 0 ? raw.source : 'reference',
		ref,
		label,
		clipboardText: typeof raw.clipboardText === 'string' && raw.clipboardText.length > 0 ? raw.clipboardText : ref,
		...(appearance !== undefined ? { appearance } : {}),
	}
}

function editorAiOptionKey(provider, model) {
	return `${provider}::${model}`
}

function normalizeEditorAiSlot(value) {
	if (!value || typeof value !== 'object') return null
	const provider = typeof value.provider === 'string' ? value.provider.trim() : ''
	const model = typeof value.model === 'string' ? value.model.trim() : ''
	if (!provider || !model) return null
	const effortRaw = value.reasoningEffort ?? value.effort
	const reasoningEffort = typeof effortRaw === 'string' && effortRaw.trim().length > 0
		? effortRaw.trim()
		: undefined
	return reasoningEffort !== undefined
		? { provider, model, reasoningEffort }
		: { provider, model }
}

function normalizeEditorAiKind(value) {
	return value === 'tab' ? 'tab' : 'inlineEdit'
}

async function fetchEditorAiSlots() {
	const response = await fetch(EDITOR_AI_ROUTE, {
		method: 'GET',
		credentials: 'same-origin',
		headers: { accept: 'application/json' },
	})
	if (!response.ok) {
		throw new Error(String(response.status))
	}
	const payload = await response.json()
	return {
		tab: normalizeEditorAiSlot(payload?.tab),
		inlineEdit: normalizeEditorAiSlot(payload?.inlineEdit),
	}
}

async function listModelEfforts(llm, provider, model, hint) {
	const fromHint = hint?.reasoning?.efforts
	if (Array.isArray(fromHint) && fromHint.length > 0) {
		return fromHint
			.map((entry) => (typeof entry === 'string' ? entry : entry?.id))
			.filter((id) => typeof id === 'string' && id.length > 0)
	}
	if (!llm || typeof llm.resolveModel !== 'function') return []
	try {
		const info = await llm.resolveModel(provider, model)
		const efforts = info?.reasoning?.efforts
		if (!Array.isArray(efforts)) return []
		return efforts
			.map((entry) => (typeof entry === 'string' ? entry : entry?.id))
			.filter((id) => typeof id === 'string' && id.length > 0)
	} catch {
		return []
	}
}

/**
 * Flat catalog rows for settings selects: provider/model + ordered effort ids.
 * Prefer Host `remote.models.catalog()` — same directory as 「模型」页 / composer seat.
 * Fall back to lazy `llm.listProviders`/`listModels` when remote is unavailable.
 */
async function loadEditorAiCatalog(remote, llm) {
	const fromRemote = await loadEditorAiCatalogFromRemote(remote)
	if (fromRemote.length > 0) return fromRemote
	return loadEditorAiCatalogFromLlm(llm)
}

async function loadEditorAiCatalogFromRemote(remote) {
	if (!remote?.models || typeof remote.models.catalog !== 'function') return []
	try {
		const response = await remote.models.catalog()
		if (!response?.ok || !Array.isArray(response.value?.groups)) return []
		const rows = []
		for (const group of response.value.groups) {
			const providerId = typeof group?.id === 'string' ? group.id : ''
			if (!providerId) continue
			const providerName = typeof group?.name === 'string' && group.name.length > 0
				? group.name
				: providerId
			const models = Array.isArray(group?.models) ? group.models : []
			for (const model of models) {
				const modelId = typeof model?.id === 'string' ? model.id : ''
				if (!modelId) continue
				const modelName = typeof model?.name === 'string' && model.name.length > 0
					? model.name
					: modelId
				const efforts = await listModelEfforts(undefined, providerId, modelId, model)
				rows.push({
					key: editorAiOptionKey(providerId, modelId),
					provider: providerId,
					model: modelId,
					label: `${providerName} / ${modelName}`,
					efforts,
				})
			}
		}
		return rows
	} catch {
		return []
	}
}

async function loadEditorAiCatalogFromLlm(llm) {
	if (!llm || typeof llm.listProviders !== 'function') return []
	const providers = await Promise.resolve(llm.listProviders())
	if (!Array.isArray(providers)) return []
	const rows = []
	for (const provider of providers) {
		const providerId = typeof provider?.id === 'string'
			? provider.id
			: (typeof provider?.provider === 'string' ? provider.provider : '')
		if (!providerId) continue
		const providerName = typeof provider?.name === 'string' && provider.name.length > 0
			? provider.name
			: providerId
		if (typeof llm.listModels !== 'function') continue
		let models
		try {
			models = await llm.listModels(providerId)
		} catch {
			continue
		}
		if (!Array.isArray(models)) continue
		for (const model of models) {
			const modelId = typeof model?.id === 'string'
				? model.id
				: (typeof model?.model === 'string' ? model.model : '')
			if (!modelId) continue
			const modelName = typeof model?.name === 'string' && model.name.length > 0
				? model.name
				: modelId
			const efforts = await listModelEfforts(llm, providerId, modelId, model)
			rows.push({
				key: editorAiOptionKey(providerId, modelId),
				provider: providerId,
				model: modelId,
				label: `${providerName} / ${modelName}`,
				efforts,
			})
		}
	}
	return rows
}

/**
 * First active provider's first model + lowest reasoning effort.
 * @returns {Promise<{ provider: string, model: string, effort?: string, source: 'catalog-default' } | null>}
 */
async function resolveCatalogDefaultRoute(remote, llm) {
	const catalog = await loadEditorAiCatalog(remote, llm)
	const first = catalog[0]
	if (!first) return null
	const effort = first.efforts[0]
	return {
		provider: first.provider,
		model: first.model,
		...(effort !== undefined ? { effort } : {}),
		source: 'catalog-default',
	}
}

function lazyPersistEditorAiSlot(kind, route) {
	if (!route?.provider || !route?.model) return
	const body = {
		[kind]: {
			provider: route.provider,
			model: route.model,
			...(route.effort !== undefined ? { reasoningEffort: route.effort } : {}),
		},
	}
	void fetch(EDITOR_AI_ROUTE, {
		method: 'POST',
		credentials: 'same-origin',
		headers: { 'content-type': 'application/json', accept: 'application/json' },
		body: JSON.stringify(body),
	}).catch(() => { /* settings write is best-effort after first resolve */ })
}

/**
 * Editor AI model route: persisted DSH-IDE slot, else first catalog model + min effort.
 * Never reads Conversation session modelSelection.
 */
async function resolveEditorAiRoute(pluginCtx, kind) {
	const slotKind = normalizeEditorAiKind(kind)
	const llm = pluginCtx.llm
	const remote = pluginCtx.remote
	let slots = null
	try {
		slots = await fetchEditorAiSlots()
	} catch {
		slots = null
	}
	const saved = slots?.[slotKind] ?? null
	if (saved) {
		// Prefer Host catalog hint for efforts (same source as 「模型」页).
		let hint = null
		try {
			const rows = await loadEditorAiCatalogFromRemote(remote)
			const hit = rows.find((row) => row.provider === saved.provider && row.model === saved.model)
			if (hit) hint = { reasoning: { efforts: hit.efforts.map((id) => ({ id })) } }
		} catch { /* fall through to llm resolveModel */ }
		let effort = saved.reasoningEffort
		const efforts = await listModelEfforts(llm, saved.provider, saved.model, hint)
		if (effort !== undefined) {
			if (efforts.length > 0 && !efforts.includes(effort)) {
				effort = efforts[0]
			}
		} else if (efforts.length > 0) {
			effort = efforts[0]
		}
		const route = {
			provider: saved.provider,
			model: saved.model,
			...(effort !== undefined ? { effort } : {}),
			source: 'settings',
		}
		lastEditorAiRoutes[slotKind] = route
		return route
	}
	const fallback = await resolveCatalogDefaultRoute(remote, llm)
	if (!fallback) {
		throw new Error(pluginCtx.locale.bind(NS)('errorNoModel'))
	}
	lastEditorAiRoutes[slotKind] = fallback
	lazyPersistEditorAiSlot(slotKind, fallback)
	return fallback
}

async function completeWithLlm(pluginCtx, request) {
	const t = pluginCtx.locale.bind(NS)
	const llm = pluginCtx.llm
	if (!llm || typeof llm.stream !== 'function') {
		throw new Error(t('errorLlmUnavailable'))
	}
	const system = typeof request?.system === 'string' ? request.system : undefined
	const user = typeof request?.user === 'string' ? request.user : ''
	if (user.trim().length === 0) {
		throw new Error(t('errorEmptyPrompt'))
	}
	const route = await resolveEditorAiRoute(pluginCtx, request?.kind)
	const signal = request?.signal instanceof AbortSignal ? request.signal : undefined
	const maxTokens = typeof request?.maxTokens === 'number' ? request.maxTokens : undefined
	const stop = Array.isArray(request?.stop) ? request.stop : undefined
	const temperature = typeof request?.temperature === 'number' ? request.temperature : undefined

	const options = {
		provider: route.provider,
		model: route.model,
		...(route.effort !== undefined ? { reasoningEffort: route.effort } : {}),
		...(system !== undefined && system.length > 0 ? { system } : {}),
		messages: [{ role: 'user', content: [{ type: 'text', text: user }] }],
		...(maxTokens !== undefined ? { maxTokens } : {}),
		...(stop !== undefined ? { stop } : {}),
		...(temperature !== undefined ? { temperature } : {}),
		...(signal !== undefined ? { signal } : {}),
	}

	let text = ''
	let finish = null
	for await (const chunk of llm.stream(options)) {
		if (chunk?.type === 'text-delta' && typeof chunk.text === 'string') {
			text += chunk.text
			// Callers (Inline Edit / Tab) treat onDelta as *accumulated* text, not the raw delta.
			if (typeof request?.onDelta === 'function') {
				try { request.onDelta(text); } catch { /* ignore UI listener errors */ }
			}
		} else if (chunk?.type === 'finish') {
			finish = chunk.reason
		}
	}
	if (finish?.kind === 'aborted' && text.length > 0 && request?.acceptPartialOnAbort) {
		return {
			text,
			model: { provider: route.provider, model: route.model, source: route.source },
		}
	}
	if (finish?.kind === 'error' || finish?.kind === 'aborted') {
		const message = finish?.failure?.message || finish.kind
		throw new Error(`DSH 模型调用失败：${message}`)
	}
	return {
		text,
		model: { provider: route.provider, model: route.model, source: route.source },
	}
}

/**
 * Shared folders[0] projection for this window. Lives outside Cordis apply so
 * G16 `pushWorkspace` can bind as soon as the catalog script runs.
 *
 * IDE-DEF-05: top-level Cordis `inject` must NOT list services that can be
 * absent at page boot (notably `llm`). A missing top-level inject keeps the
 * fiber in "waiting for activation", so `installBridge` never runs and the
 * page is stuck on the eager workspace face (Add to DSH / Inline Edit die).
 * `llm` is nested-injected inside `apply` so the bridge can activate first.
 * @type {string|null}
 */
// G16 window identity: the only module state allowed to survive dispose
// (see packages/host/LAYERS.md "Unload contract").
let workspacePath = null

/** W3 bridge bus: Host control route (DSH_SESSION.bus); clientRequestSchema in → serverResponseSchema out. */
const DSH_IDE_BUS_ROUTE = '/dsh-ide/ide/bus'

let busRpcSeq = 0

function nextBusRpcId() {
	busRpcSeq += 1
	return 'bus-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8) + '-' + busRpcSeq.toString(36)
}

function busError(code, message, details) {
	return {
		ok: false,
		error: { code, message, details: Object.assign({ phase: 'dispatch', retryable: false, commandId: null }, details || {}) },
	}
}

/**
 * Send one clientRequestSchema envelope to the Host bridge bus and await the
 * serverResponseSchema envelope. Association is by rpcId; a local timer
 * synthesizes timeout (the late reply is dropped). No zod here — the Host
 * validator is the one authoritative envelope check (08 §2.2).
 *
 * @param {string} method workbench command id (pass-through, no whitelist)
 * @param {{args: unknown[]}} [payload]
 * @param {{timeoutMs?: number}} [options]
 * @returns {Promise<{ok: true, value: unknown} | {ok: false, error: {code: string, message: string, details: object}}>}
 */
async function busRequest(method, payload, options) {
	const id = typeof method === 'string' ? method.trim() : ''
	if (id.length === 0) return busError('invalid-payload', 'bus method must be a non-empty string', { phase: 'validate' })
	const timeoutMs = options && typeof options.timeoutMs === 'number' && options.timeoutMs > 0 ? options.timeoutMs : 5000
	const signal = options && options.signal
	if (signal && signal.aborted) return busError('cancelled', 'bus request was cancelled', { phase: 'wait', commandId: id })
	const rpcId = nextBusRpcId()
	const envelope = { type: 'client-request', rpcId, method: id, payload: payload === undefined ? { args: [] } : payload }
	const controller = typeof AbortController === 'function' ? new AbortController() : undefined
	let timer
	const timeout = new Promise((resolve) => {
		timer = setTimeout(() => {
			try { controller?.abort() } catch { /* ignore */ }
			resolve(busError('timeout', 'bus request timed out after ' + timeoutMs + 'ms', { phase: 'wait', retryable: true, commandId: id }))
		}, timeoutMs)
	})
	const work = (async () => {
		try {
			const response = await fetch(DSH_IDE_BUS_ROUTE, {
				method: 'POST',
				credentials: 'same-origin',
				headers: { 'content-type': 'application/json', accept: 'application/json' },
				body: JSON.stringify(envelope),
				signal: controller?.signal,
			})
			let body
			try { body = await response.json() } catch { body = undefined }
			if (response.ok !== true) {
				const message = body && typeof body.message === 'string' ? body.message : 'bus route answered ' + response.status
				return busError('surface-unavailable', message, { commandId: id })
			}
			if (!body || typeof body !== 'object' || body.type !== 'server-response' || body.rpcId !== rpcId || !body.result || typeof body.result.ok !== 'boolean') {
				return busError('internal', 'bus response is not a serverResponseSchema envelope', { phase: 'settle', commandId: id })
			}
			return body.result
		} catch {
			return busError('surface-unavailable', 'IDE bridge is not available', { commandId: id })
		}
	})()
	const cancelled = new Promise((resolve) => {
		if (!signal || typeof signal.addEventListener !== 'function') return
		signal.addEventListener('abort', () => resolve(busError('cancelled', 'bus request was cancelled', { phase: 'wait', commandId: id })), { once: true })
	})
	try {
		return await Promise.race([work, timeout, cancelled])
	} finally {
		clearTimeout(timer)
	}
}

/**
 * Eager workspace + command face (no Cordis). Full Chip/compose API is layered
 * on by {@link installBridge} once `apply` runs.
 */
function installWorkspaceFace() {
	const existing = window.__DSH_IDE__
	if (existing && typeof existing.setWorkspace === 'function' && typeof existing.getWorkspace === 'function'
		&& typeof existing.compose === 'function') {
		return
	}
	const face = {
		// Required by workbench getDshClientBridge() — full compose focus lands in installBridge.
		focus() {
			return false
		},
		setWorkspace(path) {
			if (path === null || path === undefined || (typeof path === 'string' && path.trim().length === 0)) {
				if (workspacePath === null) return true
				workspacePath = null
				window.dispatchEvent(new CustomEvent('dsh-ide:workspace', { detail: { path: null } }))
				return true
			}
			if (typeof path !== 'string') return false
			if (workspacePath === path) return true
			workspacePath = path
			window.dispatchEvent(new CustomEvent('dsh-ide:workspace', { detail: { path } }))
			return true
		},
		getWorkspace() {
			return workspacePath
		},
		/** W3 bridge bus main entry: clientRequestSchema → serverResponse (Promise, never throws). */
		request(method, payload, options) {
			return busRequest(method, payload, options)
		},
		/** Run one workbench command over the bus: payload {args} → Promise<{ok,value}|{ok,error}>. */
		runCommand(id, ...args) {
			if (typeof id !== 'string' || id.trim().length === 0) {
				return Promise.resolve(busError('invalid-payload', 'command id must be a non-empty string', { phase: 'validate' }))
			}
			return busRequest(id, { args })
		},
		/** Whether the workbench has registered this command id (bus request dsh.ide.hasCommand). */
		hasCommand(id) {
			if (typeof id !== 'string' || id.trim().length === 0) return Promise.resolve(false)
			return busRequest('dsh.ide.hasCommand', { args: [{ id: id.trim() }] }).then((result) =>
				result !== null && typeof result === 'object' && result.ok === true
					&& result.value !== null && typeof result.value === 'object' && result.value.exists === true)
		},
	}
	window.__DSH_IDE__ = Object.freeze(face)
}

/**
 * G17 / IDE-DEF-10: workbench Explorer/editor drags publish IDE MIME
 * (`CodeEditors` / `ResourceURLs` / `application/vnd.code.uri-list` / `CodeFiles`).
 * DSH `ui-attachment` only accepts browser `Files` / FILE_DRAG_TOKEN, so the
 * Lexical composer otherwise inserts `text/plain` paths. This Host-plugin
 * adapter claims those MIME drops over the Conversation composer and turns
 * them into Reference Chips — same document as workbench, no stock ChatDnD.
 */
const IDE_DND_MIME = {
	EDITORS: 'CodeEditors',
	RESOURCES: 'ResourceURLs',
	INTERNAL_URI_LIST: 'application/vnd.code.uri-list',
	CODE_FILES: 'CodeFiles',
	URI_LIST: 'text/uri-list',
	RESOURCE_KINDS: 'application/vnd.dsh-ide.resource-kinds',
}

function transferHasType(dataTransfer, type) {
	const types = dataTransfer?.types
	if (!types) return false
	if (typeof types.contains === 'function') return types.contains(type)
	return Array.from(types).includes(type)
}

function transferHasIdeResourceMime(dataTransfer) {
	if (!dataTransfer) return false
	// Do not claim bare OS `Files` — Desktop ui-attachment owns those.
	return transferHasType(dataTransfer, IDE_DND_MIME.EDITORS)
		|| transferHasType(dataTransfer, IDE_DND_MIME.RESOURCES)
		|| transferHasType(dataTransfer, IDE_DND_MIME.INTERNAL_URI_LIST)
		|| transferHasType(dataTransfer, IDE_DND_MIME.CODE_FILES)
		|| transferHasType(dataTransfer, IDE_DND_MIME.RESOURCE_KINDS)
}

function isComposerDropTarget(target) {
	const el = target instanceof Element ? target : target?.parentElement
	if (!el || typeof el.closest !== 'function') return false
	return el.closest(
		'[data-conversation-content], [data-conversation-region], [data-composer-card], [data-composer-seat], [data-composer-input], [data-composer-dock]',
	) !== null
}

function parseUriList(text) {
	if (typeof text !== 'string' || text.length === 0) return []
	const out = []
	for (const line of text.split(/\r?\n/u)) {
		const trimmed = line.trim()
		if (!trimmed || trimmed.startsWith('#')) continue
		out.push(trimmed)
	}
	return out
}

function extractSelectionFromFragment(fragment) {
	if (typeof fragment !== 'string' || fragment.length === 0) return {}
	const lineForm = /^L?(\d+)(?:-L?(\d+))?$/i.exec(fragment)
	if (lineForm) {
		const lineStart = Math.max(1, Number(lineForm[1]))
		const lineEnd = lineForm[2] !== undefined ? Math.max(1, Number(lineForm[2])) : lineStart
		return { lineStart, lineEnd }
	}
	const cellForm = /^(\d+)(?:,\d+)?(?:-(\d+)(?:,\d+)?)?$/.exec(fragment)
	if (cellForm) {
		const lineStart = Math.max(1, Number(cellForm[1]))
		const lineEnd = cellForm[2] !== undefined ? Math.max(1, Number(cellForm[2])) : lineStart
		return { lineStart, lineEnd }
	}
	return {}
}

function fileUrlToPath(href) {
	try {
		const url = new URL(href)
		if (url.protocol !== 'file:') return undefined
		let path = decodeURIComponent(url.pathname)
		if (/^\/[A-Za-z]:/u.test(path)) path = path.slice(1)
		if (url.host) path = `//${url.host}${path.startsWith('/') ? path : `/${path}`}`
		return path.replace(/\\/g, '/')
	} catch {
		return undefined
	}
}

/**
 * Filesystem kind for one dropped path (IDE-DEF-23).
 *
 * A trailing slash is the only *unambiguous* directory signal a drag payload
 * carries, and an Explorer `file:` URI does not have one, so the trailing-slash
 * guess alone labelled folders as files (same glyph, wrong kind). Ask the
 * workbench for the real stat first; keep the slash as the fallback when the
 * command is unavailable or the path is gone. Results are memoized per gesture
 * by the caller's `seen` set, so a wide drop costs one query per path.
 *
 * @param {string} path - POSIX-style path as carried by the drag payload.
 * @returns {'file' | 'folder'} the path's kind.
 */
async function kindForPath(path) {
	const normalized = String(path).replace(/\\/g, '/')
	const slashSaysFolder = normalized.endsWith('/')
	try {
		const api = globalThis.__DSH_IDE__
		if (api !== undefined && typeof api.request === 'function') {
			// W3: the stat probe is a bus request (dsh.ide.statPath handler is async).
			const result = await api.request('dsh.ide.statPath', { args: [{ path: normalized }] })
			if (result !== null && typeof result === 'object' && result.ok === true) {
				const kind = result.value && result.value.kind
				if (kind === 'folder' || kind === 'file') return kind
			}
		}
	} catch {
		/* fall through to the slash hint */
	}
	return slashSaysFolder ? 'folder' : 'file'
}

/** Decode one IDE drop entry (file URI, path, or URI-with-#L) into a Chip request. */
async function decodeIdeResourceRef(raw) {
	if (typeof raw !== 'string' || raw.trim().length === 0) return undefined
	const trimmed = raw.trim()
	const looksLikeUri = /^[a-zA-Z][a-zA-Z0-9+.-]*:/u.test(trimmed)
	if (!looksLikeUri) {
		const path = trimmed.replace(/\\/g, '/')
		const kind = await kindForPath(path)
		return { path: normalizeFsPath(path) || path, kind }
	}
	let href = trimmed
	let fragment = ''
	const hash = trimmed.indexOf('#')
	if (hash >= 0) {
		href = trimmed.slice(0, hash)
		fragment = trimmed.slice(hash + 1)
	}
	const path = fileUrlToPath(href)
	if (!path) return undefined
	const kind = await kindForPath(path)
	return {
		path: normalizeFsPath(path) || path,
		kind,
		...extractSelectionFromFragment(fragment),
	}
}

/**
 * Revive VS Code marshalling `CodeEditors` payload without importing workbench.
 * URI components use `$mid` / `scheme`+`path`; selection may sit on `options`.
 */
async function parseCodeEditorsPayload(raw) {
	try {
		const data = JSON.parse(raw)
		if (!Array.isArray(data)) return []
		const out = []
		for (const editor of data) {
			const resource = editor?.resource
			if (resource === undefined || resource === null) continue
			if (typeof resource === 'string') {
				const ref = await decodeIdeResourceRef(resource)
				if (!ref) continue
				const sel = editor?.options?.selection
				if (sel && Number.isFinite(sel.startLineNumber)) {
					ref.lineStart = Math.max(1, Math.floor(sel.startLineNumber))
					ref.lineEnd = Math.max(ref.lineStart, Math.floor(sel.endLineNumber ?? sel.startLineNumber))
				}
				out.push(ref)
				continue
			}
			if (resource.scheme !== 'file' && resource.$mid !== 1) continue
			let path
			if (typeof resource.path === 'string') {
				path = resource.path
				if (resource.authority) path = `//${resource.authority}${path.startsWith('/') ? path : `/${path}`}`
				else if (/^\/[A-Za-z]:/u.test(path)) path = path.slice(1)
			}
			if (!path && typeof resource.external === 'string') {
				const ref = await decodeIdeResourceRef(resource.external)
				if (ref) out.push(ref)
				continue
			}
			if (!path) continue
			const ref = {
				path: normalizeFsPath(String(path).replace(/\\/g, '/')) || String(path),
				kind: 'file',
			}
			const sel = editor?.options?.selection
			if (sel && Number.isFinite(sel.startLineNumber)) {
				ref.lineStart = Math.max(1, Math.floor(sel.startLineNumber))
				ref.lineEnd = Math.max(ref.lineStart, Math.floor(sel.endLineNumber ?? sel.startLineNumber))
			}
			if (typeof resource.fragment === 'string' && resource.fragment.length > 0) {
				Object.assign(ref, extractSelectionFromFragment(resource.fragment))
			}
			out.push(ref)
		}
		return out
	} catch {
		return []
	}
}

async function extractIdeDropReferences(dataTransfer) {
	const seen = new Set()
	const refs = []
	/**
	 * De-duplicate by path alone (IDE-DEF-22).
	 *
	 * VS Code's `extractEditorsDropData` treats `CodeEditors` and `ResourceURLs`
	 * as alternatives and then de-duplicates by URI. Keying on
	 * `path|lineStart|lineEnd|kind` let one Explorer drag arrive twice — once from
	 * `CodeEditors` (with a selection range) and once from `ResourceURLs` (without)
	 * — and paint two identical chips. A second reference to the same path with a
	 * range is the same attachment; the first (richest) one wins.
	 */
	// IDE-DEF-23: the Explorer publishes the real kind of each dragged entry next
	// to the bare `CodeFiles` path list, because a `file:` URI has no trailing slash
	// for `kindForPath` to read. Later sources use this map before guessing.
	const resourceKinds = new Map()
	const kindsRaw = dataTransfer.getData(IDE_DND_MIME.RESOURCE_KINDS)
	if (kindsRaw) {
		try {
			const rows = JSON.parse(kindsRaw)
			if (Array.isArray(rows)) {
				for (const row of rows) {
					if (row && typeof row.path === 'string') {
						resourceKinds.set(row.path.replace(/\\/g, '/'), row.kind === 'folder' ? 'folder' : 'file')
					}
				}
			}
		} catch { /* ignore invalid transfer */ }
	}

	const add = (ref) => {
		if (!ref?.path) return
		if (seen.has(ref.path)) return
		seen.add(ref.path)
		// A published kind outranks any guess the individual decoder made.
		const published = resourceKinds.get(String(ref.path).replace(/\\/g, '/'))
		refs.push(published === undefined ? ref : { ...ref, kind: published })
	}

	// Mutual exclusion, mirroring VS Code: editors win when present; only an
	// editors-free drag is read from the resource lists.
	const editorsRaw = dataTransfer.getData(IDE_DND_MIME.EDITORS)
	const editorRefs = editorsRaw ? await parseCodeEditorsPayload(editorsRaw) : []
	if (editorRefs.length > 0) {
		for (const ref of editorRefs) add(ref)
	} else {
		const resourcesRaw = dataTransfer.getData(IDE_DND_MIME.RESOURCES)
		if (resourcesRaw) {
			try {
				const arr = JSON.parse(resourcesRaw)
				if (Array.isArray(arr)) {
					for (const item of arr) add(await decodeIdeResourceRef(String(item)))
				}
			} catch { /* ignore invalid transfer */ }
		}
	}

	const internal = dataTransfer.getData(IDE_DND_MIME.INTERNAL_URI_LIST)
	if (internal) {
		for (const line of parseUriList(internal)) add(await decodeIdeResourceRef(line))
	}

	const uriList = dataTransfer.getData(IDE_DND_MIME.URI_LIST)
	if (uriList) {
		for (const line of parseUriList(uriList)) add(await decodeIdeResourceRef(line))
	}

	const codeFiles = dataTransfer.getData(IDE_DND_MIME.CODE_FILES)
	if (codeFiles) {
		try {
			const arr = JSON.parse(codeFiles)
			if (Array.isArray(arr)) {
				for (const path of arr) {
					const normalized = String(path).replace(/\\/g, '/')
					// IDE-DEF-23: prefer the kind the Explorer published alongside the
					// path list; a bare path list cannot express "directory".
					add({ path: normalized, kind: resourceKinds.get(normalized) ?? await kindForPath(normalized) })
				}
			}
		} catch { /* ignore invalid transfer */ }
	}

	return refs
}

/**
 * Capture-phase listeners so Lexical never sees text/plain path paste for IDE drags.
 * @param {{ addFileReference?: Function, queueAttach?: Function, getAttachBlocker?: Function }} api
 */
function installIdeMimeDropAdapter(api) {
	const onDragOver = (event) => {
		if (!transferHasIdeResourceMime(event.dataTransfer)) return
		if (!isComposerDropTarget(event.target)) return
		event.preventDefault()
		try {
			if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy'
		} catch { /* ignore */ }
	}
	const onDrop = async (event) => {
		if (!transferHasIdeResourceMime(event.dataTransfer)) return
		if (!isComposerDropTarget(event.target)) return
		event.preventDefault()
		event.stopPropagation()
		const refs = await extractIdeDropReferences(event.dataTransfer)
		if (refs.length === 0) return
		for (const ref of refs) {
			const request = {
				path: ref.path,
				kind: ref.kind === 'folder' || ref.kind === 'directory' ? 'folder' : 'file',
				lineStart: ref.lineStart,
				lineEnd: ref.lineEnd,
			}
			const ok = typeof api.addFileReference === 'function' && api.addFileReference(request)
			if (ok) continue
			const blocker = typeof api.getAttachBlocker === 'function' ? api.getAttachBlocker() : undefined
			if ((blocker === 'busy' || blocker === 'claimed') && typeof api.queueAttach === 'function') {
				api.queueAttach({
					path: request.path,
					kind: 'file',
					lineStart: request.lineStart,
					lineEnd: request.lineEnd,
					text: '',
				})
			}
		}
	}
	document.addEventListener('dragover', onDragOver, true)
	document.addEventListener('drop', onDrop, true)
	return () => {
		document.removeEventListener('dragover', onDragOver, true)
		document.removeEventListener('drop', onDrop, true)
	}
}

function installBridge(pluginCtx) {
	/** @type {string|null} */
	let lastAttachError = null
	/**
	 * One-slot next-round queue for Add to DSH: a busy (ongoing turn) or claimed
	 * composer refuses the atomic attach, so the request waits here and is
	 * applied once the same composer returns to `plain`. Bounded, self-clearing.
	 * @type {{ request: any, queuedAt: number } | null}
	 */
	let queuedAttach = null
	/** @type {ReturnType<typeof setInterval> | null} */
	let queuedAttachTimer = null
	const queuedAttachTimeoutMs = 120_000
	const api = {
		compose(text) {
			const element = visibleComposer()
			if (!element) return false
			return writeComposer(element, text)
		},
		composeAndSubmit(text) {
			const element = visibleComposer()
			if (!element) return false
			if (!writeComposer(element, text)) return false
			// One host: Desktop slot or IDE ui-layout canvas — then Enter if no submit.
			const scope = element.closest('[data-slot="conversation.composer"], [data-dsh-compose-main]') || document
			const submit = scope.querySelector('button[data-composer-submit]:not([disabled])')
			if (submit instanceof HTMLButtonElement) {
				submit.click()
				return true
			}
			element.dispatchEvent(new KeyboardEvent('keydown', {
				key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true,
			}))
			return true
		},
		/** Whether the open session composer can accept chips/quotes. */
		canAttachReferences() {
			const input = resolveSessionInput(pluginCtx)
			if (!input || typeof input.canInsertReferences !== 'function') return false
			return input.canInsertReferences()
		},
		/**
		 * Wait for (and if needed open/create) an editable Session + composer input.
		 * Call after revealing Conversation on cold start.
		 */
		ensureAttachReady(options) {
			const timeoutMs = typeof options?.timeoutMs === 'number' ? options.timeoutMs : 5000
			// Live path: pushWorkspace may land after Ready warm starts (IDE-DEF-26).
			return ensureAttachReady(pluginCtx, () => workspacePath, timeoutMs)
		},
		/**
		 * Insert DSH Reference Chips into the open session composer
		 * (`conversation.input.addReferences`) — same path as Desktop「添加到对话」.
		 */
		addReferences(references) {
			const list = Array.isArray(references)
				? references.map(normalizeReferenceInsert).filter(Boolean)
				: []
			if (list.length === 0) return false
			const input = resolveSessionInput(pluginCtx)
			if (!input || typeof input.addReferences !== 'function') return false
			if (typeof input.canInsertReferences === 'function' && !input.canInsertReferences()) return false
			if (!input.addReferences(list)) return false
			input.focus?.()
			return true
		},
		/**
		 * Convenience: build a file/folder chip from a workspace path
		 * (optional line range becomes part of the chip label).
		 * Paths are absolutized against the IDE workspace root when relative.
		 */
		addFileReference(request) {
			if (!request || typeof request.path !== 'string' || request.path.trim().length === 0) return false
			const kind = request.kind === 'folder' || request.kind === 'directory' ? 'directory' : 'file'
			const path = resolveMentionPath(request.path, workspacePath)
			let mention = formatFileMention(path, kind)
			if (mention === undefined) return false
			const base = typeof request.label === 'string' && request.label.length > 0
				? request.label
				: pathBasename(path)
			let label = kind === 'directory' ? (base.endsWith('/') ? base : `${base}/`) : base
			const start = Number.isFinite(request.lineStart) ? Math.max(1, Math.floor(request.lineStart)) : undefined
			const end = Number.isFinite(request.lineEnd) ? Math.max(1, Math.floor(request.lineEnd)) : start
			if (kind === 'file' && start !== undefined) {
				label = start === end ? `${base} (${start})` : `${base} (${start}-${end})`
				mention = withMentionLineFragment(mention, start, end)
			}
			return api.addReferences([{
				source: 'reference',
				ref: mention,
				label,
				appearance: kind === 'directory' ? 'folder' : 'file',
				clipboardText: mention,
			}])
		},
		/**
		 * Live blocker, or the last attachSelection failure code.
		 * @returns {string|null}
		 */
		getAttachBlocker() {
			return lastAttachError ?? attachBlocker(pluginCtx)
		},
		/**
		 * Queue one atomic attach for the next editable window. Used when the
		 * composer is busy (ongoing turn / adjudicating) or claimed: the IDE shows
		 * "queued" instead of a dead-end toast, and the Host applies it as soon as
		 * the phase returns to plain. One slot, 2-minute deadline, self-clearing.
		 */
		queueAttach(request) {
			if (!request || typeof request.path !== 'string' || request.path.trim().length === 0) return false
			queuedAttach = { request, queuedAt: Date.now() }
			if (queuedAttachTimer !== null) return true
			const started = Date.now()
			queuedAttachTimer = setInterval(() => {
				if (queuedAttach === null) {
					clearInterval(queuedAttachTimer)
					queuedAttachTimer = null
					return
				}
				if (Date.now() - started > queuedAttachTimeoutMs) {
					queuedAttach = null
					clearInterval(queuedAttachTimer)
					queuedAttachTimer = null
					return
				}
				if (attachBlocker(pluginCtx) !== null) return
				if (api.attachSelection(queuedAttach.request)) {
					queuedAttach = null
					clearInterval(queuedAttachTimer)
					queuedAttachTimer = null
				}
			}, 250)
			return true
		},
		/** Snapshot of the queued attach, or undefined when nothing waits. */
		getQueuedAttach() {
			return queuedAttach === null ? undefined : { path: queuedAttach.request.path, queuedAt: queuedAttach.queuedAt }
		},
		/**
		 * Atomic selection attach: chip (+ optional `#L` mention) then Quote.
		 * Refuses when composer phase is not plain (quotes would fail and leave an orphan chip).
		 * If Quote fails after the chip lands, Lexical history undo rolls the chip back when possible.
		 */
		attachSelection(request) {
			lastAttachError = null
			if (!request || typeof request.path !== 'string' || request.path.trim().length === 0) {
				lastAttachError = 'bad-request'
				return false
			}
			const input = resolveSessionInput(pluginCtx)
			if (!input) {
				lastAttachError = 'no-session'
				return false
			}
			const phase = readComposerPhase(input)
			const text = typeof request.text === 'string' ? request.text : ''
			const needsQuote = text.trim().length > 0
			if (needsQuote && phase && phase !== 'plain') {
				lastAttachError = phase === 'claimed' ? 'claimed' : 'busy'
				return false
			}
			if (typeof input.canInsertReferences === 'function' && !input.canInsertReferences()) {
				lastAttachError = attachBlocker(pluginCtx) ?? 'blocked'
				return false
			}
			const chipOk = api.addFileReference({
				path: request.path,
				kind: 'file',
				lineStart: request.lineStart,
				lineEnd: request.lineEnd,
				label: request.label,
			})
			if (!chipOk) {
				lastAttachError = 'chip-failed'
				return false
			}
			if (!needsQuote) {
				input.focus?.()
				return true
			}
			const summary = request.summary && typeof request.summary === 'object' ? request.summary : undefined
			const quoteOk = summary ? input.insertQuote(text, summary) : input.insertQuote(text)
			if (!quoteOk) {
				// Roll back the chip: focus the Lexical host then undo its last history entry.
				try {
					const host = visibleComposer()
					host?.focus?.()
					document.execCommand('undo')
				} catch { /* ignore */ }
				lastAttachError = 'quote-failed'
				return false
			}
			input.focus?.()
			return true
		},
		/** Insert a composer QuoteNode (selection body) with optional summary. */
		insertQuote(text, summary) {
			if (typeof text !== 'string' || text.trim().length === 0) return false
			const input = resolveSessionInput(pluginCtx)
			if (!input || typeof input.insertQuote !== 'function') return false
			// Quotes require plain phase; claimed drafts still accept reference chips.
			const phase = readComposerPhase(input)
			if (phase && phase !== 'plain') return false
			const ok = summary && typeof summary === 'object'
				? input.insertQuote(text, summary)
				: input.insertQuote(text)
			if (ok) input.focus?.()
			return ok
		},
		/** One-shot / streaming text completion via ctx.llm (no agent tools). */
		complete(request) {
			return completeWithLlm(pluginCtx, request)
		},
		/** Last resolved editor-AI route (inlineEdit slot), or null. */
		getEditorModel() {
			return lastEditorAiRoutes.inlineEdit ?? lastEditorAiRoutes.tab
		},
		/**
		 * Live IDE editor short-facts over the W3 bridge bus (async).
		 * `dsh.ide.getEditorContext` value: {status:'ok'|'no-document', folders, openEditors, ...}.
		 */
		getEditorContext() {
			return busRequest('dsh.ide.getEditorContext', { args: [] }).then((result) =>
				result !== null && typeof result === 'object' && result.ok === true ? result.value : null)
		},
		focus() {
			const input = resolveSessionInput(pluginCtx)
			if (input && typeof input.focus === 'function') {
				input.focus()
				return true
			}
			const element = visibleComposer()
			element?.focus()
			return element !== null
		},
		/**
		 * Project IDE folders[0] as this window's DSH identity.
		 * Pass null / '' to clear (empty workbench — no Open Folder).
		 */
		setWorkspace(path) {
			if (path === null || path === undefined || (typeof path === 'string' && path.trim().length === 0)) {
				if (workspacePath === null) return true
				workspacePath = null
				window.dispatchEvent(new CustomEvent('dsh-ide:workspace', { detail: { path: null } }))
				return true
			}
			if (typeof path !== 'string') return false
			if (workspacePath === path) return true
			workspacePath = path
			window.dispatchEvent(new CustomEvent('dsh-ide:workspace', { detail: { path } }))
			return true
		},
		getWorkspace() {
			return workspacePath
		},
		/** W3 bridge bus main entry: clientRequestSchema → serverResponse (Promise, never throws). */
		request(method, payload, options) {
			return busRequest(method, payload, options)
		},
		runCommand(id, ...args) {
			if (typeof id !== 'string' || id.trim().length === 0) {
				return Promise.resolve(busError('invalid-payload', 'command id must be a non-empty string', { phase: 'validate' }))
			}
			return busRequest(id, { args })
		},
		hasCommand(id) {
			if (typeof id !== 'string' || id.trim().length === 0) return Promise.resolve(false)
			return busRequest('dsh.ide.hasCommand', { args: [{ id: id.trim() }] }).then((result) =>
				result !== null && typeof result === 'object' && result.ok === true
					&& result.value !== null && typeof result.value === 'object' && result.value.exists === true)
		},
	}
	window.__DSH_IDE__ = Object.freeze(api)
	const disposeIdeMimeDrop = installIdeMimeDropAdapter(api)
	return () => {
		resetBridgeState()
		disposeIdeMimeDrop()
		if (queuedAttachTimer !== null) {
			clearInterval(queuedAttachTimer)
			queuedAttachTimer = null
		}
		queuedAttach = null
		if (window.__DSH_IDE__ === api) {
			delete window.__DSH_IDE__
			// Keep G16 workspace identity across Cordis remounts — full Chip API
			// returns when apply runs again.
			installWorkspaceFace()
		}
	}
}

// Install before Cordis apply: workbench pushWorkspace short-poll must see
// setWorkspace as soon as this script evaluates (inject for compose may lag).
installWorkspaceFace()

window.__ModuleLoader__.load({
	id: 'dsh-ide',
	factory(require) {
		React = require('react')
		return {
			// Bridge/menus only. `llm` is nested below — do not block activation on it (IDE-DEF-05).
			// `remote` feeds editor-AI catalog from the same Host models directory as 「模型」页.
			inject: ['slots', 'locale', 'contextMenus', 'sessions', 'workspaces', 'conversation', 'uiWorkspace', 'remote'],
			apply(pluginCtx) {
				/** @type {{ current: unknown }} */
				const llmHolder = { current: undefined }
				// Nested inject: parent fiber becomes ACTIVE even while llm is still missing.
				pluginCtx.effect(() => {
					if (typeof pluginCtx.inject !== 'function') return undefined
					return pluginCtx.inject(['llm'], (inner) => {
						llmHolder.current = inner.llm
						return () => {
							llmHolder.current = undefined
						}
					})
				}, 'dsh-ide: llm-lazy')
				const bridgeCtx = new Proxy(pluginCtx, {
					get(target, prop, receiver) {
						if (prop === 'llm') return llmHolder.current
						return Reflect.get(target, prop, receiver)
					},
				})
				pluginCtx.effect(() => installBridge(bridgeCtx), 'dsh-ide: bridge')
				pluginCtx.effect(() => registerDictionaries(pluginCtx.locale), 'dsh-ide: locale')
				const t = pluginCtx.locale.bind(NS)
				const notify = (...args) => pluginCtx.contextMenus.notify(...args)
				const launchWithFeedback = path => launchEditor(path, t, notify)
				const workspacesList = pluginCtx.workspaces?.list
				pluginCtx.effect(() => () => {
					for (const controller of pendingControllers) controller.abort()
					pendingControllers.clear()
				}, 'dsh-ide: abort pending launches')

				// Bind IDE folders[0] → Host Workspace registration (session default cwd).
				pluginCtx.effect(() => {
					const ensure = (path) => {
						const want = normalizeWorkspacePath(path)
						if (!want || typeof pluginCtx.workspaces?.create !== 'function') return
						void pluginCtx.workspaces.create({ path: want }).catch((error) => {
							notify(t('failureWithReason', { reason: String(error?.message ?? error).slice(0, 120) }), false)
						})
					}
					const onWorkspace = (event) => {
						ensure(event?.detail?.path ?? window.__DSH_IDE__?.getWorkspace?.())
					}
					window.addEventListener('dsh-ide:workspace', onWorkspace)
					ensure(window.__DSH_IDE__?.getWorkspace?.())
					return () => window.removeEventListener('dsh-ide:workspace', onWorkspace)
				}, 'dsh-ide: ensure workspace for folders[0]')

				// Same as ui-open-in-app: list snapshot for menu visibility; live face at click.
				// Prefer the live IDE workspace when the session has no directory of its own.
				const resolveWorkspaceForSession = (sessionId, { live = false } = {}) => {
					let fromSession
					if (live && sessionDirectory && pluginCtx.sessions) {
						fromSession = normalizeWorkspacePath(sessionDirectory(pluginCtx.sessions, sessionId))
					} else {
						fromSession = normalizeWorkspacePath(
							selectSessionDirectory(pluginCtx.sessions?.list?.getSnapshot?.(), sessionId),
						)
					}
					if (fromSession) return fromSession
					const fromList = normalizeWorkspacePath(selectWorkspacePathForSession(workspacesList?.getSnapshot?.(), sessionId))
					if (fromList) return fromList
					return normalizeWorkspacePath(window.__DSH_IDE__?.getWorkspace?.())
				}

				pluginCtx.effect(() => pluginCtx.slots.inject('contextMenu.icon', () => pluginCtx.slots.register({
					name: 'contextMenu.icon', key: 'dsh-ide.editor',
				}, EditorMenuIcon)), 'dsh-ide: menu icon')

				// New-Session row: opens an IDE with no folder open.
				pluginCtx.effect(() => pluginCtx.slots.inject('conversation.hero.options', () => pluginCtx.slots.register({
					name: 'conversation.hero.options', id: 'dsh-ide.editor', order: 100,
				}, () => EditorHeroOption({ t, notify }))), 'dsh-ide: new-session editor option')

				// Settings entry "DSH-IDE": open the IDE settings tab (Cursor-style).
				pluginCtx.effect(() => pluginCtx.slots.inject('settings.section', () => pluginCtx.slots.register({
					name: 'settings.section', id: 'dsh-ide', order: 50, label: () => t('settingsNav'),
				}, () => DshIdeSettingsSection({
					t,
					notify,
					getLlm: () => llmHolder.current,
					getRemote: () => pluginCtx.remote,
				}))), 'dsh-ide: settings section')
				pluginCtx.effect(() => pluginCtx.slots.inject('settings.section.icon', () => pluginCtx.slots.register({
					name: 'settings.section.icon', id: 'dsh-ide',
				}, DshIdeSettingsIcon)), 'dsh-ide: settings section icon')

				// Sole Desktop entry: 「编辑器」 in session / header More / workspace menus.
				// No header utility icon — that would duplicate this menu row.
				for (const target of ['session', 'sessionHeader']) {
					pluginCtx.effect(() => pluginCtx.contextMenus.register({
						id: 'dsh-ide.editor',
						target,
						order: 500,
						observe: () => [pluginCtx.locale, pluginCtx.sessions.list, workspacesList, launchStore]
							.filter(source => source && typeof source.subscribe === 'function'),
						resolve: ({ sessionId }) => {
							if (isEmbeddedInDshIde()) return []
							const path = resolveWorkspaceForSession(sessionId)
							if (!path) return []
							return [{
								id: 'open',
								label: launchBusy ? t('opening') : t('menu'),
								icon: { key: 'dsh-ide.editor' },
								failureLabel: t('failure'),
								separatorBefore: false,
								run: () => {
									const launchedPath = resolveWorkspaceForSession(sessionId, { live: true })
									return launchedPath ? launchWithFeedback(launchedPath) : notify(t('failureNoDirectory'), false)
								},
							}]
						},
					}), `dsh-ide: ${target} menu action`)
				}

				pluginCtx.effect(() => pluginCtx.contextMenus.register({
					id: 'dsh-ide.editor', target: 'workspace', order: 210,
					observe: () => [pluginCtx.locale, launchStore],
					resolve: ({ path: workspacePath }) => {
						if (isEmbeddedInDshIde()) return []
						const path = normalizeWorkspacePath(workspacePath)
						if (!path) return []
						return [{
							id: 'open',
							label: launchBusy ? t('opening') : t('menu'),
							icon: { key: 'dsh-ide.editor' },
							failureLabel: t('failure'),
							run: () => launchWithFeedback(path),
						}]
					},
				}), 'dsh-ide: Workspace menu action')
			},
		}
	},
})
})()
