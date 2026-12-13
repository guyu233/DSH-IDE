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