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
	// Wave 3 (M5): the IDE MIME DnD adapter is owned by the Workbench conversation
	// surface inside DSH-IDE (`dshConversationDndContribution.ts`). Only Desktop
	// (no Workbench) installs the catalog copy here, so the composer never gets
	// two capture-phase adapters.
	const disposeIdeMimeDrop = isEmbeddedInDshIde() ? () => {} : installIdeMimeDropAdapter(api)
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
