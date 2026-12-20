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
				/*! Prefer `error` (L2 detail) when present; fall back to `message`. */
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