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
